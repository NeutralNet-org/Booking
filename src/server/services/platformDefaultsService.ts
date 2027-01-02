import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import {
  DEFAULT_PAYMENT_GATEWAY_LOGOS,
  PlatformPaymentLogos,
} from '../../shared/paymentConfig';

export interface PlatformBrevoDefaults {
  enabled: boolean;
  emailName: string;
  fromEmail: string;
  apiKey: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
}

export interface PlatformTawkToDefaults {
  enabled: boolean;
  propertyId: string;
  widgetId: string;
}

export interface PlatformDefaultsConfig {
  brevo: PlatformBrevoDefaults;
  tawkTo: PlatformTawkToDefaults;
  paymentLogos: PlatformPaymentLogos;
  defaultAnnouncement: string;
  updatedAt?: string;
}

const CACHE_KEY = 'platform:defaults:v1';
const NEVER_EXPIRES = new Date('2099-12-31T23:59:59.000Z');

let memoryCache: { data: PlatformDefaultsConfig; fetchedAt: number } | null = null;
const MEMORY_TTL_MS = 30_000;

export function getEnvFallbackPlatformDefaults(): PlatformDefaultsConfig {
  return {
    brevo: {
      enabled: Boolean(
        process.env.BREVO_API_KEY?.trim() ||
          (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
      ),
      emailName: process.env.EMAIL_FROM_NAME || 'Have Your Business Online',
      fromEmail: process.env.SMTP_FROM || process.env.SMTP_USER || process.env.EMAIL_FROM || '',
      apiKey: process.env.BREVO_API_KEY?.trim() || '',
      smtpHost: process.env.SMTP_HOST || 'smtp-relay.brevo.com',
      smtpPort: Number(process.env.SMTP_PORT || 587),
      smtpUser: process.env.SMTP_USER || '',
      smtpPass: process.env.SMTP_PASS || '',
    },
    tawkTo: {
      enabled: Boolean(process.env.DEFAULT_TAWKTO_PROPERTY_ID?.trim()),
      propertyId: process.env.DEFAULT_TAWKTO_PROPERTY_ID?.trim() || '',
      widgetId: process.env.DEFAULT_TAWKTO_WIDGET_ID?.trim() || 'default',
    },
    paymentLogos: { ...DEFAULT_PAYMENT_GATEWAY_LOGOS },
    defaultAnnouncement: '',
  };
}

function mergePlatformDefaults(
  base: PlatformDefaultsConfig,
  stored?: Partial<PlatformDefaultsConfig> | null
): PlatformDefaultsConfig {
  if (!stored || typeof stored !== 'object') return base;
  const sBrevo = (stored.brevo || {}) as Partial<PlatformBrevoDefaults>;
  const sTawk = (stored.tawkTo || {}) as Partial<PlatformTawkToDefaults>;

  return {
    brevo: {
      enabled: typeof sBrevo.enabled === 'boolean' ? sBrevo.enabled : base.brevo.enabled,
      emailName: typeof sBrevo.emailName === 'string' && sBrevo.emailName.trim()
        ? sBrevo.emailName.trim()
        : base.brevo.emailName,
      fromEmail: typeof sBrevo.fromEmail === 'string' && sBrevo.fromEmail.trim()
        ? sBrevo.fromEmail.trim()
        : base.brevo.fromEmail,
      apiKey: typeof sBrevo.apiKey === 'string' && sBrevo.apiKey.trim()
        ? sBrevo.apiKey.trim()
        : base.brevo.apiKey,
      smtpHost: typeof sBrevo.smtpHost === 'string' && sBrevo.smtpHost.trim()
        ? sBrevo.smtpHost.trim()
        : base.brevo.smtpHost,
      smtpPort: Number(sBrevo.smtpPort) || base.brevo.smtpPort || 587,
      smtpUser: typeof sBrevo.smtpUser === 'string' ? sBrevo.smtpUser.trim() : base.brevo.smtpUser,
      smtpPass: typeof sBrevo.smtpPass === 'string' ? sBrevo.smtpPass : base.brevo.smtpPass,
    },
    tawkTo: {
      enabled: typeof sTawk.enabled === 'boolean' ? sTawk.enabled : base.tawkTo.enabled,
      propertyId: typeof sTawk.propertyId === 'string' ? sTawk.propertyId.trim() : base.tawkTo.propertyId,
      widgetId:
        typeof sTawk.widgetId === 'string' && sTawk.widgetId.trim()
          ? sTawk.widgetId.trim()
          : base.tawkTo.widgetId || 'default',
    },
    paymentLogos: {
      ...base.paymentLogos,
      ...(stored.paymentLogos && typeof stored.paymentLogos === 'object' ? stored.paymentLogos : {}),
    },
    defaultAnnouncement:
      typeof stored.defaultAnnouncement === 'string'
        ? stored.defaultAnnouncement
        : base.defaultAnnouncement,
    updatedAt: stored.updatedAt,
  };
}

export async function getPlatformDefaults(forceFresh = false): Promise<PlatformDefaultsConfig> {
  if (!forceFresh && memoryCache && Date.now() - memoryCache.fetchedAt < MEMORY_TTL_MS) {
    return memoryCache.data;
  }

  const fallback = getEnvFallbackPlatformDefaults();
  try {
    const row = await prisma.systemCache.findUnique({ where: { key: CACHE_KEY } });
    const merged = mergePlatformDefaults(
      fallback,
      (row?.value as Partial<PlatformDefaultsConfig>) || null
    );
    memoryCache = { data: merged, fetchedAt: Date.now() };
    return merged;
  } catch {
    return fallback;
  }
}

export async function savePlatformDefaults(
  patch: Partial<PlatformDefaultsConfig>
): Promise<PlatformDefaultsConfig> {
  const current = await getPlatformDefaults(true);
  const next: PlatformDefaultsConfig = {
    brevo: {
      ...current.brevo,
      ...(patch.brevo || {}),
      smtpPort: Number(patch.brevo?.smtpPort ?? current.brevo.smtpPort) || 587,
    },
    tawkTo: {
      ...current.tawkTo,
      ...(patch.tawkTo || {}),
      widgetId: (patch.tawkTo?.widgetId ?? current.tawkTo.widgetId)?.trim() || 'default',
    },
    paymentLogos: {
      ...current.paymentLogos,
      ...(patch.paymentLogos && typeof patch.paymentLogos === 'object' ? patch.paymentLogos : {}),
    },
    defaultAnnouncement:
      patch.defaultAnnouncement !== undefined
        ? patch.defaultAnnouncement
        : current.defaultAnnouncement,
    updatedAt: new Date().toISOString(),
  };

  await prisma.systemCache.upsert({
    where: { key: CACHE_KEY },
    update: {
      value: next as unknown as Prisma.InputJsonValue,
      expiresAt: NEVER_EXPIRES,
    },
    create: {
      key: CACHE_KEY,
      value: next as unknown as Prisma.InputJsonValue,
      expiresAt: NEVER_EXPIRES,
    },
  });

  memoryCache = { data: next, fetchedAt: Date.now() };
  return next;
}

/**
 * Safe public projection for storefronts & Venue Admins — NEVER leaks Brevo API keys or SMTP passwords.
 */
export async function getPublicPlatformDefaults(): Promise<{
  tawkTo: { enabled: boolean; propertyId: string; widgetId: string };
  paymentLogos: PlatformPaymentLogos;
  defaultAnnouncement: string;
  brevoConfigured: boolean;
  brevoSenderName: string;
}> {
  const cfg = await getPlatformDefaults();
  return {
    tawkTo: {
      enabled: Boolean(cfg.tawkTo.enabled && cfg.tawkTo.propertyId),
      propertyId: cfg.tawkTo.enabled ? cfg.tawkTo.propertyId : '',
      widgetId: cfg.tawkTo.widgetId || 'default',
    },
    paymentLogos: {
      ...DEFAULT_PAYMENT_GATEWAY_LOGOS,
      ...(cfg.paymentLogos || {}),
    },
    defaultAnnouncement: cfg.defaultAnnouncement || '',
    brevoConfigured: Boolean(
      (cfg.brevo.enabled && (cfg.brevo.apiKey || (cfg.brevo.smtpHost && cfg.brevo.smtpUser && cfg.brevo.smtpPass))) ||
        process.env.BREVO_API_KEY ||
        process.env.RESEND_API_KEY
    ),
    brevoSenderName: cfg.brevo.emailName || 'Have Your Business Online',
  };
}
