export type VenueThemeId =
  | 'luxe-dark'
  | 'rose-blush'
  | 'blush-ivory'
  | 'royal-gold'
  | 'cyber-electric'
  | 'sunset-coral'
  | 'ivory-editorial'
  | 'sapphire-blue'
  | 'ocean-cyan';

export interface VenueThemeDefinition {
  id: VenueThemeId;
  name: string;
  tagline: string;
  isLight: boolean;
  swatches: [string, string, string]; // [background, primary, accent]
  emailAccent: { primary: string; secondary: string };
}

export const VENUE_THEMES: VenueThemeDefinition[] = [
  {
    id: 'luxe-dark',
    name: 'Luxe Obsidian & Emerald',
    tagline: 'Editorial dark obsidian with crisp emerald accents',
    isLight: false,
    swatches: ['#020617', '#10b981', '#06b6d4'],
    emailAccent: { primary: '#10b981', secondary: '#0891b2' },
  },
  {
    id: 'rose-blush',
    name: 'Rose Velvet & Blush',
    tagline: 'Deep plum-noir with luminous rose & magenta highlights',
    isLight: false,
    swatches: ['#120814', '#ec4899', '#a855f7'],
    emailAccent: { primary: '#ec4899', secondary: '#be185d' },
  },
  {
    id: 'blush-ivory',
    name: 'Blush Ivory Salon',
    tagline: 'Bright luxury editorial ivory with berry-rose accents',
    isLight: true,
    swatches: ['#fdf6f8', '#db2777', '#9d174d'],
    emailAccent: { primary: '#db2777', secondary: '#9d174d' },
  },
  {
    id: 'royal-gold',
    name: 'Obsidian & Royal Gold',
    tagline: 'Heritage luxury black paired with warm champagne gold',
    isLight: false,
    swatches: ['#0c0a09', '#d4af37', '#f59e0b'],
    emailAccent: { primary: '#d4af37', secondary: '#a16207' },
  },
  {
    id: 'cyber-electric',
    name: 'Cyber Electric Violet',
    tagline: 'Modern neon cyan & electric purple studio palette',
    isLight: false,
    swatches: ['#090617', '#06b6d4', '#8b5cf6'],
    emailAccent: { primary: '#06b6d4', secondary: '#7c3aed' },
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral Studio',
    tagline: 'Warm espresso dark with vivid terracotta & coral energy',
    isLight: false,
    swatches: ['#140b09', '#f97316', '#e11d48'],
    emailAccent: { primary: '#f97316', secondary: '#e11d48' },
  },
  {
    id: 'ivory-editorial',
    name: 'Ivory Clinical Pearl',
    tagline: 'Ultra-clean bright minimalist ivory with charcoal ink',
    isLight: true,
    swatches: ['#fafaf9', '#18181b', '#52525b'],
    emailAccent: { primary: '#18181b', secondary: '#52525b' },
  },
  {
    id: 'sapphire-blue',
    name: 'Sapphire Executive',
    tagline: 'Crisp midnight navy with sapphire blue trust accents',
    isLight: false,
    swatches: ['#060d1f', '#3b82f6', '#0ea5e9'],
    emailAccent: { primary: '#3b82f6', secondary: '#1d4ed8' },
  },
  {
    id: 'ocean-cyan',
    name: 'Ocean Wellness Teal',
    tagline: 'Calm deep coastal slate with serene aqua teal highlights',
    isLight: false,
    swatches: ['#041318', '#00b4c6', '#0369a1'],
    emailAccent: { primary: '#00b4c6', secondary: '#0369a1' },
  },
];

export const VENUE_CURRENCIES = [
  { code: 'USD', label: 'USD — US Dollar ($)', symbol: '$' },
  { code: 'GBP', label: 'GBP — British Pound (£)', symbol: '£' },
  { code: 'EUR', label: 'EUR — Euro (€)', symbol: '€' },
  { code: 'KES', label: 'KES — Kenyan Shilling (KSh)', symbol: 'KSh ' },
  { code: 'TZS', label: 'TZS — Tanzanian Shilling (TSh)', symbol: 'TSh ' },
  { code: 'UGX', label: 'UGX — Ugandan Shilling (UGX)', symbol: 'UGX ' },
  { code: 'NGN', label: 'NGN — Nigerian Naira (₦)', symbol: '₦' },
  { code: 'ZAR', label: 'ZAR — South African Rand (R)', symbol: 'R ' },
  { code: 'GHS', label: 'GHS — Ghanaian Cedi (GH₵)', symbol: 'GH₵' },
  { code: 'CAD', label: 'CAD — Canadian Dollar (C$)', symbol: 'C$' },
  { code: 'AUD', label: 'AUD — Australian Dollar (A$)', symbol: 'A$' },
] as const;

export type ExtendedCurrencyCode = (typeof VENUE_CURRENCIES)[number]['code'];

export interface VenueSeededReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  location?: string;
  avatarUrl?: string;
  dateLabel?: string;
  serviceName?: string;
}

