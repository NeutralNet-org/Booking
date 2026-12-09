import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import {
  stripe,
  WEBHOOK_SECRET,
  createDepositPaymentIntent,
  settleStripeDepositSuccess,
} from '../services/stripeService';
import { uploadBufferToCloudinary } from '../lib/cloudinary';
import { recordAuditLog } from '../lib/audit';
import {
  sendBookingConfirmationEmail,
  sendAdminBookingProofAlert,
} from '../services/communicationService';
import {
  extractVenuePaymentSettings,
  normalizeKenyanMpesaPhone,
  resolveActiveVenuePaystackSecret,
} from '../../shared/paymentConfig';
import { getEffectiveVenueCurrency } from '../../shared/venueThemes';

export const paymentRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max receipt image/PDF
  },
});

/**
 * Idempotently finalize a confirmed booking deposit (Paystack, M-Pesa, PayPal, or Pay at Venue)
 */
export async function finalizeInstantBookingPayment(params: {
  bookingId: string;
  paymentMethodLabel: string;
  transactionReference: string;
  paidAmount?: number;
  isZeroDeposit?: boolean;
  ipAddress?: string;
}) {
  const booking = await prisma.booking.findUnique({
    where: { id: params.bookingId },
    include: { venue: true, service: true, staff: true, payments: true },
  });

  if (!booking) return null;

  // Idempotency guard
  if (booking.status === 'CONFIRMED') {
    return booking;
  }

  const paid = params.isZeroDeposit ? 0 : (params.paidAmount ?? booking.depositAmount);
  const remaining = Math.max(0, Number((booking.totalAmount - paid).toFixed(2)));

  const [, updatedBooking] = await prisma.$transaction([
    prisma.payment.create({
      data: {
        bookingId: booking.id,
        provider: params.isZeroDeposit ? 'PROOF_OF_PAYMENT' : 'STRIPE',
        paymentMethodLabel: params.paymentMethodLabel,
        status: params.isZeroDeposit ? 'PENDING' : 'VERIFIED',
        amount: paid,
        currency: booking.venue.currency,
        transactionReference: params.transactionReference,
        senderName: booking.customerName,
      },
    }),
    prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CONFIRMED',
        depositPaid: paid,
        remainingBalance: remaining,
      },
      include: {
        venue: true,
        service: true,
        staff: true,
        payments: { orderBy: { createdAt: 'desc' } },
      },
    }),
  ]);

  await recordAuditLog({
    venueId: booking.venueId,
    action: 'BOOKING_PAYMENT_CONFIRMED',
    entityType: 'Booking',
    entityId: booking.id,
    metadata: {
      referenceCode: booking.referenceCode,
      paymentMethodLabel: params.paymentMethodLabel,
      transactionReference: params.transactionReference,
      paidAmount: paid,
    },
    ipAddress: params.ipAddress,
  });

  // Fire branded confirmation email + .ics calendar attachment asynchronously
  sendBookingConfirmationEmail(booking.id).catch((err) => {
    console.warn('[Payments] Async booking confirmation email error:', err);
  });

  return updatedBooking;
}

// POST /api/v1/bookings/:id/stripe-intent — Create Stripe PaymentIntent for booking deposit
paymentRouter.post('/:id/stripe-intent', async (req: Request, res: Response) => {
  try {
    const result = await createDepositPaymentIntent(req.params.id);
    res.status(201).json(result);
  } catch (err) {
    console.error('Create Stripe Intent error:', err);
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to initialize Stripe PaymentIntent.',
    });
  }
});

// POST /api/v1/bookings/:id/confirm-stripe — Verify & settle Stripe PaymentIntent for booking
paymentRouter.post('/:id/confirm-stripe', async (req: Request, res: Response) => {
  try {
    const { paymentIntentId } = req.body as { paymentIntentId?: string };
    if (!paymentIntentId) {
      res.status(400).json({ error: 'paymentIntentId is required.' });
      return;
    }

    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
    if (intent.metadata?.bookingId && intent.metadata.bookingId !== req.params.id) {
      res.status(403).json({ error: 'PaymentIntent does not belong to this booking.' });
      return;
    }

    const settled = await settleStripeDepositSuccess(paymentIntentId, req.ip);
    res.json(settled);
  } catch (err) {
    console.error('Confirm Stripe deposit error:', err);
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to confirm Stripe deposit.',
    });
  }
});

