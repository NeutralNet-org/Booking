import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';
import { computeSpecialistSlotsForDate } from '../src/shared/slotMath';
import { DEFAULT_WORKING_HOURS } from '../src/shared/industryPacks';

const TINY_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Batch 3 (Phases 5 & 6): Real-Time Slot Collision Engine & 4-Step Booking Wizard', () => {
  const runId = Date.now().toString(36);
  const merchantEmail = `merchant.p56.${runId}@bwc-test.com`;
  const venueSlug = `tattoo-slots-${runId}`;

  let merchantToken = '';
  let venueId = '';
  let serviceId = '';
  let staffId = '';
  let bookingReferenceCode = '';

  // 2026-11-23 is a Monday (open 09:00 - 19:00 in DEFAULT_WORKING_HOURS)
  const targetMonday = '2026-11-23';
  // 2026-11-22 is a Sunday (closed in DEFAULT_WORKING_HOURS)
  const targetSunday = '2026-11-22';

  beforeAll(async () => {
    await prisma.$connect();

    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: merchantEmail,
      password: 'Password123!',
      fullName: 'Slot Studio Owner',
      role: 'MERCHANT',
    });
    merchantToken = regRes.body.token;

    const venueRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        name: `Precision Tattoo Studio ${runId}`,
        slug: venueSlug,
        industryPack: 'TATTOO_PIERCING',
        currency: 'USD',
        seedPackDefaults: true,
      });

    venueId = venueRes.body.venue.id;
    // Pick the 60-min Fine-Line Flash Piece (duration 60m, bufferBefore 10m, bufferAfter 15m, price $160)
    const flashService =
      venueRes.body.venue.services.find((s: { durationMin: number }) => s.durationMin === 60) ||
      venueRes.body.venue.services[0];
    serviceId = flashService.id;
    staffId = venueRes.body.venue.staffMembers[0].id;
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { venueId } });
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { email: merchantEmail } });
  });

  it('1. Mathematical Slot Engine excludes off-days, lunch breaks, and buffered appointment collisions', () => {
    // Sunday is closed in DEFAULT_WORKING_HOURS
    const sundaySlots = computeSpecialistSlotsForDate({
      targetDate: targetSunday,
      workingHours: DEFAULT_WORKING_HOURS,
      breakTimes: [{ start: '13:00', end: '13:45', label: 'Lunch' }],
      durationMin: 60,
      bufferBeforeMin: 10,
      bufferAfterMin: 15,
      existingBookings: [],
    });
    expect(sundaySlots).toEqual([]);

    // Monday is open 09:00 - 19:00 with lunch 13:00 - 13:45 and an existing booking at 10:00 - 11:00
    const mondaySlots = computeSpecialistSlotsForDate({
      targetDate: targetMonday,
      workingHours: DEFAULT_WORKING_HOURS,
      breakTimes: [{ start: '13:00', end: '13:45', label: 'Lunch' }],
      durationMin: 60,
      bufferBeforeMin: 10,
      bufferAfterMin: 15,
      existingBookings: [
        {
          staffId: 'staff-1',
          startTime: '10:00',
          endTime: '11:00',
          bufferBeforeMin: 10,
          bufferAfterMin: 15,
        },
      ],
    });

    const times = mondaySlots.map((s) => s.startTime);
    // 10:00 is booked; 09:30 would end at 10:30 (collides); 11:00 has 10m pre-buffer (10:50) which collides with 10:00-11:15 post-buffer!
    expect(times).not.toContain('09:30');
    expect(times).not.toContain('10:00');
    expect(times).not.toContain('10:30');
    expect(times).not.toContain('11:00');
    // 11:30 has pre-buffer starting at 11:20, which is after 11:15 -> valid!
    expect(times).toContain('11:30');
    // 12:30 (12:30 - 13:30) collides with 13:00 lunch break!
    expect(times).not.toContain('12:30');
    expect(times).not.toContain('13:00');
    // 14:00 (pre-buffer 13:50) is after 13:45 lunch break -> valid!
    expect(times).toContain('14:00');
  });

  it('2. Returns real-time bookable slots via GET /api/v1/venues/:venueId/availability', async () => {
    const availRes = await request(app).get(
      `/api/v1/venues/${venueId}/availability?serviceId=${serviceId}&date=${targetMonday}&staffId=${staffId}`
    );

    expect(availRes.status).toBe(200);
    expect(availRes.body.slotStrings.length).toBeGreaterThan(5);
    expect(availRes.body.slotStrings).toContain('09:00');
    expect(availRes.body.slotStrings).toContain('14:00');
    expect(availRes.body.slotStrings).not.toContain('13:00');
  });

  it('3. Creates an appointment via POST /api/v1/bookings with intake notes, Cloudinary artwork, and deposit breakdown', async () => {
    const bookRes = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: targetMonday,
      startTime: '09:00',
      customerName: 'Aria Montgomery',
      customerEmail: 'aria@client-test.com',
      customerPhone: '+12125550188',
      intakeNotes: 'Fine-line botanical fern on inner forearm, 3 inches, no skin allergies.',
      healthDisclaimer: true,
      referenceImageBase64: TINY_PNG_BASE64,
    });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.referenceCode).toMatch(/^BK-2026-[A-Z0-9]{5}$/);
    expect(bookRes.body.booking.status).toBe('PENDING_PAYMENT');
    expect(bookRes.body.booking.startTime).toBe('09:00');
    expect(bookRes.body.booking.endTime).toBe('10:00');
    expect(bookRes.body.booking.referenceImageUrl).toBeTruthy();
    // 30% deposit on $160 flash piece = $48 deposit, $160 remaining until deposit is paid
    expect(bookRes.body.booking.depositAmount).toBe(48);
    bookingReferenceCode = bookRes.body.booking.referenceCode;
  });

  it('4. Prevents double-booking and buffer collisions for the same specialist on the booked slot', async () => {
    // Attempting to book the exact same 09:00 slot for the same specialist must return 409 Conflict
    const doubleBookRes = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: targetMonday,
      startTime: '09:00',
      customerName: 'Second Customer',
      customerEmail: 'second@client-test.com',
      customerPhone: '+12125550199',
    });

    expect(doubleBookRes.status).toBe(409);
    expect(doubleBookRes.body.error).toContain('no longer available');

    // Attempting to book 10:00 for the same specialist also collides because 09:00-10:00 has 15m post-buffer (until 10:15)
    const bufferCollideRes = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: targetMonday,
      startTime: '10:00',
      customerName: 'Buffer Collider',
      customerEmail: 'collider@client-test.com',
      customerPhone: '+12125550199',
    });

    expect(bufferCollideRes.status).toBe(409);
  });

  it('5. Retrieves booking details by unique reference code via GET /api/v1/bookings/reference/:referenceCode', async () => {
    const lookupRes = await request(app).get(
      `/api/v1/bookings/reference/${bookingReferenceCode}`
    );

    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.booking.referenceCode).toBe(bookingReferenceCode);
    expect(lookupRes.body.booking.customerName).toBe('Aria Montgomery');
  });
});
