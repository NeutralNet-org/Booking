import Stripe from 'stripe';
import dotenv from 'dotenv';
import { prisma } from '../lib/prisma';
import { recordAuditLog } from '../lib/audit';

dotenv.config();

const stripeSecretKey = process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder_set_in_env';

export const stripe = new Stripe(stripeSecretKey, {
  apiVersion: '2025-02-24.acacia',
});

export const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';

export async function createDepositPaymentIntent(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      venue: true,
      service: true,
    },
  });

  if (!booking) {
    throw new Error('Booking not found');
  }

  const amountInCents = Math.max(50, Math.round(booking.depositAmount * 100));
  const currency = (booking.venue.currency || 'USD').toLowerCase();

  const intent = await stripe.paymentIntents.create({
    amount: amountInCents,
    currency,
    payment_method_types: ['card'],
    description: `Deposit for ${booking.service.name} (${booking.referenceCode}) at ${booking.venue.name}`,
    receipt_email: booking.customerEmail,
    metadata: {
      bookingId: booking.id,
      referenceCode: booking.referenceCode,
      venueId: booking.venueId,
      depositAmount: String(booking.depositAmount),
      totalAmount: String(booking.totalAmount),
    },
  });

  const payment = await prisma.payment.create({
    data: {
      bookingId: booking.id,
      provider: 'STRIPE',
      paymentMethodLabel: 'CARD',
      status: 'PENDING',
      amount: booking.depositAmount,
      currency: booking.venue.currency,
      stripePaymentIntentId: intent.id,
      stripeClientSecret: intent.client_secret,
    },
  });

  await recordAuditLog({
    venueId: booking.venueId,
    action: 'STRIPE_INTENT_CREATED',
    entityType: 'Payment',
    entityId: payment.id,
    metadata: {
      bookingId: booking.id,
      referenceCode: booking.referenceCode,
      stripePaymentIntentId: intent.id,
      amount: booking.depositAmount,
    },
  });

  return {
    payment,
    clientSecret: intent.client_secret,
    paymentIntentId: intent.id,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
  };
}

/**
 * Settles a booking deposit after Stripe PaymentIntent succeeds (called by Webhook or direct confirmation).
 * Transitions Payment -> VERIFIED and Booking -> CONFIRMED, calculating exact remaining balance due upon arrival.
 */
export async function settleStripeDepositSuccess(
  stripePaymentIntentId: string,
  ipAddress?: string
) {
  const payment = await prisma.payment.findUnique({
    where: { stripePaymentIntentId },
    include: { booking: true },
  });

  if (!payment) {
    throw new Error(`Payment record not found for PaymentIntent ${stripePaymentIntentId}`);
  }

  const booking = payment.booking;
  const depositPaid = Math.round(payment.amount * 100) / 100;
  const remainingBalance = Math.max(
    0,
    Math.round((booking.totalAmount - depositPaid) * 100) / 100
  );

  const [updatedPayment, updatedBooking] = await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: 'VERIFIED',
        reviewedAt: new Date(),
      },
    }),
    prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CONFIRMED',
        depositPaid,
        remainingBalance,
      },
      include: {
        venue: true,
        service: true,
        staff: true,
        payments: true,
      },
    }),
  ]);

  await recordAuditLog({
    venueId: booking.venueId,
    action: 'STRIPE_DEPOSIT_CONFIRMED',
    entityType: 'Booking',
    entityId: booking.id,
    metadata: {
      referenceCode: booking.referenceCode,
      stripePaymentIntentId,
      depositPaid,
      remainingBalance,
    },
    ipAddress,
  });

  return { payment: updatedPayment, booking: updatedBooking };
}
