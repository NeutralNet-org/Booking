import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, tenantMiddleware } from '../middleware/auth';
import { calculateServiceDeposit } from '../../shared/depositEngine';
import { timeToMinutes, minutesToTime } from '../../shared/slotMath';
import { recordAuditLog } from '../lib/audit';
import { sendBookingConfirmationEmail } from '../services/communicationService';
import { formatVenueCurrency, getEffectiveVenueCurrency } from '../../shared/venueThemes';

export const merchantBookingRouter = Router({ mergeParams: true });

function generateWalkInReference(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `BK-2026-${suffix}`;
}

// GET /api/v1/venues/:venueId/bookings — List venue bookings for Calendar (Day/Week/Month/Staff views)
merchantBookingRouter.get(
  '/bookings',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const date = req.query.date as string | undefined;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;
      const staffId = req.query.staffId as string | undefined;
      const status = req.query.status as string | undefined;

      const dateFilter = date
        ? { date }
        : startDate && endDate
          ? { date: { gte: startDate, lte: endDate } }
          : {};

      const bookings = await prisma.booking.findMany({
        where: {
          venueId,
          ...dateFilter,
          ...(staffId && staffId !== 'ALL' ? { staffId } : {}),
          ...(status && status !== 'ALL' ? { status: status as never } : {}),
        },
        include: {
          service: true,
          staff: {
            select: {
              id: true,
              name: true,
              roleTitle: true,
              avatarUrl: true,
            },
          },
          payments: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      });

      const metrics = {
        totalBookings: bookings.length,
        confirmedCount: bookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'RESCHEDULED').length,
        paymentReviewCount: bookings.filter((b) => b.status === 'PAYMENT_REVIEW').length,
        completedCount: bookings.filter((b) => b.status === 'COMPLETED').length,
        noShowCount: bookings.filter((b) => b.status === 'NO_SHOW').length,
        totalDepositsCollected: bookings.reduce((sum, b) => sum + (b.depositPaid || 0), 0),
        totalBalanceDueOnArrival: bookings
          .filter((b) => b.status === 'CONFIRMED' || b.status === 'RESCHEDULED')
          .reduce((sum, b) => sum + (b.remainingBalance || 0), 0),
      };

      res.json({ bookings, metrics });
    } catch (err) {
      console.error('List merchant bookings error:', err);
      res.status(500).json({ error: 'Failed to load merchant calendar bookings.' });
    }
  }
);

// POST /api/v1/venues/:venueId/bookings/walk-in — Create manual walk-in appointment
const walkInSchema = z.object({
  serviceId: z.string().min(1),
  staffId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email().optional().default('walkin@studio-guest.com'),
  customerPhone: z.string().min(4).max(40).optional().default('+10000000000'),
  intakeNotes: z.string().optional().nullable(),
  depositCollectedInPerson: z.boolean().optional().default(true),
});

merchantBookingRouter.post(
  '/bookings/walk-in',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const parsed = walkInSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const data = parsed.data;
      const [venue, service, staff] = await Promise.all([
        prisma.venue.findUnique({ where: { id: venueId } }),
        prisma.service.findFirst({ where: { id: data.serviceId, venueId } }),
        prisma.staff.findFirst({ where: { id: data.staffId, venueId } }),
      ]);

      if (!venue || !service || !staff) {
        res.status(404).json({ error: 'Venue, Service, or Specialist not found in this venue.' });
        return;
      }

      const breakdown = calculateServiceDeposit(
        service.price,
        { depositType: venue.depositType, depositValue: venue.depositValue },
        service.depositOverride
      );

      const startMin = timeToMinutes(data.startTime);
      const endTime = minutesToTime(startMin + service.durationMin);
      const referenceCode = generateWalkInReference();

      const depositPaid = data.depositCollectedInPerson ? breakdown.depositAmount : 0;
      const remainingBalance = Math.max(0, breakdown.fullPrice - depositPaid);

      const booking = await prisma.booking.create({
        data: {
          referenceCode,
          venueId,
          serviceId: service.id,
          staffId: data.staffId,
          customerName: data.customerName.trim(),
          customerEmail: data.customerEmail.toLowerCase().trim(),
          customerPhone: data.customerPhone.trim(),
          intakeNotes: data.intakeNotes || 'Walk-in appointment created by merchant',
          healthDisclaimer: true,
          date: data.date,
          startTime: data.startTime,
          endTime,
          status: 'CONFIRMED',
          totalAmount: breakdown.fullPrice,
          depositAmount: breakdown.depositAmount,
          depositPaid,
          remainingBalance,
        },
        include: {
          service: true,
          staff: true,
          payments: true,
        },
      });

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'WALK_IN_BOOKING_CREATED',
        entityType: 'Booking',
        entityId: booking.id,
        metadata: { referenceCode, date: data.date, startTime: data.startTime },
        ipAddress: req.ip,
      });

      res.status(201).json({ booking });
    } catch (err) {
      console.error('Create walk-in booking error:', err);
      res.status(500).json({ error: 'Failed to create walk-in appointment.' });
    }
  }
);

