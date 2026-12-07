import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole, requireVenueAccess } from '../middleware/auth';
import { systemCache } from '../lib/cache';
import { recordAuditLog } from '../lib/audit';
import {
  INDUSTRY_PACKS,
  IndustryPackKey,
  DEFAULT_WORKING_HOURS,
  DEFAULT_BREAK_TIMES,
} from '../../shared/industryPacks';
import { applyVenueServiceOrder } from '../../shared/venueThemes';
import { sanitizeVenueForPublic } from '../../shared/paymentConfig';

export const venueRouter = Router();

const createVenueSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  industryPack: z.enum([
    'TATTOO_PIERCING',
    'BARBERSHOP',
    'HAIR_BEAUTY_SALON',
    'SPA_WELLNESS',
    'NAIL_AESTHETICS',
  ]),
  currency: z.enum(['USD', 'EUR', 'GBP', 'AUD', 'CAD']).optional().default('USD'),
  whatsappPhone: z.string().optional(),
  contactEmail: z.string().email().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional().default('United States'),
  timezone: z.string().optional().default('America/New_York'),
  depositType: z.enum(['PERCENTAGE', 'FIXED']).optional(),
  depositValue: z.number().min(0).optional(),
  cancellationWindowHrs: z.number().int().min(1).optional(),
  seedPackDefaults: z.boolean().optional().default(true),
});

const updateVenueSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  tagline: z.string().optional(),
  description: z.string().optional(),
  industryPack: z
    .enum([
      'TATTOO_PIERCING',
      'BARBERSHOP',
      'HAIR_BEAUTY_SALON',
      'SPA_WELLNESS',
      'NAIL_AESTHETICS',
    ])
    .optional(),
  currency: z.enum(['USD', 'EUR', 'GBP', 'AUD', 'CAD']).optional(),
  depositType: z.enum(['PERCENTAGE', 'FIXED']).optional(),
  depositValue: z.number().min(0).optional(),
  cancellationWindowHrs: z.number().int().min(0).optional(),
  cancellationPolicy: z.string().optional(),
  whatsappPhone: z.string().optional(),
  contactEmail: z.string().email().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  country: z.string().optional(),
  timezone: z.string().optional(),
  logoUrl: z.string().optional().nullable(),
  coverImageUrl: z.string().optional().nullable(),
  themeConfig: z.record(z.unknown()).optional(),
  paymentInstructions: z.record(z.unknown()).optional(),
  isPublished: z.boolean().optional(),
});

