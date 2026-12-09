import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { SlotGenerationService } from '../services/slotEngine';
import { calculateServiceDeposit } from '../../shared/depositEngine';
import { uploadBufferToCloudinary } from '../lib/cloudinary';
import { recordAuditLog } from '../lib/audit';
import { optionalAuth } from '../middleware/auth';
import {
  generateIcsCalendarInvite,
  generateWhatsAppBookingLinks,
  sendBookingConfirmationEmail,
} from '../services/communicationService';
import { timeToMinutes, minutesToTime } from '../../shared/slotMath';
import { sanitizeVenueForPublic } from '../../shared/paymentConfig';

export const bookingRouter = Router();

const createBookingSchema = z.object({
  venueId: z.string().min(1),
  serviceId: z.string().min(1),
  staffId: z.string().optional().default('ANY'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:mm'),
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(5).max(40),
  intakeNotes: z.string().optional().nullable(),
  healthDisclaimer: z.boolean().optional().default(true),
  referenceImageUrl: z.string().optional().nullable(),
  referenceImageBase64: z.string().optional().nullable(),
});

function generateBookingReference(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `BK-2026-${suffix}`;
}

export function computeHoursUntilAppointment(dateStr: string, startTimeStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = startTimeStr.split(':').map(Number);
  const apptUtcMs = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
  const diffHours = (apptUtcMs - Date.now()) / (1000 * 60 * 60);
  return Math.round(diffHours * 10) / 10;
}

function verifyCustomerContactMatch(
  booking: { customerEmail: string; customerPhone: string },
  contact: string
): boolean {
  const trimmed = contact.trim().toLowerCase();
  if (booking.customerEmail.toLowerCase() === trimmed) {
    return true;
  }
  const cleanStoredPhone = booking.customerPhone.replace(/[^0-9]/g, '');
  const cleanInputPhone = trimmed.replace(/[^0-9]/g, '');
  if (cleanInputPhone.length >= 6 && cleanStoredPhone.endsWith(cleanInputPhone)) {
    return true;
  }
  return false;
}

// GET /api/v1/venues/:venueId/availability?serviceId=...&date=YYYY-MM-DD&staffId=...
export async function handleGetAvailability(req: Request, res: Response): Promise<void> {
  try {
    const venueId = req.params.venueId;
    const serviceId = req.query.serviceId as string;
    const date = req.query.date as string;
    const staffId = (req.query.staffId as string) || 'ANY';

    if (!venueId || !serviceId || !date) {
      res.status(400).json({
        error: 'venueId, serviceId, and date (YYYY-MM-DD) are required query parameters.',
      });
      return;
    }

    const availability = await SlotGenerationService.generateAvailableSlots({
      venueId,
      serviceId,
      targetDate: date,
      staffId,
    });

    res.json(availability);
  } catch (err) {
    console.error('Availability error:', err);
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to compute available slots.',
    });
  }
}

