import { describe, it, expect } from 'vitest';
import {
  VENUE_THEMES,
  applyVenueServiceOrder,
  buildVenuePitchMessage,
  extractVenueExperienceConfig,
  formatVenueCurrency,
  getEffectiveVenueCurrency,
  resolveVenueThemeId,
} from '../src/shared/venueThemes';
import {
  getAvailableVenueGateways,
  normalizeKenyanMpesaPhone,
  resolveActiveVenuePaystackSecret,
  sanitizeVenueForPublic,
} from '../src/shared/paymentConfig';

describe('Booking-Composer Blueprint Upgrades', () => {
  it('provides all 9 curated themes and resolves themeId cleanly', () => {
    expect(VENUE_THEMES).toHaveLength(9);
    expect(resolveVenueThemeId({ themeConfig: { themeId: 'royal-gold' } })).toBe('royal-gold');
    expect(resolveVenueThemeId({ industryPack: 'HAIR_BEAUTY_SALON' })).toBe('rose-blush');
    expect(resolveVenueThemeId({ industryPack: 'NAIL_AESTHETICS' })).toBe('blush-ivory');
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

  it('resolves separate Paystack Live & Test keys and strips secrets before public storefront responses', () => {
    const rawVenue = {
      id: 'v1',
      name: 'Crown Barbers',
      themeConfig: {
        themeId: 'royal-gold',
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
          stripe: { enabled: false, testMode: true, secretKey: 'sk_stripe_secret' },
          proofOfPayment: { enabled: true, channels: [] },
        },
      },
    };

    const active = resolveActiveVenuePaystackSecret(rawVenue.paymentInstructions);
    expect(active.isLive).toBe(true);
    expect(active.secretKey).toBe('sk_live_secret_999');

    const safe: any = sanitizeVenueForPublic(rawVenue);
    expect(safe.paymentInstructions.paymentSettings.paystack.liveSecretKey).toBeUndefined();
    expect(safe.paymentInstructions.paymentSettings.paystack.testSecretKey).toBeUndefined();
    expect(safe.paymentInstructions.paymentSettings.paystack.isConfigured).toBe(true);
    expect(safe.paymentInstructions.paymentSettings.stripe.secretKey).toBeUndefined();
    expect(safe.themeConfig.emailSettings.smtpPass).toBeUndefined();

    expect(getAvailableVenueGateways(safe.paymentInstructions, 25)).toEqual([
      'PAYSTACK',
      'PROOF_OF_PAYMENT',
    ]);
    expect(getAvailableVenueGateways(safe.paymentInstructions, 0)).toEqual(['PAY_AT_VENUE']);
  });

  it('normalizes Kenyan M-Pesa phone formats cleanly', () => {
    expect(normalizeKenyanMpesaPhone('0712 345 678')).toMatchObject({
      isValid: true,
      normalized: '254712345678',
      display: '+254712345678',
    });
    expect(normalizeKenyanMpesaPhone('+254112345678')).toMatchObject({
      isValid: true,
      normalized: '254112345678',
    });
    expect(normalizeKenyanMpesaPhone('12345').isValid).toBe(false);
  });

  it('generates personalized booking pitch outreach messages and custom business defaults', () => {
    const pitch = buildVenuePitchMessage('Lumiere Studio', 'lumiere-studio', 'https://haveyourshop.online');
    expect(pitch).toContain('My name is Shawn. I came across Lumiere Studio');
    expect(pitch).toContain('https://haveyourshop.online/v/lumiere-studio');
    expect(pitch).toContain('reply "YES"');

    const exp = extractVenueExperienceConfig({
      name: 'Apex Dental',
      themeConfig: { businessTypeLabel: 'Dental & Cosmetic Clinic', providerLabel: 'Doctor' },
    });
    expect(exp.businessTypeLabel).toBe('Dental & Cosmetic Clinic');
    expect(exp.providerLabel).toBe('Doctor');
  });
});
