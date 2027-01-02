export type VenueThemeId =
  | 'luxe-dark'
  | 'rose-blush'
  | 'blush-ivory'
  | 'royal-gold'
  | 'cyber-electric'
  | 'sunset-coral'
  | 'champagne-ivory'
  | 'sapphire-blue'
  | 'ocean-cyan';

export interface VenueThemeDefinition {
  id: VenueThemeId;
  name: string;
  tagline: string;
  bestFor: string;
  isLight: boolean;
  swatches: [string, string, string]; // [background, primary, accent]
  emailAccent: { primary: string; secondary: string };
}

export const VENUE_THEMES: VenueThemeDefinition[] = [
  {
    id: 'luxe-dark',
    name: 'Luxe Obsidian',
    tagline: 'Deep obsidian canvas with crisp emerald & cyan highlights',
    bestFor: 'All-Round Studios, Flagship Salons & Modern Clinics',
    isLight: false,
    swatches: ['#020617', '#10b981', '#22d3ee'],
    emailAccent: { primary: '#10b981', secondary: '#0891b2' },
  },
  {
    id: 'rose-blush',
    name: 'Rose Blush Couture',
    tagline: 'Velvet plum-noir canvas infused with vibrant rose-pink & champagne accents',
    bestFor: 'Hair Salons, Lash & Brow Studios, Makeup & Luxury Beauty',
    isLight: false,
    swatches: ['#160913', '#f43f8e', '#fda4af'],
    emailAccent: { primary: '#f43f8e', secondary: '#be185d' },
  },
  {
    id: 'blush-ivory',
    name: 'Soft Pink Ivory',
    tagline: 'Airy soft blush-cream aesthetic with luminous white cards & hot rose CTAs',
    bestFor: 'Bridal Studios, Nail Bars, Aesthetics, Cosmetics & Spa Boutiques',
    isLight: true,
    swatches: ['#fff5f8', '#db2777', '#ec4899'],
    emailAccent: { primary: '#db2777', secondary: '#be185d' },
  },
  {
    id: 'royal-gold',
    name: 'Royal Gold Noir',
    tagline: 'Executive charcoal-black finish with brushed 24K gold prestige contrast',
    bestFor: 'Barbershops, Grooming Lounges, Executive Concierge & Bespoke Tailors',
    isLight: false,
    swatches: ['#0b0a08', '#e5b84b', '#fde68a'],
    emailAccent: { primary: '#d4af37', secondary: '#a16207' },
  },
  {
    id: 'cyber-electric',
    name: 'Cyber Electric',
    tagline: 'High-contrast midnight studio palette with electric cyan & neon energy',
    bestFor: 'Tattoo Studios, Piercing, Creative Photography, Audio & Tech Services',
    isLight: false,
    swatches: ['#070b14', '#06b6d4', '#ec4899'],
    emailAccent: { primary: '#06b6d4', secondary: '#7c3aed' },
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral Studio',
    tagline: 'Warm matte carbon backdrop electrified with fiery coral & terracotta accents',
    bestFor: 'Personal Training, Fitness, Urban Grooming, Auto Detailing & Wellness',
    isLight: false,
    swatches: ['#110c0d', '#f97316', '#fb7185'],
    emailAccent: { primary: '#f97316', secondary: '#e11d48' },
  },
  {
    id: 'champagne-ivory',
    name: 'Champagne Ivory & Bronze',
    tagline: 'Warm silk alabaster canvas with crisp espresso typography & burnished bronze CTAs',
    bestFor: 'Med-Spas, Dental & Dermatology Clinics, Luxury Architecture & Consulting',
    isLight: true,
    swatches: ['#faf6f0', '#b45309', '#d97706'],
    emailAccent: { primary: '#b45309', secondary: '#92400e' },
  },
  {
    id: 'sapphire-blue',
    name: 'Royal Sapphire Blue',
    tagline: 'Midnight sapphire canvas with crisp royal blue CTAs & sky-blue trust highlights',
    bestFor: 'Clinics, Legal/Business Advisory, Private Tutoring, Auto & Corporate',
    isLight: false,
    swatches: ['#060d1f', '#3b82f6', '#38bdf8'],
    emailAccent: { primary: '#3b82f6', secondary: '#1d4ed8' },
  },
  {
    id: 'ocean-cyan',
    name: 'Ocean Wellness Teal',
    tagline: 'Calm deep coastal slate with serene aqua teal spa highlights',
    bestFor: 'Massage Therapy, Day Spas, Holistic Retreat, Physiotherapy & Yoga',
    isLight: false,
    swatches: ['#041318', '#00b4c6', '#22d3ee'],
    emailAccent: { primary: '#00b4c6', secondary: '#0369a1' },
  },
];