// PATCH /api/v1/venues/:venueId/bookings/:bookingId/status — Mark COMPLETED, NO_SHOW, CONFIRMED, or CANCELLED
const statusUpdateSchema = z.object({
  status: z.enum([
    'PENDING_PAYMENT',
    'PAYMENT_REVIEW',
    'CONFIRMED',
    'COMPLETED',
    'CANCELLED',
    'RESCHEDULED',
    'NO_SHOW',
  ]),
  cancellationReason: z.string().optional().nullable(),
});

merchantBookingRouter.patch(
  '/bookings/:bookingId/status',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, bookingId } = req.params;
      const parsed = statusUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const existing = await prisma.booking.findFirst({
        where: { id: bookingId, venueId },
      });

      if (!existing) {
        res.status(404).json({ error: 'Booking not found in this venue.' });
        return;
      }

      const newStatus = parsed.data.status;
      const updated = await prisma.booking.update({
        where: { id: bookingId },
        data: {
          status: newStatus,
          ...(newStatus === 'COMPLETED' ? { remainingBalance: 0 } : {}),
          ...(parsed.data.cancellationReason !== undefined
            ? { cancellationReason: parsed.data.cancellationReason }
            : {}),
        },
        include: {
          service: true,
          staff: true,
          payments: true,
        },
      });

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: `BOOKING_STATUS_${newStatus}`,
        entityType: 'Booking',
        entityId: bookingId,
        metadata: {
          referenceCode: updated.referenceCode,
          previousStatus: existing.status,
          newStatus,
        },
        ipAddress: req.ip,
      });

      res.json({ booking: updated });
    } catch (err) {
      console.error('Update booking status error:', err);
      res.status(500).json({ error: 'Failed to update booking status.' });
    }
  }
);

// PATCH /api/v1/venues/:venueId/bookings/:bookingId/reschedule — Reschedule appointment date/time/specialist
const rescheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  staffId: z.string().optional(),
});

merchantBookingRouter.patch(
  '/bookings/:bookingId/reschedule',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, bookingId } = req.params;
      const parsed = rescheduleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const existing = await prisma.booking.findFirst({
        where: { id: bookingId, venueId },
        include: { service: true },
      });

      if (!existing) {
        res.status(404).json({ error: 'Booking not found in this venue.' });
        return;
      }

      const targetStaffId = parsed.data.staffId || existing.staffId;
      const startMin = timeToMinutes(parsed.data.startTime);
      const endMin = startMin + existing.service.durationMin;
      const newEndTime = minutesToTime(endMin);

      // Check for collision against other active bookings on the new date/time for that specialist
      const conflictingBookings = await prisma.booking.findMany({
        where: {
          venueId,
          staffId: targetStaffId,
          date: parsed.data.date,
          id: { not: bookingId },
          status: {
            in: ['PENDING_PAYMENT', 'PAYMENT_REVIEW', 'CONFIRMED', 'RESCHEDULED'],
          },
        },
      });

      const hasOverlap = conflictingBookings.some((other) => {
        const oStart = timeToMinutes(other.startTime);
        const oEnd = timeToMinutes(other.endTime);
        return startMin < oEnd && oStart < endMin;
      });

      if (hasOverlap) {
        res.status(409).json({
          error: `Cannot reschedule: ${parsed.data.startTime} on ${parsed.data.date} conflicts with another appointment.`,
        });
        return;
      }

      const updated = await prisma.booking.update({
        where: { id: bookingId },
        data: {
          date: parsed.data.date,
          startTime: parsed.data.startTime,
          endTime: newEndTime,
          staffId: targetStaffId,
          status: 'RESCHEDULED',
        },
        include: {
          service: true,
          staff: true,
          payments: true,
        },
      });

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'BOOKING_RESCHEDULED',
        entityType: 'Booking',
        entityId: bookingId,
        metadata: {
          referenceCode: updated.referenceCode,
          fromDate: existing.date,
          fromStartTime: existing.startTime,
          toDate: updated.date,
          toStartTime: updated.startTime,
        },
        ipAddress: req.ip,
      });

      res.json({ booking: updated });
    } catch (err) {
      console.error('Reschedule booking error:', err);
      res.status(500).json({ error: 'Failed to reschedule booking.' });
    }
  }
);

