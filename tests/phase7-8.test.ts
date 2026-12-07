import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';
import { stripe, WEBHOOK_SECRET } from '../src/server/services/stripeService';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describe('Batch 4 (Phases 7 & 8): Two-Mode Payment Engine (Stripe PaymentIntent + Webhook & Cloudinary Proof Upload)', () => {
  const runId = Date.now().toString(36);
  const merchantEmail = `merchant.p78.${runId}@bwc-test.com`;
  const venueSlug = `barber-pay-${runId}`;

  let merchantToken = '';
  let venueId = '';
  let serviceId = '';
  let staffId = '';
  let stripeBookingId = '';
  let proofBookingId = '';
  let createdPaymentIntentId = '';

  const targetDate = '2026-11-24'; // Tuesday

  beforeAll(async () => {
    await prisma.$connect();

    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: merchantEmail,
      password: 'Password123!',
      fullName: 'Payment Studio Owner',
      role: 'MERCHANT',
    });
    merchantToken = regRes.body.token;

    const venueRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        name: `Sovereign Barber Lounge ${runId}`,
        slug: venueSlug,
        industryPack: 'BARBERSHOP', // Fixed $15 deposit rule on $55 cut
        currency: 'USD',
        seedPackDefaults: true,
      });

    venueId = venueRes.body.venue.id;
    const fadeService =
      venueRes.body.venue.services.find((s: { price: number }) => s.price === 55) ||
      venueRes.body.venue.services[0];
    serviceId = fadeService.id; // $55 Executive Skin Fade & Style
    staffId = venueRes.body.venue.staffMembers[0].id;

    // Create Booking #1 & Booking #2 sequentially on the warm connection
    const b1 = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: targetDate,
      startTime: '09:00',
      customerName: 'Marcus Vance',
      customerEmail: 'marcus@stripe-client.com',
      customerPhone: '+12125550111',
    });
    stripeBookingId = b1.body.booking.id;

    const b2 = await request(app).post('/api/v1/bookings').send({
      venueId,
      serviceId,
      staffId,
      date: targetDate,
      startTime: '11:00',
      customerName: 'Elena Rostova',
      customerEmail: 'elena@revolut-client.com',
      customerPhone: '+447700900123',
    });
    proofBookingId = b2.body.booking.id;
  }, 90000);

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { venueId } });
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { email: merchantEmail } });
  });

  it('1. Creates a live Stripe PaymentIntent for the exact deposit amount ($15 on $55 service)', async () => {
    const res = await request(app).post(`/api/v1/bookings/${stripeBookingId}/stripe-intent`);

    expect(res.status).toBe(201);
    expect(res.body.paymentIntentId).toMatch(/^pi_/);
    expect(res.body.clientSecret).toContain('_secret_');
    expect(res.body.payment.provider).toBe('STRIPE');
    expect(res.body.payment.amount).toBe(15);
    expect(res.body.payment.status).toBe('PENDING');

    createdPaymentIntentId = res.body.paymentIntentId;
  });

  it('2. Validates Stripe Webhook signature and transitions booking from PENDING_PAYMENT to CONFIRMED on payment_intent.succeeded', async () => {
    const webhookPayload = JSON.stringify({
      id: `evt_test_${runId}`,
      object: 'event',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: createdPaymentIntentId,
          object: 'payment_intent',
          amount: 1500,
          currency: 'usd',
          status: 'succeeded',
        },
      },
    });

    // 2a. Rejects forged signature
    const invalidSigRes = await request(app)
      .post('/api/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', 't=12345,v1=forged_signature')
      .send(webhookPayload);
    expect(invalidSigRes.status).toBe(400);

    // 2b. Accepts valid signed Stripe webhook event
    const validSignature = stripe.webhooks.generateTestHeaderString({
      payload: webhookPayload,
      secret: WEBHOOK_SECRET,
    });

    const validWebhookRes = await request(app)
      .post('/api/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', validSignature)
      .send(webhookPayload);

    expect(validWebhookRes.status).toBe(200);
    expect(validWebhookRes.body.received).toBe(true);
    expect(validWebhookRes.body.bookingStatus).toBe('CONFIRMED');

    // Verify database state: depositPaid = 15, remainingBalance = 40 (55 - 15)
    const checkBooking = await request(app).get(`/api/v1/bookings/${stripeBookingId}`);
    expect(checkBooking.status).toBe(200);
    expect(checkBooking.body.booking.status).toBe('CONFIRMED');
    expect(checkBooking.body.booking.depositPaid).toBe(15);
    expect(checkBooking.body.booking.remainingBalance).toBe(40);
    expect(checkBooking.body.booking.payments[0].status).toBe('VERIFIED');
  });

  it('3. Streams manual Proof-of-Payment receipt via Multer to Cloudinary and transitions booking to PAYMENT_REVIEW', async () => {
    const proofRes = await request(app)
      .post(`/api/v1/bookings/${proofBookingId}/proof-of-payment`)
      .field('paymentMethodLabel', 'REVOLUT')
      .field('transactionReference', `REV-2026-${runId.toUpperCase()}`)
      .field('senderName', 'Elena Rostova')
      .field('notes', 'Sent $15 deposit from Revolut @elena')
      .attach('receipt', TINY_PNG_BUFFER, 'revolut-receipt.png');

    expect(proofRes.status).toBe(201);
    expect(proofRes.body.booking.status).toBe('PAYMENT_REVIEW');
    expect(proofRes.body.payment.provider).toBe('PROOF_OF_PAYMENT');
    expect(proofRes.body.payment.paymentMethodLabel).toBe('REVOLUT');
    expect(proofRes.body.payment.status).toBe('SUBMITTED');
    expect(proofRes.body.payment.proofReceiptUrl).toBeTruthy();
    expect(proofRes.body.payment.transactionReference).toBe(
      `REV-2026-${runId.toUpperCase()}`
    );
  });
});
