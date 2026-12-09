import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { prisma } from '../lib/prisma';
import { recordAuditLog } from '../lib/audit';
import { getPlatformDefaults, PlatformDefaultsConfig } from './platformDefaultsService';
import {
  formatVenueCurrency,
  getEffectiveVenueCurrency,
  getVenueThemeDefinition,
  resolveVenueThemeId,
} from '../../shared/venueThemes';

dotenv.config();

export interface CalendarInviteBooking {
  id: string;
  referenceCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  date: string;      // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  totalAmount: number;
  depositAmount: number;
  depositPaid: number;
  remainingBalance: number;
  venue: {
    id: string;
    name: string;
    slug?: string;
    address?: string | null;
    city?: string | null;
    country: string;
    currency: string;
    whatsappPhone: string;
    contactEmail?: string | null;
    logoUrl?: string | null;
    industryPack?: string;
    themeConfig?: any;
  };
  service: {
    name: string;
    durationMin: number;
  };
  staff: {
    name: string;
    roleTitle: string;
  };
}

function extractBareEmail(raw?: string): string {
  if (!raw || typeof raw !== 'string') return 'info.haveyourbusinessonline@gmail.com';
  const match = raw.match(/<([^>]+)>/);
  const candidate = (match ? match[1] : raw).trim();
  return candidate.includes('@') ? candidate : 'info.haveyourbusinessonline@gmail.com';
}

