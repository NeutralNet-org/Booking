import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';
import { calculateServiceDeposit } from '../src/shared/depositEngine';
import { DEFAULT_WORKING_HOURS } from '../src/shared/industryPacks';

const TINY_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Batch 2 (Phases 3 & 4): Service Catalog, Granular Deposit Engine & Specialist Roster', () => {
  const runId = Date.now().toString(36);
  const ownerEmail = `owner.p34.${runId}@bwc-test.com`;
  const intruderEmail = `intruder.p34.${runId}@bwc-test.com`;
  const venueSlug = `salon-luxe-${runId}`;

  let ownerToken = '';
  let intruderToken = '';
  let venueId = '';
  let createdCategoryId = '';
  let createdServiceId = '';
  let createdStaffId = '';

  beforeAll(async () => {
    await prisma.$connect();

    const [resOwner, resIntruder] = await Promise.all([
      request(app).post('/api/v1/auth/register').send({
        email: ownerEmail,
        password: 'Password123!',
        fullName: 'Salon Owner',
        role: 'MERCHANT',
      }),
      request(app).post('/api/v1/auth/register').send({
        email: intruderEmail,
        password: 'Password123!',
        fullName: 'Intruder Merchant',
        role: 'MERCHANT',
      }),
    ]);

    ownerToken = resOwner.body.token;
    intruderToken = resIntruder.body.token;

    const venueRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Atelier Luxe Salon ${runId}`,
        slug: venueSlug,
        industryPack: 'HAIR_BEAUTY_SALON',
        currency: 'EUR',
        seedPackDefaults: false,
      });

    venueId = venueRes.body.venue.id;
  });

  afterAll(async () => {
    await prisma.venue.deleteMany({ where: { slug: venueSlug } });
    await prisma.user.deleteMany({
      where: { email: { in: [ownerEmail, intruderEmail] } },
    });
  });

  it('1. Granular Deposit Rule Engine computes percentage, fixed fee, and per-service override accurately', () => {
    // 25% deposit on a $200 tattoo session = $50 deposit, $150 balance
    const pct = calculateServiceDeposit(200, { depositType: 'PERCENTAGE', depositValue: 25 });
    expect(pct.depositAmount).toBe(50);
    expect(pct.balanceDueOnArrival).toBe(150);
    expect(pct.effectiveRule).toBe('VENUE_PERCENTAGE');

    // Flat $15 reservation fee on a $40 haircut = $15 deposit, $25 balance
    const fixed = calculateServiceDeposit(40, { depositType: 'FIXED', depositValue: 15 });
    expect(fixed.depositAmount).toBe(15);
    expect(fixed.balanceDueOnArrival).toBe(25);
    expect(fixed.effectiveRule).toBe('VENUE_FIXED');

    // Service override ($75 deposit on $280 balayage) overrides venue 25% rule
    const override = calculateServiceDeposit(
      280,
      { depositType: 'PERCENTAGE', depositValue: 25 },
      75
    );
    expect(override.depositAmount).toBe(75);
    expect(override.balanceDueOnArrival).toBe(205);
    expect(override.effectiveRule).toBe('SERVICE_OVERRIDE');
  });

  it('2. Creates and updates Service Categories with tenant isolation', async () => {
    const createCat = await request(app)
      .post(`/api/v1/venues/${venueId}/categories`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Bespoke Color & Glossing',
        description: 'Hand-painted dimensional color',
        sortOrder: 1,
      });

    expect(createCat.status).toBe(201);
    expect(createCat.body.category.name).toBe('Bespoke Color & Glossing');
    createdCategoryId = createCat.body.category.id;

    // Cross-tenant attempt blocked
    const forbidden = await request(app)
      .post(`/api/v1/venues/${venueId}/categories`)
      .set('Authorization', `Bearer ${intruderToken}`)
      .send({ name: 'Hijack Category' });
    expect(forbidden.status).toBe(403);
  });

  it('3. Creates a Specialist with Cloudinary avatar upload and weekly shift roster', async () => {
    const staffRes = await request(app)
      .post(`/api/v1/venues/${venueId}/staff`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Camille Laurent',
        roleTitle: 'Master Parisian Colorist',
        bio: '12 years editorial balayage experience',
        avatarBase64: TINY_PNG_BASE64,
        workingHours: DEFAULT_WORKING_HOURS,
        breakTimes: [{ start: '13:00', end: '14:00', label: 'Lunch Break' }],
      });

    expect(staffRes.status).toBe(201);
    expect(staffRes.body.staff.name).toBe('Camille Laurent');
    expect(staffRes.body.staff.avatarUrl).toBeTruthy();
    createdStaffId = staffRes.body.staff.id;
  });

  it('4. Creates a Service with buffers, Cloudinary image upload, specialist assignment, and deposit calculation', async () => {
    const srvRes = await request(app)
      .post(`/api/v1/venues/${venueId}/services`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        categoryId: createdCategoryId,
        name: 'Couture Balayage & Bond Treatment',
        description: 'Full hand-painted balayage with K18 bond multiplier',
        durationMin: 150,
        bufferBeforeMin: 10,
        bufferAfterMin: 20,
        price: 240,
        imageBase64: TINY_PNG_BASE64,
        requiresIntake: true,
        intakePrompt: 'List any chemical hair history over the past 12 months.',
        requiresArtUpload: true,
        staffIds: [createdStaffId],
      });

    expect(srvRes.status).toBe(201);
    expect(srvRes.body.service.durationMin).toBe(150);
    expect(srvRes.body.service.bufferBeforeMin).toBe(10);
    expect(srvRes.body.service.bufferAfterMin).toBe(20);
    // HAIR_BEAUTY_SALON has 25% default deposit -> 25% of 240 = 60
    expect(srvRes.body.service.depositBreakdown.depositAmount).toBe(60);
    expect(srvRes.body.service.depositBreakdown.balanceDueOnArrival).toBe(180);
    expect(srvRes.body.service.staffAssignments.length).toBe(1);
    createdServiceId = srvRes.body.service.id;
  });

  it('5. Updates Specialist weekly schedule (Monday-Sunday hours & breaks) via PUT /schedule', async () => {
    const customSchedule = {
      ...DEFAULT_WORKING_HOURS,
      sunday: { isOpen: true, start: '11:00', end: '17:00' },
    };

    const schedRes = await request(app)
      .put(`/api/v1/venues/${venueId}/staff/${createdStaffId}/schedule`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        workingHours: customSchedule,
        breakTimes: [{ start: '14:00', end: '14:30', label: 'Afternoon Espresso Break' }],
      });

    expect(schedRes.status).toBe(200);
    expect(schedRes.body.staff.workingHours.sunday.isOpen).toBe(true);
    expect(schedRes.body.staff.workingHours.sunday.start).toBe('11:00');
  });

  it('6. Updates Service pricing & depositOverride and verifies updated deposit breakdown', async () => {
    const patchRes = await request(app)
      .patch(`/api/v1/venues/${venueId}/services/${createdServiceId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        price: 300,
        depositOverride: 90,
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.service.depositBreakdown.depositAmount).toBe(90);
    expect(patchRes.body.service.depositBreakdown.balanceDueOnArrival).toBe(210);
    expect(patchRes.body.service.depositBreakdown.effectiveRule).toBe('SERVICE_OVERRIDE');
  });
});