// Public endpoint: List all published venues & industry packs
venueRouter.get('/', async (req: Request, res: Response) => {
  try {
    const industryPack = req.query.industryPack as IndustryPackKey | undefined;
    const venues = await prisma.venue.findMany({
      where: {
        isPublished: true,
        ...(industryPack ? { industryPack } : {}),
      },
      include: {
        _count: {
          select: {
            services: true,
            staffMembers: true,
            bookings: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ venues: venues.map((v) => sanitizeVenueForPublic(v)) });
  } catch (err) {
    console.error('List venues error:', err);
    res.status(500).json({ error: 'Failed to fetch venues.' });
  }
});

// Public endpoint: Get Industry Starter Pack catalog
venueRouter.get('/industry-packs', (_req: Request, res: Response) => {
  res.json({ packs: Object.values(INDUSTRY_PACKS) });
});

// Authenticated Merchant/Admin endpoint: List venues owned by current user
venueRouter.get('/my-venues', requireAuth, async (req: Request, res: Response) => {
  try {
    const whereClause =
      req.user!.role === 'SUPER_ADMIN' ? {} : { ownerId: req.user!.userId };
    const venues = await prisma.venue.findMany({
      where: whereClause,
      include: {
        categories: { orderBy: { sortOrder: 'asc' } },
        services: { where: { isActive: true } },
        staffMembers: { where: { isActive: true } },
        _count: {
          select: { bookings: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const orderedVenues = venues.map((v) => ({
      ...v,
      services: applyVenueServiceOrder(v.services, (v.themeConfig as any)?.serviceOrder),
    }));
    res.json({ venues: orderedVenues });
  } catch (err) {
    console.error('Get my venues error:', err);
    res.status(500).json({ error: 'Failed to load merchant venues.' });
  }
});

// Public endpoint: Get full storefront configuration by venue slug (cached via SystemCache)
venueRouter.get('/slug/:slug', async (req: Request, res: Response) => {
  try {
    const slug = req.params.slug.toLowerCase().trim();
    const cacheKey = `venue:slug:${slug}`;
    const cached = await systemCache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      res.json({ venue: cached, cached: true });
      return;
    }

    const venue = await prisma.venue.findUnique({
      where: { slug },
      include: {
        categories: {
          orderBy: { sortOrder: 'asc' },
        },
        services: {
          where: { isActive: true },
          include: {
            category: true,
            staffAssignments: {
              include: {
                staff: true,
              },
            },
          },
          orderBy: { price: 'asc' },
        },
        staffMembers: {
          where: { isActive: true },
          include: {
            assignedServices: {
              include: {
                service: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!venue) {
      res.status(404).json({ error: 'Venue storefront not found.' });
      return;
    }

    const orderedAndSafeVenue = sanitizeVenueForPublic({
      ...venue,
      services: applyVenueServiceOrder(venue.services, (venue.themeConfig as any)?.serviceOrder),
    });

    await systemCache.set(cacheKey, orderedAndSafeVenue, 120);
    res.json({ venue: orderedAndSafeVenue, cached: false });
  } catch (err) {
    console.error('Get venue by slug error:', err);
    res.status(500).json({ error: 'Failed to load venue storefront.' });
  }
});

// Create a new multi-tenant Venue and optionally seed its Industry Starter Pack
venueRouter.post(
  '/',
  requireAuth,
  requireRole('MERCHANT', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const parsed = createVenueSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const data = parsed.data;
      const slug = data.slug.toLowerCase().trim();

      const existing = await prisma.venue.findUnique({ where: { slug } });
      if (existing) {
        res.status(409).json({ error: 'A venue with this URL slug already exists.' });
        return;
      }

      const pack = INDUSTRY_PACKS[data.industryPack];

      const defaultPaymentInstructions = {
        revolutTag: `@${slug.replace(/-/g, '')}`,
        skrillEmail: `payments@${slug}.com`,
        wiseAccount: `IBAN GB29BWC0001928374 (${data.name})`,
        bankWireInstructions: `Include your Booking Reference (BK-2026-XXXXX) in the payment memo for instant manual verification.`,
      };

      const createdVenue = await prisma.venue.create({
        data: {
          ownerId: req.user!.userId,
          name: data.name.trim(),
          slug,
          tagline: pack.tagline,
          description: pack.description,
          industryPack: data.industryPack,
          currency: data.currency,
          depositType: data.depositType ?? pack.depositType,
          depositValue: data.depositValue ?? pack.depositValue,
          cancellationWindowHrs: data.cancellationWindowHrs ?? pack.cancellationWindowHrs,
          cancellationPolicy: pack.cancellationPolicy,
          whatsappPhone:
            data.whatsappPhone || process.env.WHATSAPP_DEFAULT_PHONE || '+254700000000',
          contactEmail: data.contactEmail || req.user!.email,
          address: data.address || '450 Mercer Street, Suite 4B',
          city: data.city || 'New York',
          country: data.country,
          timezone: data.timezone,
          themeConfig: pack.themeConfig as Prisma.InputJsonValue,
          paymentInstructions: defaultPaymentInstructions as Prisma.InputJsonValue,
          isPublished: true,
        },
      });

      if (data.seedPackDefaults) {
        const createdCategories = await prisma.serviceCategory.createManyAndReturn({
          data: pack.categories.map((cat) => ({
            venueId: createdVenue.id,
            name: cat.name,
            description: cat.description,
            sortOrder: cat.sortOrder,
          })),
        });
        const categoryMap = new Map<string, string>(
          createdCategories.map((c) => [c.name, c.id])
        );

        const createdStaffList = await prisma.staff.createManyAndReturn({
          data: pack.staff.map((st) => ({
            venueId: createdVenue.id,
            name: st.name,
            roleTitle: st.roleTitle,
            bio: st.bio,
            avatarUrl: st.avatarUrl,
            workingHours: DEFAULT_WORKING_HOURS as Prisma.InputJsonValue,
            breakTimes: DEFAULT_BREAK_TIMES as Prisma.InputJsonValue,
            isActive: true,
          })),
        });

        const createdServices = await prisma.service.createManyAndReturn({
          data: pack.services.map((srv) => ({
            venueId: createdVenue.id,
            categoryId: categoryMap.get(srv.categoryName) || null,
            name: srv.name,
            description: srv.description,
            durationMin: srv.durationMin,
            bufferBeforeMin: srv.bufferBeforeMin,
            bufferAfterMin: srv.bufferAfterMin,
            price: srv.price,
            requiresIntake: srv.requiresIntake,
            intakePrompt: srv.intakePrompt || null,
            requiresArtUpload: srv.requiresArtUpload,
            imageUrl: srv.imageUrl,
            isActive: true,
          })),
        });

        const staffServicePairs: { staffId: string; serviceId: string }[] = [];
        for (const srv of createdServices) {
          for (const staffMember of createdStaffList) {
            staffServicePairs.push({
              staffId: staffMember.id,
              serviceId: srv.id,
            });
          }
        }

        if (staffServicePairs.length > 0) {
          await prisma.staffService.createMany({
            data: staffServicePairs,
          });
        }
      }

      const venue = await prisma.venue.findUnique({
        where: { id: createdVenue.id },
        include: {
          categories: { orderBy: { sortOrder: 'asc' } },
          services: true,
          staffMembers: true,
        },
      });

      await recordAuditLog({
        venueId: venue!.id,
        userId: req.user!.userId,
        action: 'VENUE_CREATED',
        entityType: 'Venue',
        entityId: venue!.id,
        metadata: { slug: venue!.slug, industryPack: venue!.industryPack },
        ipAddress: req.ip,
      });

      res.status(201).json({ venue });
    } catch (err) {
      console.error('Create venue error:', err);
      res.status(500).json({ error: 'Failed to create venue.' });
    }
  }
);

// Update Venue Configuration / Theme / Deposit Rules (Protected by multi-tenant requireVenueAccess)
venueRouter.patch(
  '/:venueId',
  requireAuth,
  requireVenueAccess,
  async (req: Request, res: Response) => {
    try {
      const parsed = updateVenueSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }

      const { themeConfig, paymentInstructions, ...rest } = parsed.data;
      const existingVenue =
        themeConfig || paymentInstructions
          ? await prisma.venue.findUnique({
              where: { id: req.params.venueId },
              select: { themeConfig: true, paymentInstructions: true },
            })
          : null;

      const mergedThemeConfig = themeConfig
        ? {
            ...((existingVenue?.themeConfig as Record<string, unknown>) || {}),
            ...themeConfig,
          }
        : undefined;

      const mergedPaymentInstructions = paymentInstructions
        ? {
            ...((existingVenue?.paymentInstructions as Record<string, unknown>) || {}),
            ...paymentInstructions,
          }
        : undefined;

      const updated = await prisma.venue.update({
        where: { id: req.params.venueId },
        data: {
          ...rest,
          ...(mergedThemeConfig
            ? { themeConfig: mergedThemeConfig as Prisma.InputJsonValue }
            : {}),
          ...(mergedPaymentInstructions
            ? { paymentInstructions: mergedPaymentInstructions as Prisma.InputJsonValue }
            : {}),
        },
        include: {
          categories: { orderBy: { sortOrder: 'asc' } },
          services: { where: { isActive: true } },
          staffMembers: { where: { isActive: true } },
        },
      });

      const orderedUpdated = {
        ...updated,
        services: applyVenueServiceOrder(
          updated.services,
          (updated.themeConfig as any)?.serviceOrder
        ),
      };

      await systemCache.invalidate(`venue:slug:${updated.slug}`);

      await recordAuditLog({
        venueId: updated.id,
        userId: req.user!.userId,
        action: 'VENUE_UPDATED',
        entityType: 'Venue',
        entityId: updated.id,
        metadata: { updatedFields: Object.keys(parsed.data) },
        ipAddress: req.ip,
      });

      res.json({ venue: orderedUpdated });
    } catch (err) {
      console.error('Update venue error:', err);
      res.status(500).json({ error: 'Failed to update venue.' });
    }
  }
);