// POST /api/v1/bookings — Create appointment with atomic slot collision check
bookingRouter.post('/', optionalAuth, async (req: Request, res: Response) => {
  try {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;

    // 1. Verify slot availability using SlotGenerationService
    const availability = await SlotGenerationService.generateAvailableSlots({
      venueId: data.venueId,
      serviceId: data.serviceId,
      targetDate: data.date,
      staffId: data.staffId,
    });

    const matchingSlot = availability.slots.find((s) => s.startTime === data.startTime);
    if (!matchingSlot) {
      res.status(409).json({
        error: `Selected time slot (${data.startTime} on ${data.date}) is no longer available or collides with another appointment/buffer.`,
      });
      return;
    }

    const assignedStaffId =
      data.staffId && data.staffId !== 'ANY'
        ? data.staffId
        : matchingSlot.recommendedStaffId;

    // 2. Fetch Venue, Service & Staff with strict multi-tenant ownership verification
    const [venue, service, staffMember] = await Promise.all([
      prisma.venue.findUnique({ where: { id: data.venueId } }),
      prisma.service.findUnique({ where: { id: data.serviceId } }),
      assignedStaffId ? prisma.staff.findUnique({ where: { id: assignedStaffId } }) : null,
    ]);

    if (!venue || !service) {
      res.status(404).json({ error: 'Venue or Service not found.' });
      return;
    }

    if (service.venueId !== venue.id) {
      res.status(403).json({
        error: 'Tenant isolation error: Selected service does not belong to this venue.',
      });
      return;
    }

    if (staffMember && staffMember.venueId !== venue.id) {
      res.status(403).json({
        error: 'Tenant isolation error: Selected specialist does not belong to this venue.',
      });
      return;
    }

    const breakdown = calculateServiceDeposit(
      service.price,
      { depositType: venue.depositType, depositValue: venue.depositValue },
      service.depositOverride
    );

    // 3. Optional artwork/reference upload to Cloudinary
    let finalReferenceImageUrl = data.referenceImageUrl || null;
    if (data.referenceImageBase64) {
      const cleaned = data.referenceImageBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleaned, 'base64');
      const uploaded = await uploadBufferToCloudinary(
        buffer,
        `intake-ref-${Date.now()}.png`,
        'intake_artwork'
      );
      finalReferenceImageUrl = uploaded.url;
    }

    // 4. Generate unique BK-2026-XXXXX reference code
    let referenceCode = generateBookingReference();
    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await prisma.booking.findUnique({ where: { referenceCode } });
      if (!exists) break;
      referenceCode = generateBookingReference();
    }

    const booking = await prisma.booking.create({
      data: {
        referenceCode,
        venueId: venue.id,
        serviceId: service.id,
        staffId: assignedStaffId,
        customerId: req.user?.userId || null,
        customerName: data.customerName.trim(),
        customerEmail: data.customerEmail.toLowerCase().trim(),
        customerPhone: data.customerPhone.trim(),
        intakeNotes: data.intakeNotes || null,
        healthDisclaimer: data.healthDisclaimer,
        referenceImageUrl: finalReferenceImageUrl,
        date: data.date,
        startTime: matchingSlot.startTime,
        endTime: matchingSlot.endTime,
        status: 'PENDING_PAYMENT',
        totalAmount: breakdown.fullPrice,
        depositAmount: breakdown.depositAmount,
        depositPaid: 0,
        remainingBalance: breakdown.fullPrice,
      },
      include: {
        venue: {
          select: {
            id: true,
            name: true,
            slug: true,
            currency: true,
            whatsappPhone: true,
            paymentInstructions: true,
            cancellationWindowHrs: true,
            cancellationPolicy: true,
          },
        },
        service: true,
        staff: {
          select: {
            id: true,
            name: true,
            roleTitle: true,
            avatarUrl: true,
          },
        },
        payments: true,
      },
    });

    await recordAuditLog({
      venueId: venue.id,
      userId: req.user?.userId || null,
      action: 'BOOKING_CREATED',
      entityType: 'Booking',
      entityId: booking.id,
      metadata: {
        referenceCode: booking.referenceCode,
        date: booking.date,
        startTime: booking.startTime,
        depositAmount: booking.depositAmount,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      booking,
      depositBreakdown: breakdown,
    });
  } catch (err) {
    console.error('Create booking error:', err);
    res.status(500).json({ error: 'Failed to create appointment booking.' });
  }
});

// POST /api/v1/bookings/lookup — Customer Self-Service Portal Lookup (Reference Code + Email/Phone)
const lookupSchema = z.object({
  referenceCode: z.string().min(4),
  contact: z.string().min(3),
});