export const VENUE_CURRENCIES = [
  { code: 'KES', label: 'KES — Kenyan Shilling (KSh)', symbol: 'KSh ' },
  { code: 'TZS', label: 'TZS — Tanzanian Shilling (TSh)', symbol: 'TSh ' },
  { code: 'UGX', label: 'UGX — Ugandan Shilling (UGX)', symbol: 'UGX ' },
  { code: 'NGN', label: 'NGN — Nigerian Naira (₦)', symbol: '₦' },
  { code: 'USD', label: 'USD — US Dollar ($)', symbol: '$' },
  { code: 'GBP', label: 'GBP — British Pound (£)', symbol: '£' },
  { code: 'EUR', label: 'EUR — Euro (€)', symbol: '€' },
  { code: 'ZAR', label: 'ZAR — South African Rand (R)', symbol: 'R ' },
  { code: 'GHS', label: 'GHS — Ghanaian Cedi (GH₵)', symbol: 'GH₵' },
  { code: 'CAD', label: 'CAD — Canadian Dollar (C$)', symbol: 'C$' },
  { code: 'AUD', label: 'AUD — Australian Dollar (A$)', symbol: 'A$' },
] as const;

export type ExtendedCurrencyCode = (typeof VENUE_CURRENCIES)[number]['code'] | (string & {});

export function normalizeCurrencyCode(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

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

export interface VenueSocialLinks {
  instagram?: string;
  tiktok?: string;
  facebook?: string;
  twitter?: string;
}

export type InspoUploadMode = 'service' | 'always' | 'required' | 'disabled';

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
  inspoUploadMode: InspoUploadMode;
  inspoUploadLabel: string;
  allowPublicReviews: boolean;
  seededReviews: VenueSeededReview[];
  showcaseMedia: VenueShowcaseMedia;
  benefits: VenueBenefitCard[];
  googleMapsUrl: string;
  socialLinks: VenueSocialLinks;
  tawkToEnabled: boolean;
  tawkToPropertyId: string;
  tawkToWidgetId: string;
  usePlatformTawkFallback: boolean;
  allowedPaymentGateways: string[];
  isPitched: boolean;
  pitchedAt?: string | null;
  isHidden: boolean;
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
    title: 'Verified Confirmations',
    subtitle: 'Automated calendar invites & instant digital receipts',
    icon: 'shield',
  },
  {
    title: 'Direct Concierge Care',
    subtitle: 'Self-service rescheduling & fast direct support',
    icon: 'sparkles',
  },
];

export const OPEN_SOURCE_REVIEW_AVATARS = [
  'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=160&h=160&q=80',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=160&h=160&q=80',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=160&h=160&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=160&h=160&q=80',
  'https://images.unsplash.com/photo-1589156280159-27698a70f29e?auto=format&fit=crop&w=160&h=160&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&h=160&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&h=160&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=160&h=160&q=80',
];

/**
 * Curated open-source real photography presets organized by booking niche
 * so SuperAdmins & Venue Admins can launch gorgeous storefronts in seconds.
 */
export const STOCK_BOOKING_MEDIA: Record<
  string,
  { label: string; hero: string; services: { title: string; imageUrl: string }[] }
