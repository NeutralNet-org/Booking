import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from './lib/prisma';
import {
  INDUSTRY_PACKS,
  IndustryPackKey,
  DEFAULT_WORKING_HOURS,
  DEFAULT_BREAK_TIMES,
} from '../shared/industryPacks';

async function main() {
  console.log('🌱 Seeding Have Your Business Online™ Enterprise BWC Demo Storefronts...');

  const founderEmail = 'founder@haveyourbusinessonline.com';
  const passwordHash = await bcrypt.hash('EnterpriseBWC2026!', 10);

  const founder = await prisma.user.upsert({
    where: { email: founderEmail },
    update: { fullName: 'Enterprise BWC Founder' },
    create: {
      email: founderEmail,
      passwordHash,
      fullName: 'Enterprise BWC Founder',
      phone: '+12125550199',
      role: 'SUPER_ADMIN',
    },
  });

  const demoVenues: {
    name: string;
    slug: string;
    packKey: IndustryPackKey;
    currency: 'USD' | 'EUR' | 'GBP';
    city: string;
    country: string;
  }[] = [
    {
      name: 'Obsidian Ink & Piercing NYC',
      slug: 'obsidian-ink-nyc',
      packKey: 'TATTOO_PIERCING',
      currency: 'USD',
      city: 'New York',
      country: 'United States',
    },
    {
      name: 'Sovereign Blade Grooming Lounge',
      slug: 'sovereign-blade-london',
      packKey: 'BARBERSHOP',
      currency: 'GBP',
      city: 'London',
      country: 'United Kingdom',
    },
    {
      name: 'Maison Lumière Hair Atelier',
      slug: 'maison-lumiere-paris',
      packKey: 'HAIR_BEAUTY_SALON',
      currency: 'EUR',
      city: 'Paris',
      country: 'France',
    },
  ];

  for (const item of demoVenues) {
    const existing = await prisma.venue.findUnique({ where: { slug: item.slug } });
    if (existing) {
      console.log(`✓ Storefront /v/${item.slug} already exists`);
      continue;
    }

    const pack = INDUSTRY_PACKS[item.packKey];
    const createdVenue = await prisma.venue.create({
      data: {
        ownerId: founder.id,
        name: item.name,
        slug: item.slug,
        tagline: pack.tagline,
        description: pack.description,
        industryPack: item.packKey,
        currency: item.currency,
        depositType: pack.depositType,
        depositValue: pack.depositValue,
        cancellationWindowHrs: pack.cancellationWindowHrs,
        cancellationPolicy: pack.cancellationPolicy,
        whatsappPhone: process.env.WHATSAPP_DEFAULT_PHONE || '+254700000000',
        contactEmail: founder.email,
        city: item.city,
        country: item.country,
        themeConfig: pack.themeConfig as Prisma.InputJsonValue,
        paymentInstructions: {
          revolutTag: `@${item.slug.replace(/-/g, '')}`,
          skrillEmail: `payments@${item.slug}.com`,
          wiseAccount: `IBAN GB29BWC0001928374 (${item.name})`,
        } as Prisma.InputJsonValue,
        isPublished: true,
      },
    });

    const cats = await prisma.serviceCategory.createManyAndReturn({
      data: pack.categories.map((c) => ({
        venueId: createdVenue.id,
        name: c.name,
        description: c.description,
        sortOrder: c.sortOrder,
      })),
    });
    const catMap = new Map(cats.map((c) => [c.name, c.id]));

    const staff = await prisma.staff.createManyAndReturn({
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

    const services = await prisma.service.createManyAndReturn({
      data: pack.services.map((srv) => ({
        venueId: createdVenue.id,
        categoryId: catMap.get(srv.categoryName) || null,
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

    const pairs: { staffId: string; serviceId: string }[] = [];
    for (const s of services) {
      for (const st of staff) {
        pairs.push({ staffId: st.id, serviceId: s.id });
      }
    }
    await prisma.staffService.createMany({ data: pairs });
    console.log(`✅ Provisioned /v/${item.slug} (${item.name})`);
  }

  console.log('🎉 Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
