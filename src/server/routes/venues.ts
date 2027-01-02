import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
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
import { applyVenueServiceOrder, normalizeCurrencyCode } from '../../shared/venueThemes';
import { sanitizeVenueForPublic } from '../../shared/paymentConfig';
import { getPublicPlatformDefaults } from '../services/platformDefaultsService';

export const venueRouter = Router();

const customServiceInputSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().optional(),
  price: z.number().min(0),
  durationMin: z.number().int().min(5).max(720).optional().default(60),
  imageUrl: z.string().optional(),
  categoryName: z.string().optional(),
  requiresIntake: z.boolean().optional().default(false),
  intakePrompt: z.string().optional(),
  requiresArtUpload: z.boolean().optional().default(false),
});

const createVenueSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  industryPack: z
    .enum([
      'TATTOO_PIERCING',
      'BARBERSHOP',
      'HAIR_BEAUTY_SALON',
      'SPA_WELLNESS',
      'NAIL_AESTHETICS',
    ])
    .optional()
    .default('HAIR_BEAUTY_SALON'),
  customNiche: z.string().optional(),
  tagline: z.string().optional(),
  description: z.string().optional(),
  currency: z.enum(['USD', 'EUR', 'GBP', 'AUD', 'CAD']).optional().default('USD'),
  operatingCurrency: z.string().optional(),
  themeId: z.string().optional(),
  logoUrl: z.string().optional().nullable(),
  coverImageUrl: z.string().optional().nullable(),
  marqueeText: z.string().optional(),
  googleMapsUrl: z.string().optional(),
  whatsappPhone: z.string().optional(),
  contactEmail: z.string().email().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional().default('Kenya'),
  timezone: z.string().optional().default('Africa/Nairobi'),
  depositType: z.enum(['PERCENTAGE', 'FIXED']).optional(),
  depositValue: z.number().min(0).optional(),
  cancellationWindowHrs: z.number().int().min(0).optional(),
  seedPackDefaults: z.boolean().optional().default(true),
  customCategories: z.array(z.string()).optional(),
  customServices: z.array(customServiceInputSchema).optional(),
  providerLabel: z.string().optional(),
  provisionVenueAdmin: z.boolean().optional().default(true),
});

const updateVenueSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
    .optional(),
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

function generateMerchantPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
  let out = 'Bwc';
  for (let i = 0; i < 9; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

// Public endpoint: List all published venues & industry packs (sanitized)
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

// Authenticated Merchant/Staff/SuperAdmin endpoint: Strictly scoped venue list
venueRouter.get('/my-venues', requireAuth, async (req: Request, res: Response) => {
  try {
    let whereClause: Prisma.VenueWhereInput = { ownerId: req.user!.userId };
    if (req.user!.role === 'SUPER_ADMIN') {
      whereClause = {};
    } else if (req.user!.role === 'STAFF') {
      whereClause = {
        staffMembers: {
          some: { userId: req.user!.userId, isActive: true },
        },
      };
    }

    const venues = await prisma.venue.findMany({
      where: whereClause,
      include: {
        categories: { orderBy: { sortOrder: 'asc' } },
        services: { where: { isActive: true } },
        staffMembers: { where: { isActive: true } },
        _count: {
          select: { bookings: true, services: true, categories: true, staffMembers: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const orderedVenues = venues.map((v) => {
      const themeCfg = { ...((v.themeConfig as Record<string, unknown>) || {}) };
      // Only SUPER_ADMIN receives the auto-provisioned initial admin vault credentials
      if (req.user!.role !== 'SUPER_ADMIN') {
        delete themeCfg.initialAdminCredentials;
      }
      return {
        ...v,
        themeConfig: themeCfg,
        services: applyVenueServiceOrder(v.services, (v.themeConfig as any)?.serviceOrder),
      };
    });
    res.json({ venues: orderedVenues });
  } catch (err) {
    console.error('Get my venues error:', err);
    res.status(500).json({ error: 'Failed to load merchant venues.' });
  }
});

// Public endpoint: Get full storefront configuration by venue slug (cached + platform public defaults)
venueRouter.get('/slug/:slug', async (req: Request, res: Response) => {
  try {
    const slug = req.params.slug.toLowerCase().trim();
    const cacheKey = `venue:slug:${slug}`;
    const [cached, platformDefaults] = await Promise.all([
      systemCache.get<Record<string, unknown>>(cacheKey),
      getPublicPlatformDefaults(),
    ]);

    if (cached) {
      res.json({ venue: cached, platformDefaults, cached: true });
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
    res.json({ venue: orderedAndSafeVenue, platformDefaults, cached: false });
  } catch (err) {
    console.error('Get venue by slug error:', err);
    res.status(500).json({ error: 'Failed to load venue storefront.' });
  }
});

// GET /api/v1/venues/:venueId/analytics — Real-time venue KPIs, velocity & 7-day trend
venueRouter.get(
  '/:venueId/analytics',
  requireAuth,
  requireVenueAccess,
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const bookings = await prisma.booking.findMany({
        where: { venueId },
        include: {
          service: { select: { id: true, name: true, price: true } },
          staff: { select: { id: true, name: true } },
        },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      });

      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      const sevenDaysAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      const thirtyDaysAgo = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);

      const activeBookings = bookings.filter((b) => b.status !== 'CANCELLED');
      const totalBookingValue = activeBookings.reduce((s, b) => s + (b.totalAmount || 0), 0);
      const depositsCollected = activeBookings.reduce((s, b) => s + (b.depositPaid || 0), 0);
      const balanceDueOnArrival = activeBookings
        .filter((b) => b.status === 'CONFIRMED' || b.status === 'RESCHEDULED')
        .reduce((s, b) => s + (b.remainingBalance || 0), 0);

      const uniqueEmails = new Set(bookings.map((b) => b.customerEmail.toLowerCase()));

      const todayRevenue = activeBookings
        .filter((b) => b.date === todayStr)
        .reduce((s, b) => s + (b.depositPaid || b.totalAmount || 0), 0);
      const weekRevenue = activeBookings
        .filter((b) => new Date(b.createdAt) >= sevenDaysAgo)
        .reduce((s, b) => s + (b.depositPaid || b.totalAmount || 0), 0);
      const monthRevenue = activeBookings
        .filter((b) => new Date(b.createdAt) >= thirtyDaysAgo)
        .reduce((s, b) => s + (b.depositPaid || b.totalAmount || 0), 0);

      // 7-day trend buckets
      const dailyTrends: { date: string; bookingsCount: number; revenue: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const key = d.toISOString().slice(0, 10);
        const dayItems = activeBookings.filter(
          (b) => b.date === key || new Date(b.createdAt).toISOString().slice(0, 10) === key
        );
        dailyTrends.push({
          date: key,
          bookingsCount: dayItems.length,
          revenue: dayItems.reduce((s, b) => s + (b.depositPaid || b.totalAmount || 0), 0),
        });
      }

      const statusDistribution = {
        CONFIRMED: bookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'RESCHEDULED').length,
        PAYMENT_REVIEW: bookings.filter((b) => b.status === 'PAYMENT_REVIEW').length,
        PENDING_PAYMENT: bookings.filter((b) => b.status === 'PENDING_PAYMENT').length,
        COMPLETED: bookings.filter((b) => b.status === 'COMPLETED').length,
        CANCELLED: bookings.filter((b) => b.status === 'CANCELLED').length,
        NO_SHOW: bookings.filter((b) => b.status === 'NO_SHOW').length,
      };

      const upcomingToday = bookings
        .filter((b) => b.date >= todayStr && b.status !== 'CANCELLED')
        .slice(0, 8);

      res.json({
        metrics: {
          totalBookingValue,
          depositsCollected,
          balanceDueOnArrival,
          totalBookings: bookings.length,
          uniqueCustomers: uniqueEmails.size,
          averageBookingValue: activeBookings.length > 0 ? totalBookingValue / activeBookings.length : 0,
        },
        velocity: {
          today: todayRevenue,
          week: weekRevenue,
          month: monthRevenue,
        },
        statusDistribution,
        dailyTrends,
        upcomingToday,
      });
    } catch (err) {
      console.error('Venue analytics error:', err);
      res.status(500).json({ error: 'Failed to compute venue analytics.' });
    }
  }
);

// Create a new multi-tenant Venue with visual media, flexible custom niche, & auto-provisioned Venue Admin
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

      // Auto-provision dedicated Venue Admin (MERCHANT) when SuperAdmin composes a venue
      let ownerId = req.user!.userId;
      let provisionedCredentials:
        | { email: string; defaultPassword: string; role: 'MERCHANT'; provisionedAt: string }
        | undefined;

      if (req.user!.role === 'SUPER_ADMIN' && data.provisionVenueAdmin !== false) {
        const baseEmail = `admin@${slug}.haveyourbusiness.online`;
        const emailExists = await prisma.user.findUnique({ where: { email: baseEmail } });
        const merchantEmail = emailExists
          ? `admin-${Date.now().toString().slice(-4)}@${slug}.haveyourbusiness.online`
          : baseEmail;
        const defaultPassword = generateMerchantPassword();
        const passwordHash = await bcrypt.hash(defaultPassword, 10);

        const merchantUser = await prisma.user.create({
          data: {
            email: merchantEmail,
            passwordHash,
            fullName: `${data.name.trim()} Admin`,
            phone: data.whatsappPhone || null,
            role: 'MERCHANT',
          },
        });
        ownerId = merchantUser.id;
        provisionedCredentials = {
          email: merchantEmail,
          defaultPassword,
          role: 'MERCHANT',
          provisionedAt: new Date().toISOString(),
        };
      }

      const defaultPaymentInstructions = {
        revolutTag: `@${slug.replace(/-/g, '')}`,
        skrillEmail: `payments@${slug}.com`,
        wiseAccount: `IBAN GB29BWC0001928374 (${data.name})`,
        bankWireInstructions: `Include your Booking Reference (BK-2026-XXXXX) in the payment memo for instant manual verification.`,
      };

      const normalizedOperatingCurrency = normalizeCurrencyCode(data.operatingCurrency);
      const initialThemeConfig: Record<string, unknown> = {
        ...pack.themeConfig,
        ...(data.themeId ? { themeId: data.themeId } : {}),
        ...(normalizedOperatingCurrency.length >= 2
          ? { operatingCurrency: normalizedOperatingCurrency }
          : {}),
        businessTypeLabel: data.customNiche?.trim() || pack.label,
        ...(data.providerLabel?.trim() ? { providerLabel: data.providerLabel.trim() } : {}),
        ...(data.marqueeText?.trim()
          ? { marqueeEnabled: true, marqueeText: data.marqueeText.trim() }
          : {}),
        ...(data.googleMapsUrl?.trim() ? { googleMapsUrl: data.googleMapsUrl.trim() } : {}),
        allowedPaymentGateways: [
          'PAYSTACK',
          'MPESA',
          'STRIPE',
          'PAYPAL',
          'PROOF_OF_PAYMENT',
          'PAY_AT_VENUE',
        ],
        ...(provisionedCredentials ? { initialAdminCredentials: provisionedCredentials } : {}),
      };

      const createdVenue = await prisma.venue.create({
        data: {
          ownerId,
          name: data.name.trim(),
          slug,
          tagline: data.tagline?.trim() || pack.tagline,
          description: data.description?.trim() || pack.description,
          industryPack: data.industryPack,
          currency: data.currency,
          depositType: data.depositType ?? pack.depositType,
          depositValue: data.depositValue ?? pack.depositValue,
          cancellationWindowHrs: data.cancellationWindowHrs ?? pack.cancellationWindowHrs,
          cancellationPolicy: pack.cancellationPolicy,
          whatsappPhone:
            data.whatsappPhone || process.env.WHATSAPP_DEFAULT_PHONE || '+254700000000',
          contactEmail: data.contactEmail || provisionedCredentials?.email || req.user!.email,
          address: data.address || '',
          city: data.city || '',
          country: data.country,
          timezone: data.timezone,
          logoUrl: data.logoUrl || null,
          coverImageUrl: data.coverImageUrl || null,
          themeConfig: initialThemeConfig as Prisma.InputJsonValue,
          paymentInstructions: defaultPaymentInstructions as Prisma.InputJsonValue,
          isPublished: true,
        },
      });

      const hasCustomServices = Array.isArray(data.customServices) && data.customServices.length > 0;

      if (hasCustomServices) {
        const categoryNames = Array.from(
          new Set([
            ...(data.customCategories || []).map((c) => c.trim()).filter(Boolean),
            ...data.customServices!.map((s) => (s.categoryName || 'Signature Services').trim()),
          ])
        );

        const createdCategories = await prisma.serviceCategory.createManyAndReturn({
          data: categoryNames.map((catName, idx) => ({
            venueId: createdVenue.id,
            name: catName,
            description: `${catName} at ${createdVenue.name}`,
            sortOrder: idx + 1,
          })),
        });
        const categoryMap = new Map<string, string>(createdCategories.map((c) => [c.name, c.id]));

        // Seed 2 starter specialists so booking availability works immediately
        const createdStaffList = await prisma.staff.createManyAndReturn({
          data: pack.staff.map((st) => ({
            venueId: createdVenue.id,
            name: st.name,
            roleTitle: data.providerLabel?.trim() || st.roleTitle,
            bio: st.bio,
            avatarUrl: st.avatarUrl,
            workingHours: DEFAULT_WORKING_HOURS as Prisma.InputJsonValue,
            breakTimes: DEFAULT_BREAK_TIMES as Prisma.InputJsonValue,
            isActive: true,
          })),
        });

        const createdServices = await prisma.service.createManyAndReturn({
          data: data.customServices!.map((srv) => ({
            venueId: createdVenue.id,
            categoryId:
              categoryMap.get((srv.categoryName || 'Signature Services').trim()) ||
              createdCategories[0]?.id ||
              null,
            name: srv.name.trim(),
            description: srv.description?.trim() || `Book ${srv.name.trim()} at ${createdVenue.name}.`,
            durationMin: srv.durationMin || 60,
            bufferBeforeMin: 0,
            bufferAfterMin: 10,
            price: srv.price,
            requiresIntake: Boolean(srv.requiresIntake),
            intakePrompt: srv.intakePrompt || null,
            requiresArtUpload: Boolean(srv.requiresArtUpload),
            imageUrl: srv.imageUrl?.trim() || null,
            isActive: true,
          })),
        });

        const staffServicePairs: { staffId: string; serviceId: string }[] = [];
        for (const srv of createdServices) {
          for (const staffMember of createdStaffList) {
            staffServicePairs.push({ staffId: staffMember.id, serviceId: srv.id });
          }
        }
        if (staffServicePairs.length > 0) {
          await prisma.staffService.createMany({ data: staffServicePairs });
        }
      } else if (data.seedPackDefaults) {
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
        metadata: {
          slug: venue!.slug,
          industryPack: venue!.industryPack,
          customNiche: data.customNiche || null,
        },
        ipAddress: req.ip,
      });

      res.status(201).json({
        venue,
        venueAdminCredentials: provisionedCredentials || null,
      });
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

      const { themeConfig, paymentInstructions, slug: requestedSlug, ...rest } = parsed.data;
      const existingVenue = await prisma.venue.findUnique({
        where: { id: req.params.venueId },
        select: { slug: true, themeConfig: true, paymentInstructions: true },
      });

      if (!existingVenue) {
        res.status(404).json({ error: 'Venue not found.' });
        return;
      }

      let nextSlug: string | undefined;
      if (requestedSlug && requestedSlug !== existingVenue.slug) {
        if (req.user!.role !== 'SUPER_ADMIN') {
          res.status(403).json({ error: 'Only SuperAdmin can change a venue URL slug.' });
          return;
        }
        const conflict = await prisma.venue.findUnique({ where: { slug: requestedSlug } });
        if (conflict && conflict.id !== req.params.venueId) {
          res.status(409).json({ error: 'Another venue already uses that URL slug.' });
          return;
        }
        nextSlug = requestedSlug;
      }

      // Protect SuperAdmin-only themeConfig keys from being overwritten by Venue Admins
      let safeThemePatch = themeConfig ? { ...themeConfig } : undefined;
      if (safeThemePatch && typeof safeThemePatch.operatingCurrency === 'string') {
        const norm = normalizeCurrencyCode(safeThemePatch.operatingCurrency);
        if (norm.length >= 2) {
          safeThemePatch.operatingCurrency = norm;
        } else {
          delete safeThemePatch.operatingCurrency;
        }
      }
      if (safeThemePatch && req.user!.role !== 'SUPER_ADMIN') {
        delete safeThemePatch.allowedPaymentGateways;
        delete safeThemePatch.initialAdminCredentials;
        delete safeThemePatch.isPitched;
        delete safeThemePatch.pitchedAt;
        delete safeThemePatch.isHidden;
      }

      const mergedThemeConfig = safeThemePatch
        ? {
            ...((existingVenue.themeConfig as Record<string, unknown>) || {}),
            ...safeThemePatch,
          }
        : undefined;

      const mergedPaymentInstructions = paymentInstructions
        ? {
            ...((existingVenue.paymentInstructions as Record<string, unknown>) || {}),
            ...paymentInstructions,
          }
        : undefined;

      const updated = await prisma.venue.update({
        where: { id: req.params.venueId },
        data: {
          ...rest,
          ...(nextSlug ? { slug: nextSlug } : {}),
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
          _count: {
            select: { bookings: true, services: true, categories: true, staffMembers: true },
          },
        },
      });

      const orderedUpdated = {
        ...updated,
        services: applyVenueServiceOrder(
          updated.services,
          (updated.themeConfig as any)?.serviceOrder
        ),
      };

      await systemCache.invalidate(`venue:slug:${existingVenue.slug}`);
      if (nextSlug) {
        await systemCache.invalidate(`venue:slug:${nextSlug}`);
      }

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

// DELETE /api/v1/venues/:venueId — SuperAdmin only
venueRouter.delete(
  '/:venueId',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const { venueId } = req.params;
      const existing = await prisma.venue.findUnique({
        where: { id: venueId },
        select: { id: true, name: true, slug: true },
      });

      if (!existing) {
        res.status(404).json({ error: 'Venue not found.' });
        return;
      }

      await prisma.venue.delete({ where: { id: venueId } });
      await systemCache.invalidate(`venue:slug:${existing.slug}`);

      await recordAuditLog({
        userId: req.user!.userId,
        action: 'VENUE_DELETED',
        entityType: 'Venue',
        entityId: existing.id,
        metadata: { name: existing.name, slug: existing.slug },
        ipAddress: req.ip,
      });

      res.json({ ok: true, deletedId: existing.id });
    } catch (err) {
      console.error('Delete venue error:', err);
      res.status(500).json({ error: 'Failed to delete venue.' });
    }
  }
);