bookingRouter.post('/lookup', async (req: Request, res: Response) => {
  try {
    const parsed = lookupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Both Booking Reference Code and Email/Phone are required.',
      });
      return;
    }

    const refCode = parsed.data.referenceCode.toUpperCase().trim();
    const booking = await prisma.booking.findUnique({
      where: { referenceCode: refCode },
      include: {
        venue: true,
        service: true,
        staff: true,
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!booking || !verifyCustomerContactMatch(booking, parsed.data.contact)) {
      res.status(404).json({
        error: 'No matching appointment found for that Reference Code and Email/Phone.',
      });
      return;
    }

    // Optional venue-scoped isolation when looked up from a specific venue storefront
    const scopedVenueSlug = typeof req.body?.venueSlug === 'string' ? req.body.venueSlug.trim().toLowerCase() : '';
    if (scopedVenueSlug && booking.venue.slug.toLowerCase() !== scopedVenueSlug) {
      res.status(404).json({
        error: 'No matching appointment found at this venue.',
      });
      return;
    }

    const hoursUntilAppointment = computeHoursUntilAppointment(
      booking.date,
      booking.startTime
    );
    const cancellationWindowHrs = booking.venue.cancellationWindowHrs || 24;
    const canModifyOrCancel =
      booking.status !== 'CANCELLED' &&
      booking.status !== 'COMPLETED' &&
      booking.status !== 'NO_SHOW' &&
      hoursUntilAppointment >= cancellationWindowHrs;

    const whatsappLinks = generateWhatsAppBookingLinks(booking);

    res.json({
      booking: {
        ...booking,
        venue: sanitizeVenueForPublic(booking.venue),
      },
      policy: {
        hoursUntilAppointment,
        cancellationWindowHrs,
        canModifyOrCancel,
        cancellationPolicy: booking.venue.cancellationPolicy,
      },
      whatsappLinks,
      icsDownloadUrl: `/api/v1/bookings/${booking.id}/ics`,
    });
  } catch (err) {
    console.error('Customer lookup error:', err);
    res.status(500).json({ error: 'Failed to look up appointment.' });
  }
});

