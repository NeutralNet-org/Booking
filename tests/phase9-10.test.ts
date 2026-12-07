import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';

const TINY_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Batch 5 (Phases 9 & 10): Merchant Calendar Manager & Urgent Payment Review Queue', () => {
  const runId = Date.now().toString(36);
  const merchantEmail = `merchant.p910.${runId}@bwc-test.com`;
  const venueSlug = `spa-calendar-${runId}`;

  let merchantToken = '';
  let venueId = '';
  let serviceId = '';
  let staffId = '';
  let walkInBookingId = '';
  let reviewBookingIdA = '';
  let reviewPaymentIdA = '';
  let reviewBookingIdB = '';
  let reviewPaymentIdB = '';

  const targetDate = '2026-11-25'; // Wednesday

  beforeAll(async () => {
    await prisma.$connect();

    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: merchantEmail,
      password: 'Password123!',
      fullName: 'Spa Director',
      role: 'MERCHANT',
    });
    merchantToken = regRes.body.token;

    const venueRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        name: `Zenith Wellness Spa ${runId}`,
        slug: venueSlug,
        industryPack: 'SPA_WELLNESS', // 50% deposit rule
        currency: 'GBP',
        seedPackDefaults: true,
      });

    venueId = venueRes.body.venue.id;
    const sixtyMinService =
      venueRes.body.venue.services.find((s: { durationMin: number }) => s.durationMin === 60) ||
      venueRes.body.venue.services[0];
    serviceId = sixtyMinService.id; // £95 Private Contrast Suite (50% deposit = £47.50)
    staffId = venueRes.body.venue.staffMembers[0].id;
  }, 90000);

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { venueId } });
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { email: merchantEmail } });
  });

  it('1. Creates a manual Walk-In appointment on the Merchant Calendar and lists calendar metrics', async () => {
    const walkInRes = await request(app)
      .post(`/api/v1/venues/${venueId}/bookings/walk-in`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        serviceId,
        staffId,
        date: targetDate,
        startTime: '09:00',
        customerName: 'Oliver Sterling',
        customerPhone: '+447700900456',
        depositCollectedInPerson: true,
      });

    expect(walkInRes.status).toBe(201);
    expect(walkInRes.body.booking.status).toBe('CONFIRMED');
    expect(walkInRes.body.booking.depositPaid).toBe(47.5);
    expect(walkInRes.body.booking.remainingBalance).toBe(47.5);
    walkInBookingId = walkInRes.body.booking.id;

    const calRes = await request(app)
      .get(`/api/v1/venues/${venueId}/bookings?date=${targetDate}`)
      .set('Authorization', `Bearer ${merchantToken}`);

    expect(calRes.status).toBe(200);
    expect(calRes.body.bookings.length).toBe(1);
    expect(calRes.body.metrics.confirmedCount).toBe(1);
    expect(calRes.body.metrics.totalDepositsCollected).toBe(47.5);
  });

  it('2. Reschedules an appointment and transitions status to COMPLETED on the Merchant Calendar', async () => {
    const reschedRes = await request(app)
      .patch(`/api/v1/venues/${venueId}/bookings/${walkInBookingId}/reschedule`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        date: targetDate,
        startTime: '10:30',
        staffId,
      });

    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.booking.startTime).toBe('10:30');
    expect(reschedRes.body.booking.endTime).toBe('11:30');
    expect(reschedRes.body.booking.status).toBe('RESCHEDULED');

    const completeRes = await request(app)
      .patch(`/api/v1/venues/${venueId}/bookings/${walkInBookingId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: 'COMPLETED' });

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.booking.status).toBe('COMPLETED');
    expect(completeRes.body.booking.remainingBalance).toBe(0);
  });

  it('3. Populates the Urgent Payment Review Queue when customers submit Proof of Payment receipts', async () => {
    // Booking A at 14:00 (to be APPROVED)
    const bkA = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: targetDate,
      startTime: '14:00',
      customerName: 'Sophie Turner',
      customerEmail: 'sophie@wise-client.uk',
      customerPhone: '+447700900777',
    });
    reviewBookingIdA = bkA.body.booking.id;

    const proofA = await request(app)
      .post(`/api/v1/bookings/${reviewBookingIdA}/proof-of-payment`)
      .send({
        paymentMethodLabel: 'WISE',
        transactionReference: `WISE-APPROVE-${runId}`,
        senderName: 'Sophie Turner',
        receiptBase64: TINY_PNG_BASE64,
      });
    expect(proofA.status).toBe(201);
    reviewPaymentIdA = proofA.body.payment.id;

    // Booking B at 16:00 (to be REJECTED)
    const bkB = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: targetDate,
      startTime: '16:00',
      customerName: 'Liam Fraud',
      customerEmail: 'liam@skrill-client.uk',
      customerPhone: '+447700900888',
    });
    reviewBookingIdB = bkB.body.booking.id;

    const proofB = await request(app)
      .post(`/api/v1/bookings/${reviewBookingIdB}/proof-of-payment`)
      .send({
        paymentMethodLabel: 'SKRILL',
        transactionReference: `SKRILL-REJECT-${runId}`,
        senderName: 'Liam Fraud',
        receiptBase64: TINY_PNG_BASE64,
      });
    expect(proofB.status).toBe(201);
    reviewPaymentIdB = proofB.body.payment.id;

    // Fetch Urgent Payment Review Queue
    const queueRes = await request(app)
      .get(`/api/v1/venues/${venueId}/payment-reviews?status=SUBMITTED`)
      .set('Authorization', `Bearer ${merchantToken}`);

    expect(queueRes.status).toBe(200);
    expect(queueRes.body.count).toBe(2);
  });

  it('4. Approves Proof of Payment A: marks payment VERIFIED, booking CONFIRMED, and generates WhatsApp link', async () => {
    const approveRes = await request(app)
      .post(`/api/v1/venues/${venueId}/payment-reviews/${reviewPaymentIdA}/approve`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ notes: 'Wise transfer matched in GBP bank statement' });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.payment.status).toBe('VERIFIED');
    expect(approveRes.body.booking.status).toBe('CONFIRMED');
    expect(approveRes.body.booking.depositPaid).toBe(47.5);
    expect(approveRes.body.booking.remainingBalance).toBe(47.5);
    expect(approveRes.body.whatsappNotificationUrl).toContain('https://wa.me/447700900777');
  });

  it('5. Rejects Proof of Payment B: marks payment REJECTED, cancels booking, and releases 16:00 slot back to calendar', async () => {
    // Before rejection, 16:00 is held by Booking B
    const availBefore = await request(app).get(
      `/api/v1/venues/${venueId}/availability?serviceId=${serviceId}&date=${targetDate}&staffId=${staffId}`
    );
    expect(availBefore.body.slotStrings).not.toContain('16:00');

    // Merchant rejects Proof B
    const rejectRes = await request(app)
      .post(`/api/v1/venues/${venueId}/payment-reviews/${reviewPaymentIdB}/reject`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ reason: 'Invalid Skrill reference number' });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.payment.status).toBe('REJECTED');
    expect(rejectRes.body.booking.status).toBe('CANCELLED');
    expect(rejectRes.body.slotReleased).toBe(true);

    // After rejection, 16:00 slot is immediately bookable again!
    const availAfter = await request(app).get(
      `/api/v1/venues/${venueId}/availability?serviceId=${serviceId}&date=${targetDate}&staffId=${staffId}`
    );
    expect(availAfter.body.slotStrings).toContain('16:00');
  });
});