> = {
  TATTOO_PIERCING: {
    label: 'Tattoo & Piercing',
    hero: 'https://images.unsplash.com/photo-1598371839696-5c5bb00bdc28?auto=format&fit=crop&w=1600&q=80',
    services: [
      { title: 'Custom Tattoo Session', imageUrl: 'https://images.unsplash.com/photo-1598371839696-5c5bb00bdc28?auto=format&fit=crop&w=800&q=80' },
      { title: 'Fine-Line & Flash Ink', imageUrl: 'https://images.unsplash.com/photo-1562962230-16e4623d36e6?auto=format&fit=crop&w=800&q=80' },
      { title: 'Curated Ear Piercing', imageUrl: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80' },
    ],
  },
  BARBERSHOP: {
    label: 'Barbershop & Grooming',
    hero: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1600&q=80',
    services: [
      { title: 'Executive Skin Fade', imageUrl: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80' },
      { title: 'Hot Towel Razor Shave', imageUrl: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80' },
      { title: 'Beard Sculpt & Facial', imageUrl: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=800&q=80' },
    ],
  },
  HAIR_BEAUTY_SALON: {
    label: 'Hair & Beauty Salon',
    hero: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1600&q=80',
    services: [
      { title: 'Silk Press & Blowout', imageUrl: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80' },
      { title: 'Color & Balayage', imageUrl: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80' },
      { title: 'Braids & Luxury Styling', imageUrl: 'https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?auto=format&fit=crop&w=800&q=80' },
    ],
  },
  SPA_WELLNESS: {
    label: 'Spa & Massage Therapy',
    hero: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1600&q=80',
    services: [
      { title: 'Deep Tissue Massage', imageUrl: 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=800&q=80' },
      { title: 'Aromatherapy Ritual', imageUrl: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=800&q=80' },
      { title: 'Hydra-Glow Facial', imageUrl: 'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=800&q=80' },
    ],
  },
  NAIL_AESTHETICS: {
    label: 'Nails, Lashes & Aesthetics',
    hero: 'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=1600&q=80',
    services: [
      { title: 'BIAB Gel Manicure', imageUrl: 'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=800&q=80' },
      { title: 'Luxury Spa Pedicure', imageUrl: 'https://images.unsplash.com/photo-1519014816548-bf5fe059798b?auto=format&fit=crop&w=800&q=80' },
      { title: 'Lash Extensions & Brow', imageUrl: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80' },
    ],
  },
  CUSTOM_NICHE: {
    label: 'Clinics, Photography, Fitness & Custom',
    hero: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80',
    services: [
      { title: 'Studio Portrait Shoot', imageUrl: 'https://images.unsplash.com/photo-1554048612-b6a482bc67e5?auto=format&fit=crop&w=800&q=80' },
      { title: 'Dental / Clinic Consultation', imageUrl: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=800&q=80' },
      { title: 'Private Fitness / Yoga Session', imageUrl: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=800&q=80' },
      { title: 'Car Detailing & Ceramic Coat', imageUrl: 'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&w=800&q=80' },
    ],
  },
};

const SURFACE_STYLE_TO_THEME: Record<string, VenueThemeId> = {
  'dark-luxury': 'cyber-electric',
  'obsidian-gold': 'royal-gold',
  'rose-velvet': 'rose-blush',
  'emerald-zen': 'luxe-dark',
  'clinical-pearl': 'champagne-ivory',
};

export function resolveVenueThemeId(venue?: { themeConfig?: any; industryPack?: string } | null): VenueThemeId {
  const rawId = venue?.themeConfig?.themeId;
  if (rawId === 'ivory-editorial') return 'champagne-ivory';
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
    document.documentElement.removeAttribute('data-theme-mode');
    return;
  }
  const def = getVenueThemeDefinition(themeId);
  document.documentElement.setAttribute('data-venue-theme', def.id);
  document.documentElement.setAttribute('data-theme-mode', def.isLight ? 'light' : 'dark');
}

export function cacheVenueTheme(slug?: string | null, themeId?: VenueThemeId | string | null): void {
  if (typeof window === 'undefined' || !slug || !themeId) return;
  try {
    const normalized = themeId === 'ivory-editorial' ? 'champagne-ivory' : themeId;
    window.localStorage.setItem(`bwc_theme_${slug.toLowerCase()}`, normalized);
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedVenueTheme(slug?: string | null): VenueThemeId {
  if (typeof window === 'undefined' || !slug) return 'luxe-dark';
  try {
    const raw = window.localStorage.getItem(`bwc_theme_${slug.toLowerCase()}`);
    if (raw === 'ivory-editorial') return 'champagne-ivory';
    if (raw && VENUE_THEMES.some((t) => t.id === raw)) {
      return raw as VenueThemeId;
    }
  } catch {
    // ignore
  }
  return 'luxe-dark';
}

export function getEffectiveVenueCurrency(venue?: { currency?: string; themeConfig?: any } | null): ExtendedCurrencyCode {
  const custom = normalizeCurrencyCode(venue?.themeConfig?.operatingCurrency);
  if (custom.length >= 2) {
    return custom as ExtendedCurrencyCode;
  }
  const base = normalizeCurrencyCode(venue?.currency || 'USD');
  if (base.length >= 2) {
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
  const entry = VENUE_CURRENCIES.find((c) => c.code === code);
  return `${entry?.symbol || `${code} `}${formatted}`;
}

export function extractVenueExperienceConfig(venue?: {
  name?: string;
  currency?: string;
  industryPack?: string;
  themeConfig?: any;
} | null): VenueExperienceConfig {
  const tc = (venue?.themeConfig && typeof venue.themeConfig === 'object' ? venue.themeConfig : {}) as Record<string, any>;
  const themeId = resolveVenueThemeId(venue);
  const operatingCurrency = getEffectiveVenueCurrency(venue);

  const defaultPackLabels: Record<string, { type: string; provider: string }> = {
    TATTOO_PIERCING: { type: 'Tattoo & Piercing Studio', provider: 'Artist' },
    BARBERSHOP: { type: 'Barbershop & Grooming Lounge', provider: 'Barber' },
    HAIR_BEAUTY_SALON: { type: 'Hair & Beauty Atelier', provider: 'Stylist' },
    SPA_WELLNESS: { type: 'Spa & Wellness Sanctuary', provider: 'Therapist' },
    NAIL_AESTHETICS: { type: 'Nail & Aesthetics Studio', provider: 'Specialist' },
  };
  const defaults = defaultPackLabels[venue?.industryPack || ''] || {
    type: 'Booking Studio',
    provider: 'Specialist',
  };

  const rawShowcase = tc.showcaseMedia || {};
  const showcaseMedia: VenueShowcaseMedia = {
    enabled: Boolean(rawShowcase.enabled),
    mode: rawShowcase.mode === 'video' ? 'video' : 'slider',
    title: typeof rawShowcase.title === 'string' ? rawShowcase.title : '',
    subtitle: typeof rawShowcase.subtitle === 'string' ? rawShowcase.subtitle : '',
    videoUrl: typeof rawShowcase.videoUrl === 'string' ? rawShowcase.videoUrl : '',
    images: Array.isArray(rawShowcase.images)
      ? rawShowcase.images.filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
      : [],
    autoSlide: rawShowcase.autoSlide !== false,
    intervalSec: Math.max(2, Number(rawShowcase.intervalSec) || 4),
  };

  const seededReviews: VenueSeededReview[] = Array.isArray(tc.seededReviews)
    ? tc.seededReviews.filter((r: any) => r && typeof r.authorName === 'string' && typeof r.comment === 'string')
    : [];

  const benefits: VenueBenefitCard[] =
    Array.isArray(tc.benefits) && tc.benefits.length > 0
      ? tc.benefits
      : DEFAULT_VENUE_BENEFITS;

  const serviceOrder: string[] = Array.isArray(tc.serviceOrder)
    ? tc.serviceOrder.filter((id: unknown): id is string => typeof id === 'string')
    : [];

  const allowedPaymentGateways: string[] = Array.isArray(tc.allowedPaymentGateways) && tc.allowedPaymentGateways.length > 0
    ? tc.allowedPaymentGateways
    : ['PAYSTACK', 'MPESA', 'STRIPE', 'PAYPAL', 'PROOF_OF_PAYMENT', 'PAY_AT_VENUE'];

  return {
    themeId,
    operatingCurrency,
    businessTypeLabel:
      typeof tc.businessTypeLabel === 'string' && tc.businessTypeLabel.trim()
        ? tc.businessTypeLabel.trim()
        : defaults.type,
    providerLabel:
      typeof tc.providerLabel === 'string' && tc.providerLabel.trim()
        ? tc.providerLabel.trim()
        : defaults.provider,
    marqueeEnabled: tc.marqueeEnabled !== false && Boolean(tc.marqueeText),
    marqueeText: typeof tc.marqueeText === 'string' ? tc.marqueeText : '',
    catalogTitle:
      typeof tc.catalogTitle === 'string' && tc.catalogTitle.trim()
        ? tc.catalogTitle.trim()
        : 'Curated Service Menu',
    catalogBadge:
      typeof tc.catalogBadge === 'string' && tc.catalogBadge.trim()
        ? tc.catalogBadge.trim()
        : 'Online Booking',
    catalogSubtitle:
      typeof tc.catalogSubtitle === 'string' && tc.catalogSubtitle.trim()
        ? tc.catalogSubtitle.trim()
        : 'Select a service below to view real-time availability and lock your slot.',
    serviceLayout: tc.serviceLayout === 'grid' ? 'grid' : 'list',
    serviceOrder,
    showWhatsApp: tc.showWhatsApp !== false,
    showHealthDisclaimer: tc.showHealthDisclaimer !== false,
    inspoUploadMode: (['service', 'always', 'required', 'disabled'].includes(tc.inspoUploadMode)
      ? tc.inspoUploadMode
      : 'service') as InspoUploadMode,
    inspoUploadLabel:
      typeof tc.inspoUploadLabel === 'string' && tc.inspoUploadLabel.trim()
        ? tc.inspoUploadLabel.trim()
        : 'Upload Inspo / Reference Photo',
    allowPublicReviews: tc.allowPublicReviews !== false,
    seededReviews,
    showcaseMedia,
    benefits,
    googleMapsUrl: typeof tc.googleMapsUrl === 'string' ? tc.googleMapsUrl.trim() : '',
    socialLinks: {
      instagram: tc.socialLinks?.instagram || '',
      tiktok: tc.socialLinks?.tiktok || '',
      facebook: tc.socialLinks?.facebook || '',
      twitter: tc.socialLinks?.twitter || '',
    },
    tawkToEnabled: Boolean(tc.tawkToEnabled),
    tawkToPropertyId: typeof tc.tawkToPropertyId === 'string' ? tc.tawkToPropertyId.trim() : '',
    tawkToWidgetId: typeof tc.tawkToWidgetId === 'string' && tc.tawkToWidgetId.trim() ? tc.tawkToWidgetId.trim() : 'default',
    usePlatformTawkFallback: tc.usePlatformTawkFallback !== false,
    allowedPaymentGateways,
    isPitched: Boolean(tc.isPitched),
    pitchedAt: tc.pitchedAt || null,
    isHidden: Boolean(tc.isHidden),
    emailSettings: tc.emailSettings,
  };
}

export function applyVenueServiceOrder<T extends { id: string }>(services: T[], serviceOrder?: string[]): T[] {
  if (!Array.isArray(services) || services.length === 0) return [];
  if (!Array.isArray(serviceOrder) || serviceOrder.length === 0) return services;
  const rank = new Map<string, number>();
  serviceOrder.forEach((id, idx) => rank.set(id, idx));
  return [...services].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
    return ra - rb;
  });
}

export function buildVenuePitchMessage(venueName: string, slug: string, origin?: string): string {
  const base = (origin || 'https://www.haveyourbusiness.online').replace(/\/+$/, '');
  const liveUrl = `${base}/v/${slug}`;
  return `Hi ${venueName} team! 👋\n\nI built a live custom online booking website demo specifically for ${venueName} so your clients can see your services, pick an available time slot, and lock their appointment automatically (with optional M-Pesa / Card / Direct Transfer deposits + instant calendar invites).\n\nTake a look here (no strings attached):\n${liveUrl}\n\nIf you'd like me to customize your exact services, team schedule, and branding, reply "YES" and I'll send over your private venue admin logins so you can test it free!`;
}

/**
 * Converts a pasted Google Maps link OR plain street address into a safe iframe embed URL + external directions link.
 */
export function resolveGoogleMapsEmbed(
  googleMapsUrl?: string,
  addressParts?: (string | null | undefined)[]
): { embedUrl: string; openUrl: string } | null {
  const raw = (googleMapsUrl || '').trim();
  const addressQuery = (addressParts || [])
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(', ');

  if (!raw && !addressQuery) return null;

  // If user pasted an actual Google Maps iframe embed URL
  if (raw.includes('/maps/embed')) {
    return {
      embedUrl: raw,
      openUrl: addressQuery
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`
        : raw,
    };
  }

  // Extract coordinates if present (@lat,lng)
  const coordMatch = raw.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (coordMatch) {
    const q = `${coordMatch[1]},${coordMatch[2]}`;
    return {
      embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(q)}&t=&z=15&ie=UTF8&iwloc=&output=embed`,
      openUrl: raw.startsWith('http') ? raw : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
    };
  }

  const query = addressQuery || raw;
  return {
    embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=15&ie=UTF8&iwloc=&output=embed`,
    openUrl: raw.startsWith('http')
      ? raw
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
  };
}