export interface VenueShowcaseMedia {
  enabled: boolean;
  mode: 'video' | 'slider';
  title?: string;
  subtitle?: string;
  videoUrl?: string;
  images: string[];
  autoSlide: boolean;
  intervalSec: number;
}

export interface VenueBenefitCard {
  title: string;
  subtitle: string;
  icon: 'shield' | 'calendar' | 'sparkles';
}

export interface VenueExperienceConfig {
  themeId: VenueThemeId;
  operatingCurrency: ExtendedCurrencyCode;
  businessTypeLabel: string;
  providerLabel: string;
  marqueeEnabled: boolean;
  marqueeText: string;
  catalogTitle: string;
  catalogBadge: string;
  catalogSubtitle: string;
  serviceLayout: 'list' | 'grid';
  serviceOrder: string[];
  showWhatsApp: boolean;
  showHealthDisclaimer: boolean;
  allowPublicReviews: boolean;
  seededReviews: VenueSeededReview[];
  showcaseMedia: VenueShowcaseMedia;
  benefits: VenueBenefitCard[];
  emailSettings?: {
    enabled?: boolean;
    smtpHost?: string;
    smtpPort?: number;
    smtpUser?: string;
    smtpPass?: string;
    fromName?: string;
    fromEmail?: string;
    replyToEmail?: string;
  };
}

export const DEFAULT_VENUE_BENEFITS: VenueBenefitCard[] = [
  {
    title: 'Instant Slot Lock',
    subtitle: 'Real-time availability with zero double-bookings',
    icon: 'calendar',
  },
  {
    title: 'Protected Deposits',
    subtitle: 'Transparent upfront booking confirmation & receipts',
    icon: 'shield',
  },
  {
    title: '24/7 Client Support',
    subtitle: 'Easy self-service reschedule & direct concierge help',
    icon: 'sparkles',
  },
];

export const OPEN_SOURCE_REVIEW_AVATARS = [
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=160&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=160&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=160&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=160&q=80',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=160&q=80',
];

const SURFACE_STYLE_TO_THEME: Record<string, VenueThemeId> = {
  'dark-luxury': 'cyber-electric',
  'obsidian-gold': 'royal-gold',
  'rose-velvet': 'rose-blush',
  'emerald-zen': 'luxe-dark',
  'clinical-pearl': 'ivory-editorial',
};

export function resolveVenueThemeId(venue?: { themeConfig?: any; industryPack?: string } | null): VenueThemeId {
  const rawId = venue?.themeConfig?.themeId;
  if (typeof rawId === 'string' && VENUE_THEMES.some((t) => t.id === rawId)) {
    return rawId as VenueThemeId;
  }
  const surface = venue?.themeConfig?.surfaceStyle;
  if (typeof surface === 'string' && SURFACE_STYLE_TO_THEME[surface]) {
    return SURFACE_STYLE_TO_THEME[surface];
  }
  switch (venue?.industryPack) {
    case 'BARBERSHOP':
      return 'royal-gold';
    case 'HAIR_BEAUTY_SALON':
      return 'rose-blush';
    case 'SPA_WELLNESS':
      return 'ocean-cyan';
    case 'NAIL_AESTHETICS':
      return 'blush-ivory';
    default:
      return 'luxe-dark';
  }
}

export function getVenueThemeDefinition(themeId: VenueThemeId): VenueThemeDefinition {
  return VENUE_THEMES.find((t) => t.id === themeId) || VENUE_THEMES[0];
}

export function applyVenueTheme(themeId: VenueThemeId | null): void {
  if (typeof document === 'undefined') return;
  if (!themeId) {
    document.documentElement.removeAttribute('data-venue-theme');
    return;
  }
  document.documentElement.setAttribute('data-venue-theme', themeId);
}

export function getEffectiveVenueCurrency(venue?: { currency?: string; themeConfig?: any } | null): ExtendedCurrencyCode {
  const custom = venue?.themeConfig?.operatingCurrency;
  if (typeof custom === 'string' && VENUE_CURRENCIES.some((c) => c.code === custom.toUpperCase())) {
    return custom.toUpperCase() as ExtendedCurrencyCode;
  }
  const base = (venue?.currency || 'USD').toUpperCase();
  if (VENUE_CURRENCIES.some((c) => c.code === base)) {
    return base as ExtendedCurrencyCode;
  }
  return 'USD';
}

export function formatVenueCurrency(amount: number | string | null | undefined, currency: string = 'USD'): string {
  const num = Number(amount) || 0;
  const code = (currency || 'USD').toUpperCase();
  const isWholePreferred = ['KES', 'TZS', 'UGX', 'NGN'].includes(code) && Number.isInteger(num);
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: isWholePreferred ? 0 : 2,
    maximumFractionDigits: 2,
  });

  const match = VENUE_CURRENCIES.find((c) => c.code === code);
  if (match) return `${match.symbol}${formatted}`;
  return `${code} ${formatted}`;
}