// GET /api/v1/venues/:venueId/payment-reviews — Urgent Payment Review Queue Inbox
merchantBookingRouter.get(
  '/payment-reviews',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const statusFilter = (req.query.status as string) || 'SUBMITTED';

      const payments = await prisma.payment.findMany({
        where: {
          provider: 'PROOF_OF_PAYMENT',
          ...(statusFilter === 'ALL' ? {} : { status: statusFilter as never }),
          booking: {
            venueId,
          },
        },
        include: {
          booking: {
            include: {
              service: true,
              staff: true,
              venue: {
                select: {
                  id: true,
                  name: true,
                  currency: true,
                  whatsappPhone: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ reviewQueue: payments, count: payments.length });
    } catch (err) {
      console.error('Get payment review queue error:', err);
      res.status(500).json({ error: 'Failed to load urgent payment review queue.' });
    }
  }
);

// POST /api/v1/venues/:venueId/payment-reviews/:paymentId/approve — Approve Proof of Payment
merchantBookingRouter.post(
  '/payment-reviews/:paymentId/approve',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, paymentId } = req.params;
      const { notes } = req.body as { notes?: string };

      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: {
          booking: {
            include: { venue: true, service: true, staff: true },
          },
        },
      });

      if (!payment || payment.booking.venueId !== venueId) {
        res.status(404).json({ error: 'Payment review item not found in this venue.' });
        return;
      }

      const bk = payment.booking;
      const depositPaid = Math.round(payment.amount * 100) / 100;
      const remainingBalance = Math.max(
        0,
        Math.round((bk.totalAmount - depositPaid) * 100) / 100
      );

      const updatedPayment = await prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: 'VERIFIED',
          reviewedById: req.user!.userId,
          reviewedAt: new Date(),
          merchantReviewNotes: notes || 'Verified and approved by merchant',
        },
      });

      const updatedBooking = await prisma.booking.update({
        where: { id: bk.id },
        data: {
          status: 'CONFIRMED',
          depositPaid,
          remainingBalance,
        },
        include: {
          venue: true,
          service: true,
          staff: true,
          payments: true,
        },
      });

      const effCurrency = getEffectiveVenueCurrency(bk.venue);
      const cleanCustomerPhone = bk.customerPhone.replace(/[^0-9]/g, '');
      const whatsappNotificationUrl = `https://wa.me/${cleanCustomerPhone}?text=${encodeURIComponent(
        `Hi ${bk.customerName}! Your deposit (${formatVenueCurrency(depositPaid, effCurrency)}) for ${bk.service.name} (${bk.referenceCode}) on ${bk.date} at ${
          bk.startTime
        } has been APPROVED and your appointment at ${bk.venue.name} is CONFIRMED!`
      )}`;

      // Dispatch branded confirmation email + .ics invite to client upon manual proof approval
      let emailNotification: { sent: boolean; deliveryProvider?: string; error?: string } = { sent: false };
      try {
        const mailRes = await sendBookingConfirmationEmail(updatedBooking.id);
        emailNotification = { sent: mailRes.sent, deliveryProvider: mailRes.deliveryProvider };
      } catch (mailErr) {
        console.warn('[MerchantBookings] Approval email dispatch failed:', mailErr);
        emailNotification = {
          sent: false,
          error: mailErr instanceof Error ? mailErr.message : 'Email dispatch skipped',
        };
      }

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'PAYMENT_PROOF_APPROVED',
        entityType: 'Payment',
        entityId: paymentId,
        metadata: {
          bookingId: bk.id,
          referenceCode: bk.referenceCode,
          depositPaid,
          remainingBalance,
          emailSent: emailNotification.sent,
          deliveryProvider: emailNotification.deliveryProvider || null,
        },
        ipAddress: req.ip,
      });

      res.json({
        payment: updatedPayment,
        booking: updatedBooking,
        whatsappNotificationUrl,
        emailNotification,
      });
    } catch (err) {
      console.error('Approve payment review error:', err);
      res.status(500).json({ error: 'Failed to approve proof of payment.' });
    }
  }
);

// POST /api/v1/venues/:venueId/payment-reviews/:paymentId/reject — Reject Proof & Release Time-Slot
merchantBookingRouter.post(
  '/payment-reviews/:paymentId/reject',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, paymentId } = req.params;
      const { reason } = req.body as { reason?: string };
      const rejectionReason =
        reason?.trim() || 'Receipt reference or amount could not be verified.';

      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: {
          booking: {
            include: { venue: true, service: true, staff: true },
          },
        },
      });

      if (!payment || payment.booking.venueId !== venueId) {
        res.status(404).json({ error: 'Payment review item not found in this venue.' });
        return;
      }

      const bk = payment.booking;

      const updatedPayment = await prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: 'REJECTED',
          reviewedById: req.user!.userId,
          reviewedAt: new Date(),
          merchantReviewNotes: rejectionReason,
        },
      });

      // Transition booking to CANCELLED so the time-slot is immediately released back to public availability
      const updatedBooking = await prisma.booking.update({
        where: { id: bk.id },
        data: {
          status: 'CANCELLED',
          cancellationReason: `Payment Proof Rejected: ${rejectionReason}`,
        },
        include: {
          venue: true,
          service: true,
          staff: true,
          payments: true,
        },
      });

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'PAYMENT_PROOF_REJECTED',
        entityType: 'Payment',
        entityId: paymentId,
        metadata: {
          bookingId: bk.id,
          referenceCode: bk.referenceCode,
          rejectionReason,
          slotReleased: `${bk.date} ${bk.startTime}`,
        },
        ipAddress: req.ip,
      });

      res.json({
        payment: updatedPayment,
        booking: updatedBooking,
        slotReleased: true,
      });
    } catch (err) {
      console.error('Reject payment review error:', err);
      res.status(500).json({ error: 'Failed to reject proof of payment.' });
    }
  }
);
