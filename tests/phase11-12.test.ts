import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';

describe('Batch 6 (Phases 11 & 12): Multi-Channel Communications (Email, ICS, WhatsApp) & Customer Self-Service Portal', () => {
  const runId = Date.now().toString(36);
  const merchantEmail = `merchant.p1112.${runId}@bwc-test.com`;
  const venueSlug = `nail-portal-${runId}`;

  let merchantToken = '';
  let venueId = '';
  let serviceId = '';
  let staffId = '';
  let futureBookingId = '';
  let futureRefCode = '';

  // Far future date (> 24 hours from current date 2026-11-18 -> 2026-12-09 is a Wednesday)
  const futureWednesday = '2026-12-09';

  beforeAll(async () => {
    await prisma.$connect();

    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: merchantEmail,
      password: 'Password123!',
      fullName: 'Aesthetics Director',
      role: 'MERCHANT',
    });
    merchantToken = regRes.body.token;

    const venueRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        name: `Pearl Nail & Aesthetics ${runId}`,
        slug: venueSlug,
        industryPack: 'NAIL_AESTHETICS', // Strict 24-hour cancellation policy
        currency: 'USD',
        seedPackDefaults: true,
      });

    venueId = venueRes.body.venue.id;
    const sixtyMinService =
      venueRes.body.venue.services.find((s: { durationMin: number }) => s.durationMin === 60) ||
      venueRes.body.venue.services[0];
    serviceId = sixtyMinService.id;
    staffId = venueRes.body.venue.staffMembers[0].id;

    // Create a future booking on 2026-12-09 at 10:00
    const bkRes = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: futureWednesday,
      startTime: '10:00',
      customerName: 'Chloe Bennett',
      customerEmail: 'chloe.bennett@portal-client.com',
      customerPhone: '+13105550177',
      intakeNotes: 'No gel removal needed.',
    });

    futureBookingId = bkRes.body.booking.id;
    futureRefCode = bkRes.body.booking.referenceCode;
  }, 90000);

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { venueId } });
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { email: merchantEmail } });
  });

  it('1. Generates and serves an RFC 5545 .ics iCalendar invite file via GET /api/v1/bookings/:id/ics', async () => {
    const icsRes = await request(app).get(`/api/v1/bookings/${futureBookingId}/ics`);

    expect(icsRes.status).toBe(200);
    expect(icsRes.headers['content-type']).toContain('text/calendar');
    expect(icsRes.text).toContain('BEGIN:VCALENDAR');
    expect(icsRes.text).toContain('BEGIN:VEVENT');
    expect(icsRes.text).toContain(`UID:${futureRefCode}@haveyourbusinessonline.com`);
    expect(icsRes.text).toContain('END:VCALENDAR');
  });

  it('2. Dispatches confirmation email with .ics attachment & generates WhatsApp deep links via POST /api/v1/bookings/:id/notify', async () => {
    const notifyRes = await request(app).post(`/api/v1/bookings/${futureBookingId}/notify`);

    expect(notifyRes.status).toBe(200);
    expect(notifyRes.body.sent).toBe(true);
    expect(notifyRes.body.recipient).toBe('chloe.bennett@portal-client.com');
    expect(notifyRes.body.icsContent).toContain('BEGIN:VCALENDAR');
    expect(notifyRes.body.whatsappLinks.customerInquiryUrl).toContain('https://wa.me/');
    expect(notifyRes.body.whatsappLinks.merchantConfirmationUrl).toContain(
      'https://wa.me/13105550177'
    );
  });

  it('3. Authenticates Customer Self-Service Lookup via Reference Code + Email or Phone and rejects wrong contact', async () => {
    // Wrong email should return 404
    const badLookup = await request(app).post('/api/v1/bookings/lookup').send({
      referenceCode: futureRefCode,
      contact: 'wrong@person.com',
    });
    expect(badLookup.status).toBe(404);

    // Valid lookup by email
    const emailLookup = await request(app).post('/api/v1/bookings/lookup').send({
      referenceCode: futureRefCode,
      contact: 'chloe.bennett@portal-client.com',
    });
    expect(emailLookup.status).toBe(200);
    expect(emailLookup.body.booking.referenceCode).toBe(futureRefCode);
    expect(emailLookup.body.policy.canModifyOrCancel).toBe(true);
    expect(emailLookup.body.policy.cancellationWindowHrs).toBe(24);

    // Valid lookup by phone
    const phoneLookup = await request(app).post('/api/v1/bookings/lookup').send({
      referenceCode: futureRefCode,
      contact: '3105550177',
    });
    expect(phoneLookup.status).toBe(200);
    expect(phoneLookup.body.booking.id).toBe(futureBookingId);
  });

  it('4. Allows Customer Self-Service Reschedule when >24h before appointment and blocks modifications inside the 24h cancellation window', async () => {
    // 4a. Reschedule future booking (>24h away) from 10:00 to 15:00
    const reschedRes = await request(app)
      .post(`/api/v1/bookings/${futureBookingId}/customer-reschedule`)
      .send({
        contact: 'chloe.bennett@portal-client.com',
        date: futureWednesday,
        startTime: '15:00',
      });

    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.booking.startTime).toBe('15:00');
    expect(reschedRes.body.booking.status).toBe('RESCHEDULED');

    // 4b. Create an imminent/past-due booking (date 2026-11-18, inside the 24h window) via walk-in
    const imminentRes = await request(app)
      .post(`/api/v1/venues/${venueId}/bookings/walk-in`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        serviceId,
        staffId,
        date: '2026-11-18',
        startTime: '12:00',
        customerName: 'Late Canceller',
        customerEmail: 'late@client.com',
        customerPhone: '+13105550199',
      });
    const imminentBookingId = imminentRes.body.booking.id;

    // Customer attempt to cancel inside 24h window must return 403 Forbidden
    const blockedCancel = await request(app)
      .post(`/api/v1/bookings/${imminentBookingId}/customer-cancel`)
      .send({
        contact: 'late@client.com',
        reason: 'Trying to cancel last minute',
      });

    expect(blockedCancel.status).toBe(403);
    expect(blockedCancel.body.error).toContain('locked within 24 hours');
  });

  it('5. Allows Customer Self-Service Cancellation when >24h prior and releases the time-slot', async () => {
    const cancelRes = await request(app)
      .post(`/api/v1/bookings/${futureBookingId}/customer-cancel`)
      .send({
        contact: 'chloe.bennett@portal-client.com',
        reason: 'Travelling out of town',
      });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('CANCELLED');
    expect(cancelRes.body.slotReleased).toBe(true);
  });
});
