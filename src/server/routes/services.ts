import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, tenantMiddleware } from '../middleware/auth';
import { systemCache } from '../lib/cache';
import { recordAuditLog } from '../lib/audit';
import { uploadBufferToCloudinary } from '../lib/cloudinary';
import { calculateServiceDeposit } from '../../shared/depositEngine';

export const serviceRouter = Router({ mergeParams: true });

const categorySchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().optional().nullable(),
  sortOrder: z.number().int().optional().default(0),
});

const createServiceSchema = z.object({
  categoryId: z.string().optional().nullable(),
  name: z.string().min(2).max(120),
  description: z.string().optional().nullable(),
  durationMin: z.number().int().min(5).max(720).default(60),
  bufferBeforeMin: z.number().int().min(0).max(180).default(0),
  bufferAfterMin: z.number().int().min(0).max(180).default(10),
  price: z.number().min(1),
  depositOverride: z.number().min(0).optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  imageBase64: z.string().optional().nullable(),
  requiresIntake: z.boolean().optional().default(false),
  intakePrompt: z.string().optional().nullable(),
  requiresArtUpload: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  staffIds: z.array(z.string()).optional(),
});

const updateServiceSchema = createServiceSchema.partial();

async function invalidateVenueCache(venueId: string): Promise<void> {
  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    select: { slug: true },
  });
  if (venue) {
    await systemCache.invalidate(`venue:slug:${venue.slug}`);
  }
}

// GET /api/v1/venues/:venueId/categories
serviceRouter.get('/categories', async (req: Request, res: Response) => {
  try {
    const { venueId } = req.params;
    const categories = await prisma.serviceCategory.findMany({
      where: { venueId },
      include: {
        services: {
          where: { isActive: true },
          orderBy: { price: 'asc' },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ categories });
  } catch (err) {
    console.error('List categories error:', err);
    res.status(500).json({ error: 'Failed to load service categories.' });
  }
});

// POST /api/v1/venues/:venueId/categories
serviceRouter.post(
  '/categories',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const parsed = categorySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const category = await prisma.serviceCategory.create({
        data: {
          venueId,
          name: parsed.data.name.trim(),
          description: parsed.data.description || null,
          sortOrder: parsed.data.sortOrder,
        },
      });

      await invalidateVenueCache(venueId);
      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'CATEGORY_CREATED',
        entityType: 'ServiceCategory',
        entityId: category.id,
        metadata: { name: category.name },
        ipAddress: req.ip,
      });

      res.status(201).json({ category });
    } catch (err) {
      console.error('Create category error:', err);
      res.status(500).json({ error: 'Failed to create service category.' });
    }
  }
);

// PATCH /api/v1/venues/:venueId/categories/:categoryId
serviceRouter.patch(
  '/categories/:categoryId',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, categoryId } = req.params;
      const parsed = categorySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const existing = await prisma.serviceCategory.findFirst({
        where: { id: categoryId, venueId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Service category not found in this venue.' });
        return;
      }

      const category = await prisma.serviceCategory.update({
        where: { id: categoryId },
        data: parsed.data,
      });

      await invalidateVenueCache(venueId);
      res.json({ category });
    } catch (err) {
      console.error('Update category error:', err);
      res.status(500).json({ error: 'Failed to update service category.' });
    }
  }
);

// DELETE /api/v1/venues/:venueId/categories/:categoryId
serviceRouter.delete(
  '/categories/:categoryId',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, categoryId } = req.params;
      const existing = await prisma.serviceCategory.findFirst({
        where: { id: categoryId, venueId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Service category not found in this venue.' });
        return;
      }

      await prisma.serviceCategory.delete({ where: { id: categoryId } });
      await invalidateVenueCache(venueId);
      res.json({ deleted: true, id: categoryId });
    } catch (err) {
      console.error('Delete category error:', err);
      res.status(500).json({ error: 'Failed to delete service category.' });
    }
  }
);

