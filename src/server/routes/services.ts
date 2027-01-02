import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole, tenantMiddleware } from '../middleware/auth';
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

const transferServiceSchema = z.object({
  targetVenueId: z.string().min(1),
  mode: z.enum(['MOVE', 'COPY']).default('COPY'),
  archiveSourceIfBooked: z.boolean().optional().default(false),
  targetCategoryId: z.string().optional().nullable(),
  createCategoryIfMissing: z.boolean().optional().default(true),
  assignAllTargetStaff: z.boolean().optional().default(true),
  targetStaffIds: z.array(z.string()).optional(),
});

class TransferError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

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

      if (data.categoryId) {
        const catOk = await prisma.serviceCategory.findFirst({
          where: { id: data.categoryId, venueId },
          select: { id: true },
        });
        if (!catOk) {
          res.status(400).json({ error: 'Selected category does not belong to this venue.' });
          return;
        }
      }

      let validStaffIds: string[] = [];
      if (data.staffIds && data.staffIds.length > 0) {
        const staffRows = await prisma.staff.findMany({
          where: { id: { in: data.staffIds }, venueId },
          select: { id: true },
        });
        if (staffRows.length !== new Set(data.staffIds).size) {
          res.status(400).json({ error: 'One or more assigned specialists do not belong to this venue.' });
          return;
        }
        validStaffIds = staffRows.map((s) => s.id);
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
          ...(validStaffIds.length > 0
            ? {
                staffAssignments: {
                  create: validStaffIds.map((staffId) => ({ staffId })),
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

      if (data.categoryId) {
        const catOk = await prisma.serviceCategory.findFirst({
          where: { id: data.categoryId, venueId },
          select: { id: true },
        });
        if (!catOk) {
          res.status(400).json({ error: 'Selected category does not belong to this venue.' });
          return;
        }
      }

      if (data.staffIds !== undefined) {
        const uniqueStaffIds = Array.from(new Set(data.staffIds));
        if (uniqueStaffIds.length > 0) {
          const staffRows = await prisma.staff.findMany({
            where: { id: { in: uniqueStaffIds }, venueId },
            select: { id: true },
          });
          if (staffRows.length !== uniqueStaffIds.length) {
            res.status(400).json({ error: 'One or more assigned specialists do not belong to this venue.' });
            return;
          }
        }
        await prisma.$transaction(async (tx) => {
          await tx.staffService.deleteMany({ where: { serviceId } });
          if (uniqueStaffIds.length > 0) {
            await tx.staffService.createMany({
              data: uniqueStaffIds.map((staffId) => ({
                staffId,
                serviceId,
              })),
              skipDuplicates: true,
            });
          }
        });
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

// POST /api/v1/venues/:venueId/services/:serviceId/transfer
// Atomically MOVE or COPY a service to another venue with strict multi-tenant isolation & booking-history safety.
serviceRouter.post(
  '/services/:serviceId/transfer',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MERCHANT'),
  tenantMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { venueId: sourceVenueId, serviceId } = req.params;
      const parsed = transferServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const {
        targetVenueId,
        mode,
        archiveSourceIfBooked,
        targetCategoryId,
        createCategoryIfMissing,
        assignAllTargetStaff,
        targetStaffIds,
      } = parsed.data;

      if (targetVenueId === sourceVenueId) {
        res.status(400).json({ error: 'Target venue must be different from the source venue.' });
        return;
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1. Verify source service strictly belongs to sourceVenueId
        const sourceService = await tx.service.findFirst({
          where: { id: serviceId, venueId: sourceVenueId },
          include: {
            category: true,
            venue: { select: { id: true, name: true, slug: true, themeConfig: true } },
          },
        });
        if (!sourceService) {
          throw new TransferError(404, 'Service not found in the source venue.', 'SOURCE_NOT_FOUND');
        }

        // 2. Verify target venue exists AND caller is authorized to mutate target venue
        const targetVenue = await tx.venue.findUnique({
          where: { id: targetVenueId },
          select: {
            id: true,
            name: true,
            slug: true,
            ownerId: true,
            themeConfig: true,
            depositType: true,
            depositValue: true,
          },
        });
        if (!targetVenue) {
          throw new TransferError(404, 'Target venue not found.', 'TARGET_NOT_FOUND');
        }
        if (req.user!.role !== 'SUPER_ADMIN' && targetVenue.ownerId !== req.user!.userId) {
          throw new TransferError(
            403,
            'Access denied: you do not own the target venue.',
            'TARGET_FORBIDDEN'
          );
        }

        // 3. Strictly resolve destination category inside targetVenueId (never cross-link categories!)
        let resolvedCategoryId: string | null = null;
        if (targetCategoryId) {
          const explicitCat = await tx.serviceCategory.findFirst({
            where: { id: targetCategoryId, venueId: targetVenueId },
            select: { id: true },
          });
          if (!explicitCat) {
            throw new TransferError(
              400,
              'Selected target category does not belong to the target venue.',
              'INVALID_TARGET_CATEGORY'
            );
          }
          resolvedCategoryId = explicitCat.id;
        } else if (sourceService.category?.name) {
          const existingCats = await tx.serviceCategory.findMany({
            where: { venueId: targetVenueId },
            select: { id: true, name: true, sortOrder: true },
          });
          const match = existingCats.find(
            (c) => c.name.trim().toLowerCase() === sourceService.category!.name.trim().toLowerCase()
          );
          if (match) {
            resolvedCategoryId = match.id;
          } else if (createCategoryIfMissing) {
            const maxSort = existingCats.reduce((m, c) => Math.max(m, c.sortOrder || 0), 0);
            const newCat = await tx.serviceCategory.create({
              data: {
                venueId: targetVenueId,
                name: sourceService.category.name.trim(),
                description: sourceService.category.description || null,
                sortOrder: maxSort + 1,
              },
            });
            resolvedCategoryId = newCat.id;
          }
        }

        // 4. Resolve destination staff strictly belonging to targetVenueId (never leak source staff!)
        let validTargetStaffIds: string[] = [];
        if (Array.isArray(targetStaffIds) && targetStaffIds.length > 0) {
          const uniqueTargetIds = Array.from(new Set(targetStaffIds));
          const rows = await tx.staff.findMany({
            where: { id: { in: uniqueTargetIds }, venueId: targetVenueId },
            select: { id: true },
          });
          if (rows.length !== uniqueTargetIds.length) {
            throw new TransferError(
              400,
              'One or more target specialists do not belong to the target venue.',
              'INVALID_TARGET_STAFF'
            );
          }
          validTargetStaffIds = rows.map((r) => r.id);
        } else if (assignAllTargetStaff) {
          const activeTargetStaff = await tx.staff.findMany({
            where: { venueId: targetVenueId, isActive: true },
            select: { id: true },
          });
          validTargetStaffIds = activeTargetStaff.map((s) => s.id);
        }

        const removeFromServiceOrder = (themeConfig: unknown, idToRemove: string) => {
          const tc =
            themeConfig && typeof themeConfig === 'object'
              ? { ...(themeConfig as Record<string, unknown>) }
              : {};
          if (Array.isArray(tc.serviceOrder)) {
            tc.serviceOrder = tc.serviceOrder.filter((id) => id !== idToRemove);
          }
          return tc;
        };

        const appendToServiceOrder = (themeConfig: unknown, idToAdd: string) => {
          const tc =
            themeConfig && typeof themeConfig === 'object'
              ? { ...(themeConfig as Record<string, unknown>) }
              : {};
          const existingOrder = Array.isArray(tc.serviceOrder)
            ? tc.serviceOrder.filter((id): id is string => typeof id === 'string')
            : [];
          if (!existingOrder.includes(idToAdd)) {
            tc.serviceOrder = [...existingOrder, idToAdd];
          }
          return tc;
        };

        // 5. Execute MOVE vs COPY atomically
        let strategy: 'MOVED' | 'CLONED_AND_ARCHIVED' | 'COPIED' = 'COPIED';
        let resultingServiceId = '';

        if (mode === 'MOVE') {
          const bookingCount = await tx.booking.count({
            where: { serviceId, venueId: sourceVenueId },
          });

          if (bookingCount === 0) {
            // Hard atomic move with conditional where { id, venueId } to prevent races
            const moveRes = await tx.service.updateMany({
              where: { id: serviceId, venueId: sourceVenueId },
              data: {
                venueId: targetVenueId,
                categoryId: resolvedCategoryId,
                isActive: true,
              },
            });
            if (moveRes.count !== 1) {
              throw new TransferError(
                409,
                'Service was modified or moved concurrently. Please refresh and try again.',
                'CONCURRENT_MODIFICATION'
              );
            }

            // Detach ALL source venue staff links & attach only verified target venue staff
            await tx.staffService.deleteMany({ where: { serviceId } });
            if (validTargetStaffIds.length > 0) {
              await tx.staffService.createMany({
                data: validTargetStaffIds.map((staffId) => ({ staffId, serviceId })),
                skipDuplicates: true,
              });
            }

            // Clean up source serviceOrder & append to target serviceOrder
            await tx.venue.update({
              where: { id: sourceVenueId },
              data: {
                themeConfig: removeFromServiceOrder(
                  sourceService.venue.themeConfig,
                  serviceId
                ) as Prisma.InputJsonValue,
              },
            });
            await tx.venue.update({
              where: { id: targetVenueId },
              data: {
                themeConfig: appendToServiceOrder(
                  targetVenue.themeConfig,
                  serviceId
                ) as Prisma.InputJsonValue,
              },
            });

            strategy = 'MOVED';
            resultingServiceId = serviceId;
          } else if (!archiveSourceIfBooked) {
            throw new TransferError(
              409,
              `This service has ${bookingCount} existing booking(s) in ${sourceService.venue.name}. Enable "Clone & archive source if booked" or use Copy to preserve booking history without mixing venue records.`,
              'SERVICE_HAS_BOOKINGS'
            );
          } else {
            // Safe Move: clone into targetVenueId + soft-archive in sourceVenueId atomically
            const cloned = await tx.service.create({
              data: {
                venueId: targetVenueId,
                categoryId: resolvedCategoryId,
                name: sourceService.name,
                description: sourceService.description,
                durationMin: sourceService.durationMin,
                bufferBeforeMin: sourceService.bufferBeforeMin,
                bufferAfterMin: sourceService.bufferAfterMin,
                price: sourceService.price,
                depositOverride: sourceService.depositOverride,
                imageUrl: sourceService.imageUrl,
                requiresIntake: sourceService.requiresIntake,
                intakePrompt: sourceService.intakePrompt,
                requiresArtUpload: sourceService.requiresArtUpload,
                isActive: true,
                ...(validTargetStaffIds.length > 0
                  ? {
                      staffAssignments: {
                        create: validTargetStaffIds.map((staffId) => ({ staffId })),
                      },
                    }
                  : {}),
              },
            });

            const archiveRes = await tx.service.updateMany({
              where: { id: serviceId, venueId: sourceVenueId },
              data: { isActive: false },
            });
            if (archiveRes.count !== 1) {
              throw new TransferError(
                409,
                'Source service changed concurrently during safe move.',
                'CONCURRENT_MODIFICATION'
              );
            }

            await tx.venue.update({
              where: { id: sourceVenueId },
              data: {
                themeConfig: removeFromServiceOrder(
                  sourceService.venue.themeConfig,
                  serviceId
                ) as Prisma.InputJsonValue,
              },
            });
            await tx.venue.update({
              where: { id: targetVenueId },
              data: {
                themeConfig: appendToServiceOrder(
                  targetVenue.themeConfig,
                  cloned.id
                ) as Prisma.InputJsonValue,
              },
            });

            strategy = 'CLONED_AND_ARCHIVED';
            resultingServiceId = cloned.id;
          }
        } else {
          // Pure atomic COPY into target venue (source venue remains completely untouched)
          const copied = await tx.service.create({
            data: {
              venueId: targetVenueId,
              categoryId: resolvedCategoryId,
              name: sourceService.name,
              description: sourceService.description,
              durationMin: sourceService.durationMin,
              bufferBeforeMin: sourceService.bufferBeforeMin,
              bufferAfterMin: sourceService.bufferAfterMin,
              price: sourceService.price,
              depositOverride: sourceService.depositOverride,
              imageUrl: sourceService.imageUrl,
              requiresIntake: sourceService.requiresIntake,
              intakePrompt: sourceService.intakePrompt,
              requiresArtUpload: sourceService.requiresArtUpload,
              isActive: true,
              ...(validTargetStaffIds.length > 0
                ? {
                    staffAssignments: {
                      create: validTargetStaffIds.map((staffId) => ({ staffId })),
                    },
                  }
                : {}),
            },
          });

          await tx.venue.update({
            where: { id: targetVenueId },
            data: {
              themeConfig: appendToServiceOrder(
                targetVenue.themeConfig,
                copied.id
              ) as Prisma.InputJsonValue,
            },
          });

          strategy = 'COPIED';
          resultingServiceId = copied.id;
        }

        const finalService = await tx.service.findUnique({
          where: { id: resultingServiceId },
          include: {
            category: true,
            staffAssignments: {
              include: {
                staff: { select: { id: true, name: true, roleTitle: true, avatarUrl: true, isActive: true } },
              },
            },
          },
        });

        // 6. Dual audit trail inside the same transaction for full atomicity
        await tx.auditLog.createMany({
          data: [
            {
              venueId: sourceVenueId,
              userId: req.user!.userId,
              action: mode === 'MOVE' ? 'SERVICE_MOVED_OUT' : 'SERVICE_COPIED_OUT',
              entityType: 'Service',
              entityId: serviceId,
              metadata: {
                serviceName: sourceService.name,
                strategy,
                targetVenueId,
                targetVenueName: targetVenue.name,
                resultingServiceId,
              },
              ipAddress: req.ip || null,
            },
            {
              venueId: targetVenueId,
              userId: req.user!.userId,
              action: mode === 'MOVE' ? 'SERVICE_MOVED_IN' : 'SERVICE_COPIED_IN',
              entityType: 'Service',
              entityId: resultingServiceId,
              metadata: {
                serviceName: sourceService.name,
                strategy,
                sourceVenueId,
                sourceVenueName: sourceService.venue.name,
                sourceServiceId: serviceId,
              },
              ipAddress: req.ip || null,
            },
          ],
        });

        return {
          strategy,
          sourceVenueSlug: sourceService.venue.slug,
          targetVenueSlug: targetVenue.slug,
          targetVenueName: targetVenue.name,
          sourceVenueName: sourceService.venue.name,
          service: finalService
            ? {
                ...finalService,
                depositBreakdown: calculateServiceDeposit(
                  finalService.price,
                  { depositType: targetVenue.depositType, depositValue: targetVenue.depositValue },
                  finalService.depositOverride
                ),
              }
            : null,
        };
      });

      await Promise.all([
        systemCache.invalidate(`venue:slug:${result.sourceVenueSlug}`),
        systemCache.invalidate(`venue:slug:${result.targetVenueSlug}`),
      ]);

      res.status(result.strategy === 'MOVED' ? 200 : 201).json({
        ok: true,
        strategy: result.strategy,
        service: result.service,
        sourceVenueId,
        targetVenueId,
        targetVenueName: result.targetVenueName,
      });
    } catch (err) {
      if (err instanceof TransferError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      console.error('Transfer service error:', err);
      res.status(500).json({ error: 'Failed to transfer service atomically.' });
    }
  }
);