export function extractVenueExperienceConfig(venue?: {
  name?: string;
  industryPack?: string;
  currency?: string;
  whatsappPhone?: string;
  themeConfig?: any;
} | null): VenueExperienceConfig {
  const tc = (venue?.themeConfig && typeof venue.themeConfig === 'object' ? venue.themeConfig : {}) as Record<string, any>;
  const themeId = resolveVenueThemeId(venue);
  const operatingCurrency = getEffectiveVenueCurrency(venue);

  const defaultPackLabel = (venue?.industryPack || 'CUSTOM_BOOKING').replace(/_/g, ' ');
  const phoneClean = (venue?.whatsappPhone || '').replace(/[^0-9]/g, '');
  const hasRealPhone = phoneClean.length >= 7 && !phoneClean.includes('00000000');

  return {
    themeId,
    operatingCurrency,
    businessTypeLabel:
      typeof tc.businessTypeLabel === 'string' && tc.businessTypeLabel.trim()
        ? tc.businessTypeLabel.trim()
        : defaultPackLabel,
    providerLabel:
      typeof tc.providerLabel === 'string' && tc.providerLabel.trim()
        ? tc.providerLabel.trim()
        : 'Specialist',
    marqueeEnabled: tc.marqueeEnabled !== false,
    marqueeText:
      typeof tc.marqueeText === 'string' && tc.marqueeText.trim()
        ? tc.marqueeText.trim()
        : `✨ Welcome to ${venue?.name || 'our booking studio'} • Real-Time Online Booking • Instant Calendar Confirmation`,
    catalogTitle:
      typeof tc.catalogTitle === 'string' && tc.catalogTitle.trim()
        ? tc.catalogTitle.trim()
        : 'Service Menu & Instant Booking',
    catalogBadge:
      typeof tc.catalogBadge === 'string' && tc.catalogBadge.trim()
        ? tc.catalogBadge.trim()
        : 'Instant Booking',
    catalogSubtitle:
      typeof tc.catalogSubtitle === 'string' && tc.catalogSubtitle.trim()
        ? tc.catalogSubtitle.trim()
        : 'Choose your preferred service and lock your appointment slot in seconds.',
    serviceLayout: tc.serviceLayout === 'grid' ? 'grid' : 'list',
    serviceOrder: Array.isArray(tc.serviceOrder)
      ? tc.serviceOrder.filter((id: unknown): id is string => typeof id === 'string')
      : [],
    showWhatsApp: tc.showWhatsApp === false ? false : hasRealPhone,
    showHealthDisclaimer: tc.showHealthDisclaimer !== false,
    allowPublicReviews: tc.allowPublicReviews === true,
    seededReviews: Array.isArray(tc.seededReviews) ? tc.seededReviews : [],
    showcaseMedia: {
      enabled: Boolean(tc.showcaseMedia?.enabled),
      mode: tc.showcaseMedia?.mode === 'video' ? 'video' : 'slider',
      title: tc.showcaseMedia?.title || '',
      subtitle: tc.showcaseMedia?.subtitle || '',
      videoUrl: tc.showcaseMedia?.videoUrl || '',
      images: Array.isArray(tc.showcaseMedia?.images)
        ? tc.showcaseMedia.images.filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
        : [],
      autoSlide: tc.showcaseMedia?.autoSlide !== false,
      intervalSec: Math.max(2, Math.min(15, Number(tc.showcaseMedia?.intervalSec) || 4)),
    },
    benefits:
      Array.isArray(tc.benefits) && tc.benefits.length === 3
        ? tc.benefits
        : DEFAULT_VENUE_BENEFITS,
    emailSettings: tc.emailSettings || undefined,
  };
}

export function applyVenueServiceOrder<T extends { id: string }>(
  services: T[],
  serviceOrder?: string[]
): T[] {
  if (!Array.isArray(services) || services.length <= 1) return services;
  if (!Array.isArray(serviceOrder) || serviceOrder.length === 0) return services;

  const orderMap = new Map<string, number>();
  serviceOrder.forEach((id, idx) => {
    if (typeof id === 'string' && !orderMap.has(id)) orderMap.set(id, idx);
  });

  return [...services].sort((a, b) => {
    const ia = orderMap.has(a.id) ? orderMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const ib = orderMap.has(b.id) ? orderMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
    return ia - ib;
  });
}

export function buildVenuePitchMessage(
  venueName: string,
  venueSlug: string,
  origin: string = typeof window !== 'undefined' ? window.location.origin : 'https://haveyourshop.online'
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const liveUrl = `${cleanOrigin}/v/${venueSlug}`;
  return `My name is Shawn. I came across ${venueName} and love your work, so I put together a quick live demo of an online booking storefront for your brand to save you the back-and-forth of manual DMs and cut down on no-shows.

Check it out when you get a minute (no strings attached): ${liveUrl}

With it, your clients can browse your services, pick an available date & time slot, pay a booking deposit via M-Pesa / Card / Direct Transfer, and get instant calendar confirmation while you manage appointments from your phone.

If you like how it looks, reply "YES" and I'll send over your admin login so you can test it out free.`;
}