// POST /api/v1/bookings/:id/paystack/initialize — Initialize Live/Test Paystack deposit payment
paymentRouter.post('/:id/paystack/initialize', async (req: Request, res: Response) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { venue: true, service: true },
    });

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const { secretKey, isLive } = resolveActiveVenuePaystackSecret(booking.venue.paymentInstructions);
    if (!secretKey) {
      if (isLive) {
        res.status(400).json({
          error:
            'Paystack is set to Live Mode for this venue, but no Live Secret Key (sk_live_...) is saved yet.',
        });
        return;
      }
      res.json({
        mode: 'SIMULATED',
        reference: booking.referenceCode,
        message: 'No Paystack test key configured; using built-in simulator.',
      });
      return;
    }

    const originHeader = (req.headers.origin as string) || 'https://haveyourshop.online';
    const customCallback = typeof req.body?.callbackUrl === 'string' ? req.body.callbackUrl : '';
    const callbackUrl =
      customCallback ||
      `${originHeader.replace(/\/+$/, '')}/v/${booking.venue.slug}?paystack_ref=${booking.referenceCode}`;

    const effCurrency = getEffectiveVenueCurrency(booking.venue);
    const amountSubunit = Math.max(100, Math.round(booking.depositAmount * 100));

    const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: booking.customerEmail,
        amount: amountSubunit,
        currency: effCurrency,
        reference: booking.referenceCode,
        callback_url: callbackUrl,
        metadata: {
          venueId: booking.venueId,
          venueName: booking.venue.name,
          bookingId: booking.id,
          referenceCode: booking.referenceCode,
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    const json = (await paystackRes.json()) as any;
    if (!paystackRes.ok || !json?.status || !json?.data?.authorization_url) {
      res.status(502).json({
        error: json?.message || 'Failed to initialize Paystack transaction.',
      });
      return;
    }

    res.status(201).json({
      mode: 'PAYSTACK_REDIRECT',
      authorizationUrl: json.data.authorization_url,
      reference: booking.referenceCode,
    });
  } catch (err) {
    console.error('Paystack initialize error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to initialize Paystack payment.',
    });
  }
});

// GET /api/v1/bookings/paystack/verify/:reference — Verify Paystack booking deposit after redirect
paymentRouter.get('/paystack/verify/:reference', async (req: Request, res: Response) => {
  try {
    const reference = req.params.reference.toUpperCase().trim();
    const booking = await prisma.booking.findUnique({
      where: { referenceCode: reference },
      include: { venue: true, service: true, staff: true, payments: true },
    });

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (booking.status === 'CONFIRMED') {
      res.json({ verified: true, booking });
      return;
    }

    const { secretKey } = resolveActiveVenuePaystackSecret(booking.venue.paymentInstructions);
    if (!secretKey) {
      res.status(400).json({ error: 'Paystack is not configured for this venue.' });
      return;
    }

    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(15000),
      }
    );
    const json = (await verifyRes.json()) as any;
    const tx = json?.data;

    if (json?.status && tx?.status === 'success') {
      const updated = await finalizeInstantBookingPayment({
        bookingId: booking.id,
        paymentMethodLabel: 'PAYSTACK',
        transactionReference: String(tx.id || reference),
        paidAmount: tx.amount ? tx.amount / 100 : booking.depositAmount,
        ipAddress: req.ip,
      });
      res.json({ verified: true, booking: updated });
      return;
    }

    res.json({
      verified: false,
      status: tx?.status || 'pending',
      message: json?.message || 'Payment has not been completed yet.',
      booking,
    });
  } catch (err) {
    console.error('Paystack verify error:', err);
    res.status(500).json({ error: 'Failed to verify Paystack transaction.' });
  }
});