// GET /api/v1/bookings/reference/:referenceCode
bookingRouter.get('/reference/:referenceCode', async (req: Request, res: Response) => {
  try {
    const referenceCode = req.params.referenceCode.toUpperCase().trim();
    const booking = await prisma.booking.findUnique({
      where: { referenceCode },
      include: {
        venue: true,
        service: true,
        staff: true,
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!booking) {
      res.status(404).json({ error: 'Booking reference not found.' });
      return;
    }

    res.json({ booking });
  } catch (err) {
    console.error('Get booking by reference error:', err);
    res.status(500).json({ error: 'Failed to lookup booking.' });
  }
});

// GET /api/v1/bookings/:id/ics — Download RFC 5545 iCalendar (.ics) invite file
bookingRouter.get('/:id/ics', async (req: Request, res: Response) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: {
        venue: true,
        service: true,
        staff: true,
      },
    });

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const icsContent = generateIcsCalendarInvite(booking);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="appointment-${booking.referenceCode}.ics"`
    );
    res.send(icsContent);
  } catch (err) {
    console.error('Download ICS error:', err);
    res.status(500).json({ error: 'Failed to generate .ics calendar invite.' });
  }
});

// POST /api/v1/bookings/:id/notify — Dispatch confirmation email + .ics invite & return WhatsApp links
bookingRouter.post('/:id/notify', async (req: Request, res: Response) => {
  try {
    const dispatchResult = await sendBookingConfirmationEmail(req.params.id);
    res.json(dispatchResult);
  } catch (err) {
    console.error('Notify booking error:', err);
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to dispatch notifications.',
    });
  }
});

// POST /api/v1/bookings/:id/customer-reschedule — Self-Service Reschedule enforcing venue cancellationWindowHrs
const customerRescheduleSchema = z.object({
  contact: z.string().min(3),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
});

bookingRouter.post('/:id/customer-reschedule', async (req: Request, res: Response) => {
  try {
    const parsed = customerRescheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { venue: true, service: true, staff: true },
    });

    if (!booking || !verifyCustomerContactMatch(booking, parsed.data.contact)) {
      res.status(404).json({ error: 'Booking not found or contact does not match.' });
      return;
    }

    const hoursUntil = computeHoursUntilAppointment(booking.date, booking.startTime);
    const windowHrs = booking.venue.cancellationWindowHrs || 24;

    if (hoursUntil < windowHrs) {
      res.status(403).json({
        error: `Cannot reschedule within ${windowHrs} hours of your appointment (${hoursUntil}h remaining). Please contact ${booking.venue.name} via WhatsApp.`,
      });
      return;
    }

    const startMin = timeToMinutes(parsed.data.startTime);
    const endMin = startMin + booking.service.durationMin;
    const newEndTime = minutesToTime(endMin);

    // Check for collision on the target date/time
    const conflicts = await prisma.booking.findMany({
      where: {
        venueId: booking.venueId,
        staffId: booking.staffId,
        date: parsed.data.date,
        id: { not: booking.id },
        status: {
          in: ['PENDING_PAYMENT', 'PAYMENT_REVIEW', 'CONFIRMED', 'RESCHEDULED'],
        },
      },
    });

    const hasCollision = conflicts.some((other) => {
      const oStart = timeToMinutes(other.startTime);
      const oEnd = timeToMinutes(other.endTime);
      return startMin < oEnd && oStart < endMin;
    });

    if (hasCollision) {
      res.status(409).json({
        error: `Selected time slot (${parsed.data.startTime} on ${parsed.data.date}) is already taken.`,
      });
      return;
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        date: parsed.data.date,
        startTime: parsed.data.startTime,
        endTime: newEndTime,
        status: 'RESCHEDULED',
      },
      include: {
        venue: true,
        service: true,
        staff: true,
        payments: true,
      },
    });

    await recordAuditLog({
      venueId: booking.venueId,
      action: 'CUSTOMER_SELF_RESCHEDULED',
      entityType: 'Booking',
      entityId: booking.id,
      metadata: {
        referenceCode: booking.referenceCode,
        fromDate: booking.date,
        fromStartTime: booking.startTime,
        toDate: updated.date,
        toStartTime: updated.startTime,
      },
      ipAddress: req.ip,
    });

    res.json({ booking: updated });
  } catch (err) {
    console.error('Customer self-reschedule error:', err);
    res.status(500).json({ error: 'Failed to reschedule appointment.' });
  }
});

// POST /api/v1/bookings/:id/customer-cancel — Self-Service Cancellation enforcing venue cancellationWindowHrs
const customerCancelSchema = z.object({
  contact: z.string().min(3),
  reason: z.string().optional().default('Cancelled by customer via self-service portal'),
});

bookingRouter.post('/:id/customer-cancel', async (req: Request, res: Response) => {
  try {
    const parsed = customerCancelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { venue: true, service: true, staff: true },
    });

    if (!booking || !verifyCustomerContactMatch(booking, parsed.data.contact)) {
      res.status(404).json({ error: 'Booking not found or contact does not match.' });
      return;
    }

    const hoursUntil = computeHoursUntilAppointment(booking.date, booking.startTime);
    const windowHrs = booking.venue.cancellationWindowHrs || 24;

    if (hoursUntil < windowHrs) {
      res.status(403).json({
        error: `Self-service cancellation is locked within ${windowHrs} hours of your appointment (${hoursUntil}h remaining).`,
      });
      return;
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CANCELLED',
        cancellationReason: parsed.data.reason,
      },
      include: {
        venue: true,
        service: true,
        staff: true,
        payments: true,
      },
    });

    await recordAuditLog({
      venueId: booking.venueId,
      action: 'CUSTOMER_SELF_CANCELLED',
      entityType: 'Booking',
      entityId: booking.id,
      metadata: {
        referenceCode: booking.referenceCode,
        reason: parsed.data.reason,
      },
      ipAddress: req.ip,
    });

    res.json({ booking: updated, slotReleased: true });
  } catch (err) {
    console.error('Customer self-cancel error:', err);
    res.status(500).json({ error: 'Failed to cancel appointment.' });
  }
});

// GET /api/v1/bookings/:id
bookingRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: {
        venue: true,
        service: true,
        staff: true,
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    res.json({ booking });
  } catch (err) {
    console.error('Get booking error:', err);
    res.status(500).json({ error: 'Failed to load booking.' });
  }
});
