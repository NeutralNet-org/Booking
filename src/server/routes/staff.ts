import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, tenantMiddleware } from '../middleware/auth';
import { systemCache } from '../lib/cache';
import { recordAuditLog } from '../lib/audit';
import { uploadBufferToCloudinary } from '../lib/cloudinary';
import { DEFAULT_WORKING_HOURS, DEFAULT_BREAK_TIMES } from '../../shared/industryPacks';

export const staffRouter = Router({ mergeParams: true });

const dayShiftSchema = z.object({
  isOpen: z.boolean(),
  start: z.string().regex(/^\d{2}:\d{2}$/, 'Must be HH:mm format'),
  end: z.string().regex(/^\d{2}:\d{2}$/, 'Must be HH:mm format'),
});

const weeklyHoursSchema = z.object({
  monday: dayShiftSchema,
  tuesday: dayShiftSchema,
  wednesday: dayShiftSchema,
  thursday: dayShiftSchema,
  friday: dayShiftSchema,
  saturday: dayShiftSchema,
  sunday: dayShiftSchema,
});

const breakItemSchema = z.object({
  start: z.string().regex(/^\d{2}:\d{2}$/, 'Must be HH:mm format'),
  end: z.string().regex(/^\d{2}:\d{2}$/, 'Must be HH:mm format'),
  label: z.string().optional().default('Break'),
});

const createStaffSchema = z.object({
  name: z.string().min(2).max(100),
  roleTitle: z.string().min(2).max(100).optional().default('Senior Specialist'),
  bio: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  avatarUrl: z.string().optional().nullable(),
  avatarBase64: z.string().optional().nullable(),
  portfolioUrls: z.array(z.string()).optional(),
  workingHours: weeklyHoursSchema.optional(),
  breakTimes: z.array(breakItemSchema).optional(),
  isActive: z.boolean().optional().default(true),
  serviceIds: z.array(z.string()).optional(),
});

const updateStaffSchema = createStaffSchema.partial();

async function invalidateVenueCache(venueId: string): Promise<void> {
  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    select: { slug: true },
  });
  if (venue) {
    await systemCache.invalidate(`venue:slug:${venue.slug}`);
  }
}

