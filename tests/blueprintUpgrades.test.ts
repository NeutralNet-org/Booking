import { describe, it, expect, vi } from 'vitest';
import {
  VENUE_THEMES,
  applyVenueServiceOrder,
  buildVenuePitchMessage,
  extractVenueExperienceConfig,
  formatVenueCurrency,
  getEffectiveVenueCurrency,
  normalizeCurrencyCode,
  resolveGoogleMapsEmbed,
  resolveVenueThemeId,
} from '../src/shared/venueThemes';
import {
  DEFAULT_CARD_NETWORK_BADGES,
  DEFAULT_DIRECT_CHANNEL_LOGOS,
  DEFAULT_PAYMENT_GATEWAY_LOGOS,
  extractVenuePaymentSettings,
  getAvailableVenueGateways,
  normalizeKenyanMpesaPhone,
  resolveActiveVenuePaystackSecret,
  resolveDirectChannelLogo,
  resolvePaymentGatewayBadges,
  resolvePaymentGatewayLogo,
  sanitizeVenueForPublic,
} from '../src/shared/paymentConfig';
import {
  generateIcsCalendarInvite,
  resolveEmailProviderFromConfig,
  sendAdminBookingProofAlert,
} from '../src/server/services/communicationService';

describe('Booking-Composer Enterprise Redesign & Decoupling', () => {
  it('provides 9 curated themes (replacing plain B&W ivory-editorial with champagne-ivory)', () => {
    expect(VENUE_THEMES).toHaveLength(9);
    expect(VENUE_THEMES.some((t) => t.id === 'blush-ivory')).toBe(true);
    expect(VENUE_THEMES.some((t) => t.id === 'rose-blush')).toBe(true);
    expect(VENUE_THEMES.some((t) => t.id === 'champagne-ivory')).toBe(true);
    expect(VENUE_THEMES.some((t) => (t.id as string) === 'ivory-editorial')).toBe(false);
    // Legacy migration safety
    expect(resolveVenueThemeId({ themeConfig: { themeId: 'ivory-editorial' } })).toBe('champagne-ivory');
    expect(resolveVenueThemeId({ themeConfig: { themeId: 'royal-gold' } })).toBe('royal-gold');
  });

  it('supports extended international & African currencies plus custom type-in currency codes via themeConfig.operatingCurrency', () => {
    expect(getEffectiveVenueCurrency({ currency: 'USD', themeConfig: { operatingCurrency: 'KES' } })).toBe('KES');
    expect(getEffectiveVenueCurrency({ currency: 'USD', themeConfig: { operatingCurrency: ' rwf ' } })).toBe('RWF');
    expect(getEffectiveVenueCurrency({ currency: 'USD', themeConfig: { operatingCurrency: 'aed!' } })).toBe('AED');
    expect(normalizeCurrencyCode(' jpy-1 ')).toBe('JPY1');
    expect(formatVenueCurrency(3500, 'KES')).toBe('KSh 3,500');
    expect(formatVenueCurrency(49.5, 'GBP')).toBe('£49.50');
    expect(formatVenueCurrency(15000, 'NGN')).toBe('₦15,000');
    expect(formatVenueCurrency(250, 'AED')).toBe('AED 250.00');
  });

  it('resolves configurable open-source payment gateway logos, card badges, and direct transfer logos with proper precedence', () => {
    // Falls back to built-in open-source defaults
    expect(resolvePaymentGatewayLogo('PAYPAL', null, null)).toBe(DEFAULT_PAYMENT_GATEWAY_LOGOS.PAYPAL);
    expect(resolvePaymentGatewayLogo('STRIPE', null, null)).toBe(DEFAULT_PAYMENT_GATEWAY_LOGOS.STRIPE);
    expect(resolvePaymentGatewayLogo('PAYSTACK', null, null)).toBe(DEFAULT_PAYMENT_GATEWAY_LOGOS.PAYSTACK);
    expect(resolvePaymentGatewayLogo('MPESA', null, null)).toBe(DEFAULT_PAYMENT_GATEWAY_LOGOS.MPESA);

    // Platform default overrides built-in default
    const platformLogos = { PAYPAL: 'https://cdn.example.com/platform-paypal.svg' };
    expect(resolvePaymentGatewayLogo('PAYPAL', null, platformLogos)).toBe('https://cdn.example.com/platform-paypal.svg');

    // Venue override takes highest priority and survives sanitizeVenueForPublic
    const rawVenue = {
      paymentInstructions: {
        paymentSettings: {
          paypal: {
            enabled: true,
            testMode: true,
            clientId: 'pub-id',
            secret: 'super-secret-paypal',
            logoUrl: 'https://cdn.example.com/venue-paypal.svg',
          },
          stripe: {
            enabled: true,
            testMode: true,
            secretKey: 'sk_test_secret',
            cardBadges: [DEFAULT_CARD_NETWORK_BADGES.visa.url],
          },
        },
      },
    };
    const safe = sanitizeVenueForPublic(rawVenue);
    const safeSettings = extractVenuePaymentSettings(safe.paymentInstructions);
    expect((safe.paymentInstructions.paymentSettings as any).paypal.secret).toBeUndefined();
    expect(safeSettings.paypal.logoUrl).toBe('https://cdn.example.com/venue-paypal.svg');
    expect(resolvePaymentGatewayLogo('PAYPAL', safeSettings, platformLogos)).toBe('https://cdn.example.com/venue-paypal.svg');
    expect(resolvePaymentGatewayBadges('STRIPE', safeSettings)).toEqual([DEFAULT_CARD_NETWORK_BADGES.visa.url]);
    expect(resolvePaymentGatewayBadges('PAYSTACK', safeSettings).length).toBeGreaterThanOrEqual(2);

    // Direct transfer channel logos
    expect(resolveDirectChannelLogo({ id: 'venmo' })).toBe(DEFAULT_DIRECT_CHANNEL_LOGOS.venmo);
    expect(resolveDirectChannelLogo({ id: 'venmo', logoUrl: 'https://cdn.example.com/custom-venmo.png' })).toBe(
      'https://cdn.example.com/custom-venmo.png'
    );
  });

  it('reorders services strictly by dragged serviceOrder', () => {
    const services = [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }];
    expect(applyVenueServiceOrder(services, ['s3', 's1']).map((s) => s.id)).toEqual([
      's3',
      's1',
      's2',
      's4',
    ]);
  });

  it('strips admin vault credentials, gateway secrets & SMTP passwords and respects allowedPaymentGateways', () => {
    const rawVenue = {
      id: 'v1',
      name: 'Crown Barbers',
      themeConfig: {
        themeId: 'royal-gold',
        initialAdminCredentials: {
          email: 'admin@crown.haveyourbusiness.online',
          defaultPassword: 'SecretMerchantPassword!',
        },
        emailSettings: { enabled: true, smtpPass: 'super-secret-smtp', fromName: 'Crown Barbers' },
      },
      paymentInstructions: {
        paymentSettings: {
          paystack: {
            enabled: true,
            testMode: false,
            livePublicKey: 'pk_live_123',
            liveSecretKey: 'sk_live_secret_999',
            testPublicKey: 'pk_test_123',
            testSecretKey: 'sk_test_secret_111',
          },
          stripe: { enabled: true, testMode: true, secretKey: 'sk_stripe_secret' },
          proofOfPayment: { enabled: true, channels: [] },
        },
      },
    };

    const active = resolveActiveVenuePaystackSecret(rawVenue.paymentInstructions);
    expect(active.isLive).toBe(true);
    expect(active.secretKey).toBe('sk_live_secret_999');

    const safe: any = sanitizeVenueForPublic(rawVenue);
    expect(safe.themeConfig.initialAdminCredentials).toBeUndefined();
    expect(safe.paymentInstructions.paymentSettings.paystack.liveSecretKey).toBeUndefined();
    expect(safe.paymentInstructions.paymentSettings.paystack.testSecretKey).toBeUndefined();
    expect(safe.paymentInstructions.paymentSettings.paystack.isConfigured).toBe(true);
    expect(safe.paymentInstructions.paymentSettings.stripe.secretKey).toBeUndefined();
    expect(safe.themeConfig.emailSettings.smtpPass).toBeUndefined();

    // Respects SuperAdmin allowedPaymentGateways filter
    expect(getAvailableVenueGateways(safe.paymentInstructions, 25, ['PAYSTACK'])).toEqual(['PAYSTACK']);
    expect(getAvailableVenueGateways(safe.paymentInstructions, 0)).toEqual(['PAY_AT_VENUE']);
  });

  it('normalizes Kenyan M-Pesa phone formats cleanly', () => {
    expect(normalizeKenyanMpesaPhone('0712 345 678')).toMatchObject({
      isValid: true,
      normalized: '254712345678',
      display: '+254712345678',
    });
    expect(normalizeKenyanMpesaPhone('12345').isValid).toBe(false);
  });

  it('resolves Google Maps embed URLs and personalized pitch outreach messages cleanly', () => {
    const map = resolveGoogleMapsEmbed('', ['Westlands Square', 'Nairobi', 'Kenya']);
    expect(map?.embedUrl).toContain('output=embed');
    expect(map?.openUrl).toContain('Westlands');

    const pitch = buildVenuePitchMessage('Velvet Rose Spa', 'velvet-rose-spa', 'https://www.haveyourbusiness.online');
    expect(pitch).toContain('Velvet Rose Spa');
    expect(pitch).toContain('https://www.haveyourbusiness.online/v/velvet-rose-spa');
    expect(pitch).toContain('reply "YES"');

    const exp = extractVenueExperienceConfig({
      name: 'Apex Dental',
      themeConfig: { businessTypeLabel: 'Dental & Cosmetic Clinic', providerLabel: 'Doctor' },
    });
    expect(exp.businessTypeLabel).toBe('Dental & Cosmetic Clinic');
    expect(exp.providerLabel).toBe('Doctor');
  });

  it('resolves SuperAdmin Plug & Play Brevo defaults over HTTPS port 443', () => {
    const provider = resolveEmailProviderFromConfig({
      brevo: {
        enabled: true,
        emailName: 'HYBO Bookings',
        fromEmail: 'bookings@haveyourbusiness.online',
        apiKey: 'xkeysib-test-key',
        smtpHost: 'smtp-relay.brevo.com',
        smtpPort: 587,
        smtpUser: '',
        smtpPass: '',
      },
      tawkTo: { enabled: false, propertyId: '', widgetId: 'default' },
      paymentLogos: {},
      defaultAnnouncement: '',
    });
    expect(provider.mode).toBe('brevo_api');
    expect(provider.port).toBe(443);
    expect(provider.senderName).toBe('HYBO Bookings');
    expect(provider.senderEmail).toBe('bookings@haveyourbusiness.online');
  });

  it('generates valid Booking .ics calendar invite and Instant Admin Proof Alert with screenshot, ref, /admin/bookings, and WhatsApp link', async () => {
    const ics = generateIcsCalendarInvite({
      id: 'bk-test-001',
      referenceCode: 'HYBO-TEST-001',
      customerName: 'Wanjiku Mwangi',
      customerEmail: 'wanjiku@example.com',
      customerPhone: '+254712345678',
      date: '2026-12-15',
      startTime: '14:00',
      endTime: '15:00',
      totalAmount: 6000,
      depositAmount: 2000,
      depositPaid: 2000,
      remainingBalance: 4000,
      service: { name: 'Rose Quartz Facial', durationMin: 60 },
      staff: { name: 'Amara', roleTitle: 'Lead Esthetician' },
      venue: {
        id: 'v-velvet',
        name: 'Velvet Rose Spa',
        address: 'Westlands Square',
        city: 'Nairobi',
        country: 'Kenya',
        currency: 'KES',
        whatsappPhone: '+254799222333',
        contactEmail: 'desk@velvetrosespa.co.ke',
      },
    });
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('HYBO-TEST-001');
    expect(ics).toContain('Rose Quartz Facial');

    // Verify Brevo HTTPS dispatch payload on Instant Admin Proof Alert
    const prevKey = process.env.BREVO_API_KEY;
    process.env.BREVO_API_KEY = 'xkeysib-unit-test-key';
    const capturedRequests: any[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init: any) => {
      capturedRequests.push({ url: String(url), body: JSON.parse(String(init?.body || '{}')) });
      return new Response(JSON.stringify({ messageId: '<brevo-test-123>' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    });

    try {
      const result = await sendAdminBookingProofAlert({
        booking: {
          referenceCode: 'HYBO-TEST-001',
          customerName: 'Wanjiku Mwangi',
          customerEmail: 'wanjiku@example.com',
          customerPhone: '+254712345678',
          date: '2026-12-15',
          startTime: '14:00',
          depositAmount: 2000,
          service: { name: 'Rose Quartz Facial' },
          venue: {
            id: 'v-velvet',
            slug: 'velvet-rose-spa',
            name: 'Velvet Rose Spa',
            currency: 'KES',
            contactEmail: 'desk@velvetrosespa.co.ke',
            whatsappPhone: '+254799222333',
            themeConfig: { themeId: 'blush-ivory', operatingCurrency: 'KES' },
          },
        },
        payment: { amount: 2000 },
        proofReceiptUrl: 'https://res.cloudinary.com/hy6u2svl/image/upload/proof-001.jpg',
        transactionReference: 'MPESA987654',
        paymentMethodLabel: 'M-Pesa Paybill',
      });

      expect(result.sent).toBe(true);
      expect(result.recipient).toBe('desk@velvetrosespa.co.ke');
      expect(result.deliveryProvider).toBe('brevo-https');
      expect(result.adminWhatsAppAlertUrl).toContain('https://wa.me/254799222333');
      expect(result.adminWhatsAppAlertUrl).toContain('MPESA987654');

      expect(capturedRequests).toHaveLength(1);
      expect(capturedRequests[0].url).toBe('https://api.brevo.com/v3/smtp/email');
      expect(capturedRequests[0].body.to[0].email).toBe('desk@velvetrosespa.co.ke');
      expect(capturedRequests[0].body.subject).toContain('MPESA987654');
      expect(capturedRequests[0].body.htmlContent).toContain('proof-001.jpg');
      expect(capturedRequests[0].body.htmlContent).toContain('/admin/bookings');
      expect(capturedRequests[0].body.htmlContent).toContain('https://wa.me/254712345678');
    } finally {
      fetchSpy.mockRestore();
      if (prevKey === undefined) delete process.env.BREVO_API_KEY;
      else process.env.BREVO_API_KEY = prevKey;
    }
  });
});
