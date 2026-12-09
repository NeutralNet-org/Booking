import { describe, it, expect } from 'vitest';
import {
  VENUE_THEMES,
  applyVenueServiceOrder,
  buildVenuePitchMessage,
  extractVenueExperienceConfig,
  formatVenueCurrency,
  getEffectiveVenueCurrency,
  resolveGoogleMapsEmbed,
  resolveVenueThemeId,
} from '../src/shared/venueThemes';
import {
  getAvailableVenueGateways,
  normalizeKenyanMpesaPhone,
  resolveActiveVenuePaystackSecret,
  sanitizeVenueForPublic,
} from '../src/shared/paymentConfig';
import { resolveEmailProviderFromConfig } from '../src/server/services/communicationService';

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

  it('supports extended international & African currencies via themeConfig.operatingCurrency', () => {
    expect(getEffectiveVenueCurrency({ currency: 'USD', themeConfig: { operatingCurrency: 'KES' } })).toBe('KES');
    expect(formatVenueCurrency(3500, 'KES')).toBe('KSh 3,500');
    expect(formatVenueCurrency(49.5, 'GBP')).toBe('£49.50');
    expect(formatVenueCurrency(15000, 'NGN')).toBe('₦15,000');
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
      defaultAnnouncement: '',
    });
    expect(provider.mode).toBe('brevo_api');
    expect(provider.port).toBe(443);
    expect(provider.senderName).toBe('HYBO Bookings');
    expect(provider.senderEmail).toBe('bookings@haveyourbusiness.online');
  });
});