// GET /api/v1/venues/:venueId/staff
staffRouter.get('/', async (req: Request, res: Response) => {
  try {
    const { venueId } = req.params;
    const includeInactive = req.query.includeInactive === 'true';

    const staff = await prisma.staff.findMany({
      where: {
        venueId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        assignedServices: {
          include: {
            service: {
              select: {
                id: true,
                name: true,
                durationMin: true,
                price: true,
                isActive: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ staff });
  } catch (err) {
    console.error('List staff error:', err);
    res.status(500).json({ error: 'Failed to fetch venue specialists.' });
  }
});

// POST /api/v1/venues/:venueId/staff
staffRouter.post(
  '/',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const parsed = createStaffSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const data = parsed.data;
      let finalAvatarUrl = data.avatarUrl || null;

      if (data.avatarBase64) {
        const cleaned = data.avatarBase64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(cleaned, 'base64');
        const uploaded = await uploadBufferToCloudinary(
          buffer,
          `staff-${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
          'staff'
        );
        finalAvatarUrl = uploaded.url;
      }

      const created = await prisma.staff.create({
        data: {
          venueId,
          name: data.name.trim(),
          roleTitle: data.roleTitle,
          bio: data.bio || null,
          email: data.email || null,
          phone: data.phone || null,
          avatarUrl: finalAvatarUrl,
          portfolioUrls: (data.portfolioUrls || []) as Prisma.InputJsonValue,
          workingHours: (data.workingHours || DEFAULT_WORKING_HOURS) as Prisma.InputJsonValue,
          breakTimes: (data.breakTimes || DEFAULT_BREAK_TIMES) as Prisma.InputJsonValue,
          isActive: data.isActive,
          ...(data.serviceIds && data.serviceIds.length > 0
            ? {
                assignedServices: {
                  create: data.serviceIds.map((serviceId) => ({ serviceId })),
                },
              }
            : {}),
        },
        include: {
          assignedServices: {
            include: { service: true },
          },
        },
      });

      await invalidateVenueCache(venueId);

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'STAFF_CREATED',
        entityType: 'Staff',
        entityId: created!.id,
        metadata: { name: created!.name, roleTitle: created!.roleTitle },
        ipAddress: req.ip,
      });

      res.status(201).json({ staff: created });
    } catch (err) {
      console.error('Create staff error:', err);
      res.status(500).json({ error: 'Failed to create specialist.' });
    }
  }
);

// PATCH /api/v1/venues/:venueId/staff/:staffId
staffRouter.patch(
  '/:staffId',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, staffId } = req.params;
      const parsed = updateStaffSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const existing = await prisma.staff.findFirst({
        where: { id: staffId, venueId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Specialist not found in this venue.' });
        return;
      }

      const data = parsed.data;
      let finalAvatarUrl = data.avatarUrl !== undefined ? data.avatarUrl : existing.avatarUrl;

      if (data.avatarBase64) {
        const cleaned = data.avatarBase64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(cleaned, 'base64');
        const uploaded = await uploadBufferToCloudinary(
          buffer,
          `staff-${staffId}.png`,
          'staff'
        );
        finalAvatarUrl = uploaded.url;
      }

      if (data.serviceIds !== undefined) {
        await prisma.staffService.deleteMany({ where: { staffId } });
        if (data.serviceIds.length > 0) {
          await prisma.staffService.createMany({
            data: data.serviceIds.map((serviceId) => ({
              staffId,
              serviceId,
            })),
            skipDuplicates: true,
          });
        }
      }

      const updated = await prisma.staff.update({
        where: { id: staffId },
        data: {
          ...(data.name !== undefined ? { name: data.name.trim() } : {}),
          ...(data.roleTitle !== undefined ? { roleTitle: data.roleTitle } : {}),
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          avatarUrl: finalAvatarUrl,
          ...(data.portfolioUrls !== undefined
            ? { portfolioUrls: data.portfolioUrls as Prisma.InputJsonValue }
            : {}),
          ...(data.workingHours !== undefined
            ? { workingHours: data.workingHours as Prisma.InputJsonValue }
            : {}),
          ...(data.breakTimes !== undefined
            ? { breakTimes: data.breakTimes as Prisma.InputJsonValue }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
        include: {
          assignedServices: {
            include: { service: true },
          },
        },
      });

      await invalidateVenueCache(venueId);
      res.json({ staff: updated });
    } catch (err) {
      console.error('Update staff error:', err);
      res.status(500).json({ error: 'Failed to update specialist.' });
    }
  }
);

// PUT /api/v1/venues/:venueId/staff/:staffId/schedule — Dedicated Weekly Shift & Break Roster endpoint
staffRouter.put(
  '/:staffId/schedule',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, staffId } = req.params;
      const schedulePayloadSchema = z.object({
        workingHours: weeklyHoursSchema,
        breakTimes: z.array(breakItemSchema).optional(),
      });

      const parsed = schedulePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const existing = await prisma.staff.findFirst({
        where: { id: staffId, venueId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Specialist not found in this venue.' });
        return;
      }

      const updated = await prisma.staff.update({
        where: { id: staffId },
        data: {
          workingHours: parsed.data.workingHours as Prisma.InputJsonValue,
          ...(parsed.data.breakTimes !== undefined
            ? { breakTimes: parsed.data.breakTimes as Prisma.InputJsonValue }
            : {}),
        },
        include: {
          assignedServices: { include: { service: true } },
        },
      });

      await invalidateVenueCache(venueId);
      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'STAFF_SCHEDULE_UPDATED',
        entityType: 'Staff',
        entityId: staffId,
        metadata: { name: updated.name },
        ipAddress: req.ip,
      });

      res.json({ staff: updated });
    } catch (err) {
      console.error('Update staff schedule error:', err);
      res.status(500).json({ error: 'Failed to update specialist weekly schedule.' });
    }
  }
);

// DELETE /api/v1/venues/:venueId/staff/:staffId
staffRouter.delete(
  '/:staffId',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, staffId } = req.params;
      const existing = await prisma.staff.findFirst({
        where: { id: staffId, venueId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Specialist not found in this venue.' });
        return;
      }

      const bookingCount = await prisma.booking.count({ where: { staffId } });
      if (bookingCount > 0) {
        const archived = await prisma.staff.update({
          where: { id: staffId },
          data: { isActive: false },
        });
        await invalidateVenueCache(venueId);
        res.json({ deleted: true, softArchived: true, staff: archived });
        return;
      }

      await prisma.staff.delete({ where: { id: staffId } });
      await invalidateVenueCache(venueId);
      res.json({ deleted: true, softArchived: false, id: staffId });
    } catch (err) {
      console.error('Delete staff error:', err);
      res.status(500).json({ error: 'Failed to delete specialist.' });
    }
  }
);