// GET /api/v1/venues/:venueId/services
serviceRouter.get('/services', async (req: Request, res: Response) => {
  try {
    const { venueId } = req.params;
    const includeInactive = req.query.includeInactive === 'true';

    const venue = await prisma.venue.findUnique({
      where: { id: venueId },
      select: { id: true, depositType: true, depositValue: true, currency: true },
    });

    if (!venue) {
      res.status(404).json({ error: 'Venue not found.' });
      return;
    }

    const services = await prisma.service.findMany({
      where: {
        venueId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        category: true,
        staffAssignments: {
          include: {
            staff: {
              select: {
                id: true,
                name: true,
                roleTitle: true,
                avatarUrl: true,
                isActive: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    const enriched = services.map((srv) => {
      const breakdown = calculateServiceDeposit(
        srv.price,
        { depositType: venue.depositType, depositValue: venue.depositValue },
        srv.depositOverride
      );
      return {
        ...srv,
        depositBreakdown: breakdown,
      };
    });

    res.json({ services: enriched, currency: venue.currency });
  } catch (err) {
    console.error('List services error:', err);
    res.status(500).json({ error: 'Failed to fetch venue services.' });
  }
});

// POST /api/v1/venues/:venueId/services
serviceRouter.post(
  '/services',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const parsed = createServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const data = parsed.data;
      let finalImageUrl = data.imageUrl || null;

      if (data.imageBase64) {
        const cleaned = data.imageBase64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(cleaned, 'base64');
        const uploaded = await uploadBufferToCloudinary(
          buffer,
          `${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
          'services'
        );
        finalImageUrl = uploaded.url;
      }

      const venue = await prisma.venue.findUnique({
        where: { id: venueId },
        select: { depositType: true, depositValue: true },
      });

      if (!venue) {
        res.status(404).json({ error: 'Venue not found.' });
        return;
      }

      const created = await prisma.service.create({
        data: {
          venueId,
          categoryId: data.categoryId || null,
          name: data.name.trim(),
          description: data.description || null,
          durationMin: data.durationMin,
          bufferBeforeMin: data.bufferBeforeMin,
          bufferAfterMin: data.bufferAfterMin,
          price: data.price,
          depositOverride:
            data.depositOverride !== undefined &&
            data.depositOverride !== null &&
            data.depositOverride > 0
              ? data.depositOverride
              : null,
          imageUrl: finalImageUrl,
          requiresIntake: data.requiresIntake,
          intakePrompt: data.intakePrompt || null,
          requiresArtUpload: data.requiresArtUpload,
          isActive: data.isActive,
          ...(data.staffIds && data.staffIds.length > 0
            ? {
                staffAssignments: {
                  create: data.staffIds.map((staffId) => ({ staffId })),
                },
              }
            : {}),
        },
        include: {
          category: true,
          staffAssignments: { include: { staff: true } },
        },
      });

      await invalidateVenueCache(venueId);

      const depositBreakdown = calculateServiceDeposit(
        created!.price,
        { depositType: venue.depositType, depositValue: venue.depositValue },
        created!.depositOverride
      );

      await recordAuditLog({
        venueId,
        userId: req.user!.userId,
        action: 'SERVICE_CREATED',
        entityType: 'Service',
        entityId: created!.id,
        metadata: { name: created!.name, price: created!.price, depositBreakdown },
        ipAddress: req.ip,
      });

      res.status(201).json({
        service: {
          ...created,
          depositBreakdown,
        },
      });
    } catch (err) {
      console.error('Create service error:', err);
      res.status(500).json({ error: 'Failed to create service.' });
    }
  }
);

// PATCH /api/v1/venues/:venueId/services/:serviceId
serviceRouter.patch(
  '/services/:serviceId',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, serviceId } = req.params;
      const parsed = updateServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const existing = await prisma.service.findFirst({
        where: { id: serviceId, venueId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Service not found in this venue.' });
        return;
      }

      const data = parsed.data;
      let finalImageUrl = data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl;

      if (data.imageBase64) {
        const cleaned = data.imageBase64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(cleaned, 'base64');
        const uploaded = await uploadBufferToCloudinary(
          buffer,
          `service-${serviceId}.png`,
          'services'
        );
        finalImageUrl = uploaded.url;
      }

      const venue = await prisma.venue.findUnique({
        where: { id: venueId },
        select: { depositType: true, depositValue: true },
      });

      if (data.staffIds !== undefined) {
        await prisma.staffService.deleteMany({ where: { serviceId } });
        if (data.staffIds.length > 0) {
          await prisma.staffService.createMany({
            data: data.staffIds.map((staffId) => ({
              staffId,
              serviceId,
            })),
            skipDuplicates: true,
          });
        }
      }

      const updated = await prisma.service.update({
        where: { id: serviceId },
        data: {
          ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
          ...(data.name !== undefined ? { name: data.name.trim() } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.durationMin !== undefined ? { durationMin: data.durationMin } : {}),
          ...(data.bufferBeforeMin !== undefined
            ? { bufferBeforeMin: data.bufferBeforeMin }
            : {}),
          ...(data.bufferAfterMin !== undefined ? { bufferAfterMin: data.bufferAfterMin } : {}),
          ...(data.price !== undefined ? { price: data.price } : {}),
          ...(data.depositOverride !== undefined
            ? { depositOverride: data.depositOverride }
            : {}),
          imageUrl: finalImageUrl,
          ...(data.requiresIntake !== undefined ? { requiresIntake: data.requiresIntake } : {}),
          ...(data.intakePrompt !== undefined ? { intakePrompt: data.intakePrompt } : {}),
          ...(data.requiresArtUpload !== undefined
            ? { requiresArtUpload: data.requiresArtUpload }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
        include: {
          category: true,
          staffAssignments: { include: { staff: true } },
        },
      });

      await invalidateVenueCache(venueId);

      const depositBreakdown = calculateServiceDeposit(
        updated!.price,
        { depositType: venue!.depositType, depositValue: venue!.depositValue },
        updated!.depositOverride
      );

      res.json({
        service: {
          ...updated,
          depositBreakdown,
        },
      });
    } catch (err) {
      console.error('Update service error:', err);
      res.status(500).json({ error: 'Failed to update service.' });
    }
  }
);

// DELETE /api/v1/venues/:venueId/services/:serviceId
serviceRouter.delete(
  '/services/:serviceId',
  requireAuth,
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId, serviceId } = req.params;
      const existing = await prisma.service.findFirst({
        where: { id: serviceId, venueId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Service not found in this venue.' });
        return;
      }

      const bookingCount = await prisma.booking.count({ where: { serviceId } });
      if (bookingCount > 0) {
        // Soft-archive if historical bookings exist
        const archived = await prisma.service.update({
          where: { id: serviceId },
          data: { isActive: false },
        });
        await invalidateVenueCache(venueId);
        res.json({ deleted: true, softArchived: true, service: archived });
        return;
      }

      await prisma.service.delete({ where: { id: serviceId } });
      await invalidateVenueCache(venueId);
      res.json({ deleted: true, softArchived: false, id: serviceId });
    } catch (err) {
      console.error('Delete service error:', err);
      res.status(500).json({ error: 'Failed to delete service.' });
    }
  }
);