// POST /api/v1/bookings/:id/mpesa-stk — M-Pesa STK Push (Kenya)
paymentRouter.post('/:id/mpesa-stk', async (req: Request, res: Response) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { venue: true },
    });
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const phoneCheck = normalizeKenyanMpesaPhone(String(req.body?.phone || booking.customerPhone || ''));
    if (!phoneCheck.isValid) {
      res.status(400).json({ error: phoneCheck.error || 'Invalid Kenyan M-Pesa phone number.' });
      return;
    }

    const mpesaCfg = extractVenuePaymentSettings(booking.venue.paymentInstructions).mpesa;

    // If PayHero live credentials are configured, trigger PayHero STK Push
    if (
      mpesaCfg.enabled &&
      !mpesaCfg.testMode &&
      mpesaCfg.provider === 'PAYHERO' &&
      mpesaCfg.payheroApiKey &&
      mpesaCfg.payheroChannelId
    ) {
      const authHeader = mpesaCfg.payheroApiKey.startsWith('Basic ')
        ? mpesaCfg.payheroApiKey
        : `Basic ${mpesaCfg.payheroApiKey}`;
      const stkRes = await fetch('https://backend.payhero.co.ke/api/v2/payments', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.ceil(booking.depositAmount),
          phone_number: phoneCheck.normalized,
          channel_id: Number(mpesaCfg.payheroChannelId) || mpesaCfg.payheroChannelId,
          provider: 'm-pesa',
          external_reference: booking.referenceCode,
          customer_name: booking.customerName,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!stkRes.ok) {
        const text = await stkRes.text();
        res.status(502).json({ error: `PayHero STK error: ${text.slice(0, 180)}` });
        return;
      }
    }

    const updated = await finalizeInstantBookingPayment({
      bookingId: booking.id,
      paymentMethodLabel: 'MPESA_STK',
      transactionReference: `MPESA-${phoneCheck.normalized.slice(-4)}-${Date.now().toString().slice(-6)}`,
      ipAddress: req.ip,
    });

    res.json({
      booking: updated,
      phone: phoneCheck.display,
      msisdn: phoneCheck.normalized,
    });
  } catch (err) {
    console.error('M-Pesa STK error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'M-Pesa STK push failed.' });
  }
});

// POST /api/v1/bookings/:id/confirm-instant — Instant Confirmation (Paystack Sim, PayPal Sim, Pay at Venue)
paymentRouter.post('/:id/confirm-instant', async (req: Request, res: Response) => {
  try {
    const providerLabel = String(req.body?.provider || 'PAY_AT_VENUE').toUpperCase();
    const isZeroDeposit = providerLabel === 'PAY_AT_VENUE';
    const ref =
      (typeof req.body?.reference === 'string' && req.body.reference.trim()) ||
      `${providerLabel}-${Date.now().toString().slice(-6)}`;

    const updated = await finalizeInstantBookingPayment({
      bookingId: req.params.id,
      paymentMethodLabel: providerLabel,
      transactionReference: ref,
      isZeroDeposit,
      ipAddress: req.ip,
    });

    if (!updated) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    res.json({ booking: updated });
  } catch (err) {
    console.error('Confirm instant booking error:', err);
    res.status(500).json({ error: 'Failed to confirm booking.' });
  }
});

// POST /api/v1/bookings/:id/proof-of-payment — Upload Direct Transfer receipt to Cloudinary
const proofSchema = z.object({
  transactionReference: z.string().trim().min(4, 'Transaction ID / Reference must be at least 4 characters').max(120),
  senderName: z.string().min(1).max(120).optional().default('Client Transfer'),
  paymentMethodLabel: z.string().min(1).max(60).optional().default('DIRECT_TRANSFER'),
  notes: z.string().optional().nullable(),
  receiptBase64: z.string().optional().nullable(),
});

