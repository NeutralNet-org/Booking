import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import zlib from 'zlib';
import path from 'path';
import dotenv from 'dotenv';
import { prisma } from './lib/prisma';
import { authRouter } from './routes/auth';
import { venueRouter } from './routes/venues';
import { serviceRouter } from './routes/services';
import { staffRouter } from './routes/staff';
import { bookingRouter, handleGetAvailability } from './routes/bookings';
import { paymentRouter, handleStripeWebhook, handlePaystackWebhook } from './routes/payments';
import { merchantBookingRouter } from './routes/merchantBookings';
import { aiRouter } from './routes/ai';
import { exportRouter } from './routes/export';
import { uploadRouter } from './routes/uploads';
import { xssSanitizerMiddleware, createRateLimiter } from './middleware/security';
import { requireAuth, requireRole } from './middleware/auth';
import {
  getActiveEmailProviderAsync,
  verifyEmailConnection,
  sendDiagnosticTestEmail,
} from './services/communicationService';
import {
  getPlatformDefaults,
  savePlatformDefaults,
  getPublicPlatformDefaults,
} from './services/platformDefaultsService';

dotenv.config();

export const app = express();
// Trust Render LB + cPanel same-origin api-proxy.php hops so req.ip reflects the real client IP
app.set('trust proxy', 2);

// Enterprise Helmet-equivalent HTTP Security Headers Middleware
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.removeHeader('X-Powered-By');
  next();
});

// Native Gzip Response Compression Middleware for JSON payloads
app.use((req: Request, res: Response, next: NextFunction) => {
  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (!acceptEncoding.includes('gzip') || req.path.startsWith('/uploads')) {
    next();
    return;
  }
  const originalJson = res.json.bind(res);
  res.json = (body: unknown): Response => {
    const jsonString = JSON.stringify(body);
    if (jsonString.length < 1024) {
      return originalJson(body);
    }
    const compressed = zlib.gzipSync(Buffer.from(jsonString, 'utf-8'));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    return res.send(compressed);
  };
  next();
});

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

// Raw body parser for Stripe Webhook signature verification MUST precede express.json()
app.post(
  '/api/v1/webhooks/stripe',
  express.raw({ type: 'application/json' }),
  handleStripeWebhook
);

app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(xssSanitizerMiddleware);

// Universal Multi-Venue Paystack Webhook
app.post('/api/v1/webhooks/paystack', handlePaystackWebhook);

const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'auth',
});

const paymentRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'payment',
});

// Static fallback for local uploads
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

// Health & System Diagnostics endpoints
app.get('/api/v1/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      platform: 'Have Your Business Online™ – Enterprise BWC',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      error: err instanceof Error ? err.message : 'Unknown error',
    });
  }
});

app.get('/api/v1/health/system', async (req: Request, res: Response) => {
  const start = Date.now();
  let dbStatus = 'CONNECTED';
  let dbLatencyMs = 0;
  try {
    const t0 = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - t0;
  } catch {
    dbStatus = 'DISCONNECTED';
  }
  const [activeEmail, platformDefaults] = await Promise.all([
    getActiveEmailProviderAsync(),
    getPlatformDefaults(),
  ]);
  const shouldVerifyEmail = req.query.verifyEmail === '1' || req.query.verifyEmail === 'true';
  const emailVerification = shouldVerifyEmail ? await verifyEmailConnection() : undefined;

  res.status(dbStatus === 'CONNECTED' ? 200 : 503).json({
    status: dbStatus === 'CONNECTED' ? 'HEALTHY' : 'DEGRADED',
    timestamp: new Date().toISOString(),
    service: 'Have Your Business Online™ — Booking Website Composer (BWC)',
    diagnostics: {
      database: { status: dbStatus, latencyMs: dbLatencyMs },
      mediaStorage: {
        provider: 'Cloudinary CDN (Auto WebP)',
        cloudName: process.env.CLOUDINARY_CLOUD_NAME || 'Not configured',
        folder: process.env.CLOUDINARY_FOLDER || 'haveyourbusinessonline_bookings',
        status:
          process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY
            ? 'CONNECTED'
            : 'LOCAL_FALLBACK',
      },
      aiConcierge: {
        provider: 'Google Gemini AI',
        configured: Boolean(process.env.GEMINI_API_KEY),
        status: process.env.GEMINI_API_KEY ? 'READY' : 'FALLBACK_MODE',
      },
      liveChatDefaults: {
        provider: 'Tawk.to Platform Fallback',
        enabled: Boolean(platformDefaults.tawkTo.enabled && platformDefaults.tawkTo.propertyId),
        propertyId: platformDefaults.tawkTo.propertyId ? 'CONFIGURED' : 'NOT_SET',
      },
      emailDelivery: {
        provider: activeEmail.label,
        host: activeEmail.host,
        port: activeEmail.port,
        user: activeEmail.user,
        senderName: activeEmail.senderName,
        status: activeEmail.configured ? 'CONFIGURED' : 'STANDBY',
        ...(emailVerification ? { verification: emailVerification } : {}),
      },
    },
    durationMs: Date.now() - start,
  });
});

// Plug & Play Platform Defaults (Brevo Email Relay + Tawk.to Live Chat Fallback)
app.get(
  '/api/v1/platform/defaults',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  async (_req: Request, res: Response) => {
    const defaults = await getPlatformDefaults(true);
    res.json({ defaults });
  }
);

app.put(
  '/api/v1/platform/defaults',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const updated = await savePlatformDefaults(req.body || {});
      res.json({ ok: true, defaults: updated });
    } catch (err) {
      console.error('Save platform defaults error:', err);
      res.status(500).json({ error: 'Failed to save platform defaults.' });
    }
  }
);

app.get('/api/v1/platform/defaults/public', requireAuth, async (_req: Request, res: Response) => {
  const defaults = await getPublicPlatformDefaults();
  res.json({ defaults });
});

app.post(
  '/api/v1/diagnostics/test-email',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MERCHANT'),
  async (req: Request, res: Response) => {
    const to =
      (typeof req.body?.to === 'string' && req.body.to.trim()) ||
      req.user?.email ||
      process.env.SMTP_USER ||
      '';
    if (!to || !to.includes('@')) {
      res.status(400).json({ ok: false, errorMessage: 'Please enter a valid email address.' });
      return;
    }
    const result = await sendDiagnosticTestEmail(to);
    res.json(result);
  }
);

// API v1 Routes
app.use('/api/v1/auth', authRateLimiter, authRouter);
app.use('/api/v1/venues', venueRouter);
app.get('/api/v1/venues/:venueId/availability', handleGetAvailability);
app.use('/api/v1/venues/:venueId', serviceRouter);
app.use('/api/v1/venues/:venueId/staff', staffRouter);
app.use('/api/v1/venues/:venueId', merchantBookingRouter);
app.use('/api/v1/venues/:venueId', exportRouter);
app.use('/api/v1/bookings', bookingRouter);
app.use('/api/v1/bookings', paymentRateLimiter, paymentRouter);
app.use('/api/v1/ai', aiRouter);
app.use('/api/v1/uploads', uploadRouter);

export default app;