function sanitizeDisplayName(name?: string): string {
  return (name || 'Booking Studio').replace(/[\r\n"<>]/g, '').trim() || 'Booking Studio';
}

export function resolveEmailProviderFromConfig(defaults?: PlatformDefaultsConfig | null): {
  mode: 'brevo_api' | 'resend_api' | 'platform_smtp' | 'none';
  label: string;
  host: string;
  port: number;
  user: string | null;
  configured: boolean;
  apiKey?: string;
  senderName: string;
  senderEmail: string;
  smtpPass?: string;
} {
  const b = defaults?.brevo;
  const senderName = sanitizeDisplayName(b?.emailName || process.env.EMAIL_FROM_NAME || 'Have Your Business Online');
  const senderEmail = extractBareEmail(
    b?.fromEmail || b?.smtpUser || process.env.SMTP_FROM || process.env.SMTP_USER || process.env.EMAIL_FROM
  );

  // 1. SuperAdmin Plug & Play Brevo HTTPS API Key (or env BREVO_API_KEY)
  const brevoApiKey = (b?.enabled !== false && b?.apiKey?.trim()) || process.env.BREVO_API_KEY?.trim() || '';
  if (brevoApiKey) {
    return {
      mode: 'brevo_api',
      label: 'Brevo HTTPS API (Port 443)',
      host: 'api.brevo.com',
      port: 443,
      user: senderEmail,
      configured: true,
      apiKey: brevoApiKey,
      senderName,
      senderEmail,
    };
  }

  // 2. Resend HTTPS API (env fallback)
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    return {
      mode: 'resend_api',
      label: 'Resend HTTPS API (Port 443)',
      host: 'api.resend.com',
      port: 443,
      user: senderEmail,
      configured: true,
      apiKey: process.env.RESEND_API_KEY.trim(),
      senderName,
      senderEmail,
    };
  }

  // 3. SuperAdmin Plug & Play Brevo SMTP (or env SMTP_*)
  const smtpHost = (b?.enabled !== false && b?.smtpHost?.trim()) || process.env.SMTP_HOST || '';
  const smtpUser = (b?.enabled !== false && b?.smtpUser?.trim()) || process.env.SMTP_USER || '';
  const smtpPass = (b?.enabled !== false && b?.smtpPass) || process.env.SMTP_PASS || '';
  const smtpPort = Number((b?.enabled !== false && b?.smtpPort) || process.env.SMTP_PORT || 587);

  if (smtpHost && smtpUser && smtpPass) {
    return {
      mode: 'platform_smtp',
      label: 'Brevo / Nodemailer SMTP Relay',
      host: smtpHost,
      port: smtpPort,
      user: smtpUser,
      configured: true,
      senderName,
      senderEmail,
      smtpPass,
    };
  }

  return {
    mode: 'none',
    label: 'Standby (JSON Fallback)',
    host: smtpHost || 'Not set',
    port: smtpPort,
    user: smtpUser || null,
    configured: false,
    senderName,
    senderEmail,
  };
}

export async function getActiveEmailProviderAsync() {
  const defaults = await getPlatformDefaults();
  return resolveEmailProviderFromConfig(defaults);
}

export function getActiveEmailProvider(): {
  mode: 'brevo_api' | 'resend_api' | 'platform_smtp' | 'none';
  label: string;
  host: string;
  port: number;
  user: string | null;
  configured: boolean;
} {
  return resolveEmailProviderFromConfig(null);
}

export async function verifyEmailConnection(): Promise<{
  ok: boolean;
  provider: string;
  host: string;
  port: number;
  user: string | null;
  hasCredentials: boolean;
  latencyMs: number;
  errorCode?: string;
  errorMessage?: string;
}> {
  const start = Date.now();
  const active = await getActiveEmailProviderAsync();

  if (active.mode === 'brevo_api') {
    try {
      const res = await fetch('https://api.brevo.com/v3/account', {
        headers: {
          'api-key': active.apiKey!,
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        const body = await res.text();
        return {
          ok: false,
          provider: active.label,
          host: active.host,
          port: active.port,
          user: active.user,
          hasCredentials: true,
          latencyMs: Date.now() - start,
          errorCode: `HTTP_${res.status}`,
          errorMessage: body.slice(0, 200),
        };
      }
      return {
        ok: true,
        provider: active.label,
        host: active.host,
        port: active.port,
        user: active.user,
        hasCredentials: true,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: active.label,
        host: active.host,
        port: active.port,
        user: active.user,
        hasCredentials: true,
        latencyMs: Date.now() - start,
        errorCode: err?.code || 'BREVO_ERROR',
        errorMessage: err?.message || 'Brevo verification failed',
      };
    }
  }

  if (active.mode === 'resend_api') {
    try {
      const res = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${active.apiKey!}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        const body = await res.text();
        return {
          ok: false,
          provider: active.label,
          host: active.host,
          port: active.port,
          user: active.user,
          hasCredentials: true,
          latencyMs: Date.now() - start,
          errorCode: `HTTP_${res.status}`,
          errorMessage: body.slice(0, 200),
        };
      }
      return {
        ok: true,
        provider: active.label,
        host: active.host,
        port: active.port,
        user: active.user,
        hasCredentials: true,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: active.label,
        host: active.host,
        port: active.port,
        user: active.user,
        hasCredentials: true,
        latencyMs: Date.now() - start,
        errorCode: err?.code || 'RESEND_ERROR',
        errorMessage: err?.message || 'Resend verification failed',
      };
    }
  }

  if (active.mode === 'platform_smtp') {
    try {
      const port = active.port;
      const transport = nodemailer.createTransport({
        host: active.host,
        port,
        secure: port === 465,
        family: 4,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 12000,
        auth: {
          user: active.user,
          pass: active.smtpPass,
        },
      } as any);
      await transport.verify();
      return {
        ok: true,
        provider: active.label,
        host: active.host,
        port: active.port,
        user: active.user,
        hasCredentials: true,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: active.label,
        host: active.host,
        port: active.port,
        user: active.user,
        hasCredentials: Boolean(active.smtpPass),
        latencyMs: Date.now() - start,
        errorCode: err?.code || 'SMTP_ERROR',
        errorMessage: err?.message || 'SMTP verification failed',
      };
    }
  }

  return {
    ok: false,
    provider: active.label,
    host: active.host,
    port: active.port,
    user: active.user,
    hasCredentials: false,
    latencyMs: Date.now() - start,
    errorCode: 'EMAIL_UNCONFIGURED',
    errorMessage: 'Configure Platform Default Brevo API Key in SuperAdmin Status / Platform Defaults (or Render env vars).',
  };
}

function formatIcsDateTime(dateStr: string, timeStr: string): string {
  const cleanDate = dateStr.replace(/-/g, '');
  const cleanTime = timeStr.replace(/:/g, '') + '00';
  return `${cleanDate}T${cleanTime}Z`;
}

/**
 * Dynamically generates an RFC 5545 compliant .ics iCalendar invite string
 * compatible with Google Calendar, Apple Calendar, and Microsoft Outlook.
 */
export function generateIcsCalendarInvite(booking: CalendarInviteBooking): string {
  const dtStart = formatIcsDateTime(booking.date, booking.startTime);
  const dtEnd = formatIcsDateTime(booking.date, booking.endTime);
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const location = [booking.venue.address, booking.venue.city, booking.venue.country]
    .filter(Boolean)
    .join(', ');
  const effCurrency = getEffectiveVenueCurrency(booking.venue);

  const summary = `${booking.service.name} at ${booking.venue.name} (${booking.referenceCode})`;
  const description = [
    `Booking Reference: ${booking.referenceCode}`,
    `Client: ${booking.customerName}`,
    `Service: ${booking.service.name} (${booking.service.durationMin} mins)`,
    `Specialist: ${booking.staff.name} (${booking.staff.roleTitle})`,
    `Total Service Price: ${formatVenueCurrency(booking.totalAmount, effCurrency)}`,
    `Deposit Paid: ${formatVenueCurrency(booking.depositPaid, effCurrency)}`,
    `Balance Due on Arrival: ${formatVenueCurrency(booking.remainingBalance, effCurrency)}`,
  ].join('\\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Have Your Business Online//Enterprise BWC//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${booking.referenceCode}@haveyourshop.online`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${location}`,
    `ORGANIZER;CN="${sanitizeDisplayName(booking.venue.name)}":mailto:${booking.venue.contactEmail || extractBareEmail(process.env.SMTP_USER || process.env.EMAIL_FROM)}`,
    `ATTENDEE;CN="${sanitizeDisplayName(booking.customerName)}";RSVP=TRUE:mailto:${booking.customerEmail}`,
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

/**
 * Generates pre-populated WhatsApp Conversational Booking & Confirmation deep links.
 */
export function generateWhatsAppBookingLinks(booking: CalendarInviteBooking) {
  const cleanVenuePhone = (booking.venue.whatsappPhone || '+254700000000').replace(/[^0-9]/g, '');
  const cleanCustomerPhone = (booking.customerPhone || '').replace(/[^0-9]/g, '');
  const effCurrency = getEffectiveVenueCurrency(booking.venue);

  const customerToVenueText = `Hi ${booking.venue.name}! I'm inquiring about my appointment ${booking.referenceCode} (${booking.service.name} with ${booking.staff.name} on ${booking.date} at ${booking.startTime}).`;
  const merchantToCustomerText = `Hi ${booking.customerName}! Your appointment at ${booking.venue.name} is CONFIRMED.\n• Ref: ${booking.referenceCode}\n• Service: ${booking.service.name}\n• Specialist: ${booking.staff.name}\n• Date & Time: ${booking.date} at ${booking.startTime}\n• Deposit Paid: ${formatVenueCurrency(booking.depositPaid, effCurrency)}\n• Balance Due on Arrival: ${formatVenueCurrency(booking.remainingBalance, effCurrency)}`;

  return {
    customerInquiryUrl: `https://wa.me/${cleanVenuePhone}?text=${encodeURIComponent(customerToVenueText)}`,
    merchantConfirmationUrl: `https://wa.me/${cleanCustomerPhone}?text=${encodeURIComponent(merchantToCustomerText)}`,
    customerToVenueText,
    merchantToCustomerText,
  };
}

async function dispatchBrandedEmail(params: {
  venue?: any;
  to: string;
  subject: string;
  html: string;
  icsFilename?: string;
  icsContent?: string;
  referenceCode?: string;
}): Promise<{ provider: string; messageId: string }> {
  const venue = params.venue;
  const emailCfg = venue?.themeConfig?.emailSettings || {};
  const displayName = sanitizeDisplayName(emailCfg.fromName || venue?.name || 'Have Your Business Online');
  const replyTo =
    [emailCfg.replyToEmail, emailCfg.fromEmail, venue?.contactEmail].find(
      (v) => typeof v === 'string' && v.includes('@')
    ) || undefined;

  const headers: Record<string, string> = {};
  if (venue?.id) headers['X-Venue-ID'] = String(venue.id);
  if (venue?.slug) headers['X-Venue-Slug'] = String(venue.slug);
  if (params.referenceCode) headers['X-Booking-Ref'] = String(params.referenceCode);

  const icsBase64 = params.icsContent
    ? Buffer.from(params.icsContent, 'utf-8').toString('base64')
    : undefined;

  // 1. Optional Custom Merchant SMTP (when explicitly configured for this venue)
  if (emailCfg.enabled === true && emailCfg.smtpHost && emailCfg.smtpUser) {
    try {
      const port = Number(emailCfg.smtpPort) || 465;
      const customTransport = nodemailer.createTransport({
        host: emailCfg.smtpHost,
        port,
        secure: port === 465,
        family: 4,
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
        auth: { user: emailCfg.smtpUser, pass: emailCfg.smtpPass },
      } as any);
      const fromEmail = extractBareEmail(emailCfg.fromEmail || emailCfg.smtpUser);
      const info = await customTransport.sendMail({
        from: `"${displayName}" <${fromEmail}>`,
        replyTo: replyTo || fromEmail,
        to: params.to,
        subject: params.subject,
        html: params.html,
        headers,
        ...(params.icsContent && params.icsFilename
          ? {
              icalEvent: { filename: params.icsFilename, method: 'request', content: params.icsContent },
              attachments: [
                {
                  filename: params.icsFilename,
                  content: params.icsContent,
                  contentType: 'text/calendar; charset=utf-8; method=REQUEST',
                },
              ],
            }
          : {}),
      });
      return { provider: 'custom-smtp', messageId: info.messageId || `custom-${Date.now()}` };
    } catch (err) {
      console.warn('[CommunicationService] Custom venue SMTP failed, falling back to platform relay:', err);
    }
  }

  const active = await getActiveEmailProviderAsync();
  const effectiveSenderName = sanitizeDisplayName(emailCfg.fromName || venue?.name || active.senderName);
  const platformSenderEmail = active.senderEmail;

  // 2. Brevo HTTPS API (Port 443 — works reliably on Render Free Tier + preserves .ics attachments!)
  if (active.mode === 'brevo_api' && active.apiKey) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': active.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: effectiveSenderName, email: platformSenderEmail },
        to: [{ email: params.to }],
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        subject: params.subject,
        htmlContent: params.html,
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        ...(icsBase64 && params.icsFilename
          ? { attachment: [{ name: params.icsFilename, content: icsBase64 }] }
          : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Brevo API error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const json = (await res.json()) as { messageId?: string };
    return { provider: 'brevo-https', messageId: json.messageId || `brevo-${Date.now()}` };
  }

  // 3. Resend HTTPS API (Port 443 — preserves .ics attachments!)
  if (active.mode === 'resend_api' && active.apiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${active.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `"${effectiveSenderName}" <${platformSenderEmail}>`,
        to: [params.to],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: params.subject,
        html: params.html,
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        ...(icsBase64 && params.icsFilename
          ? { attachments: [{ filename: params.icsFilename, content: icsBase64 }] }
          : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend API error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const json = (await res.json()) as { id?: string };
    return { provider: 'resend-https', messageId: json.id || `resend-${Date.now()}` };
  }

  // 4. Platform Nodemailer SMTP (Plug & Play Brevo SMTP or Env SMTP, IPv4 forced)
  const mailOptions = {
    from: `"${effectiveSenderName}" <${platformSenderEmail}>`,
    replyTo,
    to: params.to,
    subject: params.subject,
    html: params.html,
    headers,
    ...(params.icsContent && params.icsFilename
      ? {
          icalEvent: { filename: params.icsFilename, method: 'request', content: params.icsContent },
          attachments: [
            {
              filename: params.icsFilename,
              content: params.icsContent,
              contentType: 'text/calendar; charset=utf-8; method=REQUEST',
            },
          ],
        }
      : {}),
  };

  if (active.mode === 'platform_smtp') {
    try {
      const port = active.port;
      const smtpTransport = nodemailer.createTransport({
        host: active.host,
        port,
        secure: port === 465,
        family: 4,
        auth: {
          user: active.user,
          pass: active.smtpPass,
        },
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 7000,
      } as any);
      const info = await smtpTransport.sendMail(mailOptions);
      return { provider: 'smtp', messageId: info.messageId || `smtp-${Date.now()}` };
    } catch {
      // Fall through to JSON transport fallback so booking flow & tests never crash
    }
  }

  const jsonTransport = nodemailer.createTransport({ jsonTransport: true });
  const info = await jsonTransport.sendMail(mailOptions);
  return {
    provider: 'json-transport',
    messageId: info.messageId || `bwc-${params.referenceCode || Date.now()}@local`,
  };
}

/**
 * Live diagnostic test email for Super Admin / Merchant verification
 */
export async function sendDiagnosticTestEmail(toEmail: string): Promise<{
  ok: boolean;
  provider: string;
  to: string;
  messageId?: string;
  latencyMs: number;
  errorMessage?: string;
}> {
  const start = Date.now();
  const active = await getActiveEmailProviderAsync();
  try {
    const res = await dispatchBrandedEmail({
      to: toEmail,
      subject: 'HYBO Booking Composer — Live Email Delivery Verified ✓',
      html: `
        <div style="font-family: Inter, Arial, sans-serif; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 14px;">
          <h2 style="color: #10b981; margin: 0 0 8px;">Booking Email Delivery Confirmed ✓</h2>
          <p style="font-size: 13px; color: #cbd5e1; margin: 0 0 10px;">
            Your Booking Composer backend successfully dispatched this live email via <strong>${active.label}</strong>.
          </p>
          <p style="font-size: 11px; color: #64748b; margin: 0;">Sent at ${new Date().toISOString()}</p>
        </div>
      `,
    });
    if (res.provider === 'json-transport') {
      return {
        ok: false,
        provider: res.provider,
        to: toEmail,
        latencyMs: Date.now() - start,
        errorMessage:
          'Fell back to local JSON transport because SMTP port was blocked/unreachable. Set BREVO_API_KEY or RESEND_API_KEY in Render environment variables.',
      };
    }
    return {
      ok: true,
      provider: res.provider,
      to: toEmail,
      messageId: res.messageId,
      latencyMs: Date.now() - start,
    };
  } catch (err: any) {
    return {
      ok: false,
      provider: active.label,
      to: toEmail,
      latencyMs: Date.now() - start,
      errorMessage: err?.message || 'Failed to dispatch test email',
    };
  }
}

/**
 * Sends a venue-branded HTML confirmation email with an attached .ics calendar file
 * via Brevo/Resend HTTPS API, custom venue SMTP, or Nodemailer SMTP fallback.
 */
export async function sendBookingConfirmationEmail(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      venue: true,
      service: true,
      staff: true,
    },
  });

  if (!booking) {
    throw new Error('Booking not found for email notification');
  }

  const icsContent = generateIcsCalendarInvite(booking);
  const whatsappLinks = generateWhatsAppBookingLinks(booking);
  const theme = getVenueThemeDefinition(resolveVenueThemeId(booking.venue));
  const effCurrency = getEffectiveVenueCurrency(booking.venue);

  const htmlBody = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; overflow: hidden; border: 1px solid #1e293b;">
      <div style="background: linear-gradient(135deg, ${theme.emailAccent.primary}, ${theme.emailAccent.secondary}); padding: 24px 28px; text-align: center;">
        <p style="color: rgba(255,255,255,0.85); font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 6px;">
          ${booking.venue.name} • Appointment Confirmation
        </p>
        <h1 style="margin: 0; font-size: 22px; color: #ffffff;">
          Your Appointment is Confirmed
        </h1>
      </div>
      <div style="padding: 28px;">
        <p style="color: #cbd5e1; font-size: 14px; line-height: 1.6; margin-top: 0;">
          Hi ${booking.customerName}, your booking at <strong>${booking.venue.name}</strong> is locked in. A calendar invitation (<strong>.ics</strong>) is attached to this email.
        </p>
        <div style="background: #1e293b; padding: 20px; border-radius: 12px; margin: 20px 0; font-size: 14px;">
          <p style="margin: 4px 0;"><strong>Booking Reference:</strong> <span style="font-family: monospace;">${booking.referenceCode}</span></p>
          <p style="margin: 4px 0;"><strong>Service:</strong> ${booking.service.name} (${booking.service.durationMin} mins)</p>
          <p style="margin: 4px 0;"><strong>Provider:</strong> ${booking.staff.name} (${booking.staff.roleTitle})</p>
          <p style="margin: 4px 0;"><strong>Date &amp; Time:</strong> ${booking.date} (${booking.startTime} – ${booking.endTime})</p>
          <hr style="border: 0; border-top: 1px solid #334155; margin: 12px 0;" />
          <p style="margin: 4px 0;"><strong>Total Service Price:</strong> ${formatVenueCurrency(booking.totalAmount, effCurrency)}</p>
          <p style="margin: 4px 0; color: #34d399;"><strong>Deposit Paid:</strong> ${formatVenueCurrency(booking.depositPaid, effCurrency)}</p>
          <p style="margin: 4px 0; color: #fbbf24;"><strong>Remaining Balance Due on Arrival:</strong> ${formatVenueCurrency(booking.remainingBalance, effCurrency)}</p>
        </div>
        <p style="font-size: 13px; color: #94a3b8; margin-bottom: 0;">
          Need to view your receipt or reschedule? Visit your self-service portal with Reference <strong>${booking.referenceCode}</strong> or message us on <a href="${whatsappLinks.customerInquiryUrl}" style="color: #34d399;">WhatsApp</a>. Reply directly to this email to reach ${booking.venue.name}.
        </p>
      </div>
    </div>
  `;

  let deliveryProvider = 'json-transport';
  let messageId = '';

  try {
    const dispatched = await dispatchBrandedEmail({
      venue: booking.venue,
      to: booking.customerEmail,
      subject: `[${booking.venue.name}] Booking Confirmed: ${booking.service.name} (${booking.referenceCode})`,
      html: htmlBody,
      icsFilename: `appointment-${booking.referenceCode}.ics`,
      icsContent,
      referenceCode: booking.referenceCode,
    });
    deliveryProvider = dispatched.provider;
    messageId = dispatched.messageId;
  } catch (err) {
    console.warn('[CommunicationService] Email dispatch error, using JSON fallback:', err);
    deliveryProvider = 'json-transport';
    messageId = `bwc-${booking.referenceCode}@local`;
  }

  await recordAuditLog({
    venueId: booking.venueId,
    action: 'CONFIRMATION_EMAIL_DISPATCHED',
    entityType: 'Booking',
    entityId: booking.id,
    metadata: {
      referenceCode: booking.referenceCode,
      recipient: booking.customerEmail,
      deliveryProvider,
      messageId,
    },
  });

  return {
    sent: true,
    deliveryProvider,
    messageId,
    recipient: booking.customerEmail,
    icsContent,
    whatsappLinks,
  };
}

/**
 * Instant Admin Alert (Brevo Email + WhatsApp deep link) dispatched the moment
 * a client uploads a manual Proof of Payment screenshot + Transaction Reference.
 */
export async function sendAdminBookingProofAlert(params: {
  booking: any;
  payment: any;
  proofReceiptUrl?: string | null;
  transactionReference: string;
  paymentMethodLabel: string;
}): Promise<{
  sent: boolean;
  recipient: string | null;
  deliveryProvider?: string;
  adminWhatsAppAlertUrl: string;
}> {
  const { booking, payment, proofReceiptUrl, transactionReference, paymentMethodLabel } = params;
  const venue = booking.venue;
  const effCurrency = getEffectiveVenueCurrency(venue);
  const amountText = formatVenueCurrency(payment.amount ?? booking.depositAmount, effCurrency);
  const appUrl = (process.env.APP_URL || 'https://www.haveyourbusiness.online').replace(/\/+$/, '');
  const reviewQueueUrl = `${appUrl}/admin/bookings`;

  const cleanVenueWa = (venue?.whatsappPhone || '+254700000000').replace(/[^0-9]/g, '');
  const cleanClientWa = (booking.customerPhone || '').replace(/[^0-9]/g, '');
  const adminWhatsAppAlertUrl = `https://wa.me/${cleanVenueWa}?text=${encodeURIComponent(
    `🔔 New Manual Payment Proof Uploaded!\nVenue: ${venue.name}\nRef: ${booking.referenceCode}\nClient: ${booking.customerName}\nService: ${booking.service?.name}\nAmount: ${amountText}\nMethod: ${paymentMethodLabel}\nTx Ref: ${transactionReference}\nReview now: ${reviewQueueUrl}`
  )}`;
  const clientReplyWaUrl = cleanClientWa
    ? `https://wa.me/${cleanClientWa}?text=${encodeURIComponent(
        `Hi ${booking.customerName}, we received your payment proof (${transactionReference}) for ${booking.service?.name} at ${venue.name}.`
      )}`
    : null;

  const owner = venue?.ownerId
    ? await prisma.user.findUnique({ where: { id: venue.ownerId }, select: { email: true } }).catch(() => null)
    : null;
  const active = await getActiveEmailProviderAsync();
  const recipient =
    [venue?.contactEmail, owner?.email, active.senderEmail].find(
      (e) => typeof e === 'string' && e.includes('@')
    ) || null;

  if (!recipient) {
    return { sent: false, recipient: null, adminWhatsAppAlertUrl };
  }

  const theme = getVenueThemeDefinition(resolveVenueThemeId(venue));
  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; overflow: hidden; border: 1px solid #1e293b;">
      <div style="background: linear-gradient(135deg, ${theme.emailAccent.primary}, ${theme.emailAccent.secondary}); padding: 22px 26px; text-align: center;">
        <p style="color: rgba(255,255,255,0.9); font-size: 11px; text-transform: uppercase; letter-spacing: 1.4px; margin: 0 0 6px;">
          ${venue.name} • Instant Payment Proof Alert
        </p>
        <h1 style="margin: 0; font-size: 20px; color: #ffffff;">
          Action Needed: Approve Manual Proof (${amountText})
        </h1>
      </div>
      <div style="padding: 24px; font-size: 13px; color: #cbd5e1;">
        <p style="margin-top: 0;">
          <strong>${booking.customerName}</strong> just uploaded a proof of payment for <strong>${booking.service?.name || 'Appointment'}</strong>.
        </p>
        <div style="background: #1e293b; padding: 16px; border-radius: 12px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Booking Ref:</strong> <span style="font-family: monospace; color: #ffffff;">${booking.referenceCode}</span></p>
          <p style="margin: 4px 0;"><strong>Client:</strong> ${booking.customerName} (${booking.customerEmail} • ${booking.customerPhone})</p>
          <p style="margin: 4px 0;"><strong>Appointment:</strong> ${booking.service?.name} on ${booking.date} at ${booking.startTime}</p>
          <p style="margin: 4px 0;"><strong>Payment Channel:</strong> ${paymentMethodLabel}</p>
          <p style="margin: 4px 0;"><strong>Transaction ID / Ref:</strong> <span style="font-family: monospace; color: #fbbf24;">${transactionReference}</span></p>
          <p style="margin: 4px 0;"><strong>Amount Claimed:</strong> <span style="font-family: monospace; color: #34d399; font-weight: bold;">${amountText}</span></p>
        </div>
        ${
          proofReceiptUrl
            ? `<div style="margin: 16px 0; text-align: center;">
                 <a href="${proofReceiptUrl}" target="_blank" style="display: inline-block; text-decoration: none;">
                   <img src="${proofReceiptUrl}" alt="Payment Proof Screenshot" style="max-width: 100%; max-height: 280px; border-radius: 10px; border: 1px solid #334155;" />
                 </a>
                 <p style="margin: 6px 0 0; font-size: 11px;"><a href="${proofReceiptUrl}" style="color: #38bdf8;">Open Full Screenshot</a></p>
               </div>`
            : ''
        }
        <div style="text-align: center; margin: 22px 0 12px;">
          <a href="${reviewQueueUrl}" style="background: #10b981; color: #020617; padding: 12px 22px; text-decoration: none; border-radius: 10px; font-weight: bold; display: inline-block; margin: 4px;">
            Review &amp; Approve in Admin →
          </a>
          ${
            clientReplyWaUrl
              ? `<a href="${clientReplyWaUrl}" style="background: #1e293b; color: #34d399; border: 1px solid #10b981; padding: 11px 18px; text-decoration: none; border-radius: 10px; font-weight: bold; display: inline-block; margin: 4px;">
                   WhatsApp Client
                 </a>`
              : ''
          }
        </div>
      </div>
    </div>
  `;

  try {
    const res = await dispatchBrandedEmail({
      venue,
      to: recipient,
      subject: `[ACTION REQUIRED] Proof of Payment (${amountText}) — ${booking.referenceCode} • Ref: ${transactionReference}`,
      html,
      referenceCode: booking.referenceCode,
    });
    return {
      sent: res.provider !== 'json-transport',
      recipient,
      deliveryProvider: res.provider,
      adminWhatsAppAlertUrl,
    };
  } catch (err) {
    console.warn('[CommunicationService] Admin proof alert failed:', err);
    return { sent: false, recipient, adminWhatsAppAlertUrl };
  }
}