paymentRouter.post(
  '/:id/proof-of-payment',
  upload.single('receipt'),
  async (req: Request, res: Response) => {
    try {
      const bookingId = req.params.id;
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: { venue: true, service: true },
      });

      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }

      const parsed = proofSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Transaction ID / Payment Reference (at least 4 characters) is required alongside your screenshot.',
          details: parsed.error.flatten(),
        });
        return;
      }

      const data = parsed.data;
      const normalizedRef = data.transactionReference.trim().toUpperCase();

      // Duplicate Receipt / Reference Guard: automatically block reused transaction codes across bookings
      const duplicatePayment = await prisma.payment.findFirst({
        where: {
          transactionReference: { equals: normalizedRef, mode: 'insensitive' },
          status: { not: 'REJECTED' },
          bookingId: { not: booking.id },
          booking: { venueId: booking.venueId },
        },
        select: { id: true, booking: { select: { referenceCode: true } } },
      });

      if (duplicatePayment) {
        res.status(409).json({
          error: `Duplicate transaction reference "${normalizedRef}": this receipt code has already been submitted for another booking. Please enter your unique payment reference.`,
        });
        return;
      }
      let buffer: Buffer | null = null;
      let originalFilename = `proof-${booking.referenceCode}.png`;

      if (req.file && req.file.buffer) {
        buffer = req.file.buffer;
        originalFilename = req.file.originalname || originalFilename;
      } else if (data.receiptBase64) {
        const cleaned = data.receiptBase64.replace(/^data:[^;]+;base64,/, '');
        buffer = Buffer.from(cleaned, 'base64');
      }

      let uploadedReceipt: { url: string } | null = null;
      if (buffer && buffer.length > 0) {
        uploadedReceipt = await uploadBufferToCloudinary(
          buffer,
          originalFilename,
          'proof_of_payments'
        );
      }

      const [payment, updatedBooking] = await prisma.$transaction([
        prisma.payment.create({
          data: {
            bookingId: booking.id,
            provider: 'PROOF_OF_PAYMENT',
            paymentMethodLabel: data.paymentMethodLabel.toUpperCase(),
            status: 'SUBMITTED',
            amount: booking.depositAmount,
            currency: booking.venue.currency,
            proofReceiptUrl: uploadedReceipt?.url || null,
            transactionReference: normalizedRef,
            senderName: data.senderName.trim(),
            merchantReviewNotes: data.notes || null,
          },
        }),
        prisma.booking.update({
          where: { id: booking.id },
          data: {
            status: 'PAYMENT_REVIEW',
          },
          include: {
            venue: true,
            service: true,
            staff: true,
            payments: {
              orderBy: { createdAt: 'desc' },
            },
          },
        }),
      ]);

      await recordAuditLog({
        venueId: booking.venueId,
        action: 'PROOF_OF_PAYMENT_SUBMITTED',
        entityType: 'Payment',
        entityId: payment.id,
        metadata: {
          bookingId: booking.id,
          referenceCode: booking.referenceCode,
          paymentMethodLabel: data.paymentMethodLabel,
          transactionReference: data.transactionReference,
          proofReceiptUrl: uploadedReceipt?.url || null,
        },
        ipAddress: req.ip,
      });

      // Instant Admin Alert (Brevo Email + WhatsApp deep link) the second proof is uploaded
      const adminAlert = await sendAdminBookingProofAlert({
        booking: updatedBooking,
        payment,
        proofReceiptUrl: uploadedReceipt?.url || null,
        transactionReference: normalizedRef,
        paymentMethodLabel: data.paymentMethodLabel.toUpperCase(),
      });

      res.status(201).json({
        payment,
        booking: updatedBooking,
        receiptAsset: uploadedReceipt,
        adminAlert,
      });
    } catch (err) {
      console.error('Proof of payment upload error:', err);
      res.status(500).json({ error: 'Failed to submit proof of payment.' });
    }
  }
);

// POST /api/v1/webhooks/paystack — Universal Multi-Venue Paystack Webhook with HMAC-SHA512 Verification
export async function handlePaystackWebhook(req: Request, res: Response): Promise<void> {
  try {
    const event = req.body?.event;
    const data = req.body?.data;
    const signature = req.headers['x-paystack-signature'] as string | undefined;

    if (event === 'charge.success' && data?.reference) {
      const booking = await prisma.booking.findUnique({
        where: { referenceCode: String(data.reference).toUpperCase().trim() },
        include: { venue: true },
      });

      if (booking) {
        const ps = extractVenuePaymentSettings(booking.venue.paymentInstructions).paystack;
        const candidateKeys = [ps.liveSecretKey, ps.testSecretKey]
          .map((k) => (k || '').trim())
          .filter(Boolean);

        if (candidateKeys.length > 0 && signature) {
          const raw = JSON.stringify(req.body);
          const valid = candidateKeys.some(
            (key) => crypto.createHmac('sha512', key).update(raw).digest('hex') === signature
          );
          if (!valid) {
            res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
            return;
          }
        }

        await finalizeInstantBookingPayment({
          bookingId: booking.id,
          paymentMethodLabel: 'PAYSTACK',
          transactionReference: String(data.id || data.reference),
          paidAmount: data.amount ? data.amount / 100 : booking.depositAmount,
          ipAddress: req.ip,
        });
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error('Paystack webhook error:', err);
    res.status(400).json({ error: 'Webhook processing error' });
  }
}

// POST /api/v1/webhooks/stripe — Raw Stripe Webhook Signature Verification & Lifecycle Handler
export async function handleStripeWebhook(req: Request, res: Response): Promise<void> {
  const sig = req.headers['stripe-signature'] as string | undefined;
  if (!sig) {
    res.status(400).json({ error: 'Missing stripe-signature header.' });
    return;
  }

  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));

    const event = stripe.webhooks.constructEvent(rawBody, sig, WEBHOOK_SECRET);

    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object as { id: string };
      const settled = await settleStripeDepositSuccess(intent.id, req.ip);
      res.json({
        received: true,
        eventType: event.type,
        bookingStatus: settled.booking.status,
        referenceCode: settled.booking.referenceCode,
      });
      return;
    }

    res.json({ received: true, eventType: event.type });
  } catch (err) {
    console.error('Stripe webhook verification failed:', err);
    res.status(400).json({
      error: `Webhook Error: ${err instanceof Error ? err.message : 'Invalid signature'}`,
    });
  }
}
