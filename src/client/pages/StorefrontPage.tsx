import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  Clock,
  ShieldAlert,
  MessageCircle,
  MapPin,
  Sparkles,
  CheckCircle2,
  UserCheck,
  Calendar,
  RefreshCw,
  ShieldCheck,
  X,
  ZoomIn,
  Download,
  ExternalLink,
} from 'lucide-react';
import { API_BASE, apiFetch } from '../lib/api';
import { calculateServiceDeposit } from '../../shared/depositEngine';
import { BookingWizardModal, WizardService, WizardStaff } from '../components/BookingWizardModal';
import { PaymentGatewayLogo, PaymentCardBadges, DirectChannelLogo } from '../components/PaymentMethodVisual';
import {
  extractVenuePaymentSettings,
  getAvailableVenueGateways,
  PlatformPaymentLogos,
} from '../../shared/paymentConfig';
import { VenueShowcaseMedia } from '../components/VenueShowcaseMedia';
import { VenueReviewsCarousel } from '../components/VenueReviewsCarousel';
import { VenueThemeLoader } from '../components/VenueThemeLoader';
import {
  applyVenueTheme,
  applyVenueServiceOrder,
  cacheVenueTheme,
  extractVenueExperienceConfig,
  formatVenueCurrency,
  getVenueThemeDefinition,
  resolveGoogleMapsEmbed,
} from '../../shared/venueThemes';

interface StorefrontVenue {
  id: string;
  name: string;
  slug: string;
  tagline?: string;
  description?: string;
  industryPack: string;
  currency: string;
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
  cancellationWindowHrs: number;
  cancellationPolicy?: string;
  whatsappPhone: string;
  contactEmail?: string;
  logoUrl?: string;
  coverImageUrl?: string | null;
  themeConfig?: Record<string, any>;
  paymentInstructions?: Record<string, any>;
  address?: string;
  city?: string;
  country: string;
  services: (WizardService & { imageUrl?: string | null })[];
  staffMembers: WizardStaff[];
}

export const StorefrontPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [venue, setVenue] = useState<StorefrontVenue | null>(null);
  const [platformDefaults, setPlatformDefaults] = useState<{
    tawkTo?: { enabled: boolean; propertyId: string; widgetId: string };
    paymentLogos?: PlatformPaymentLogos;
    defaultAnnouncement?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Booking Wizard Modal state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardServiceId, setWizardServiceId] = useState<string | undefined>(undefined);
  const [wizardStaffId, setWizardStaffId] = useState<string | undefined>(undefined);

  // Full-size image preview lightbox
  const [lightboxImage, setLightboxImage] = useState<{ url: string; alt: string } | null>(null);

  // Paystack redirect return verification banner
  const [paystackVerifiedBooking, setPaystackVerifiedBooking] = useState<any | null>(null);
  const [verifyingPaystack, setVerifyingPaystack] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setWizardOpen(false);
    apiFetch<{ venue: StorefrontVenue; platformDefaults?: any }>(`/venues/slug/${slug}`)
      .then((res) => {
        setVenue(res.venue);
        setPlatformDefaults(res.platformDefaults || null);
        const exp = extractVenueExperienceConfig(res.venue);
        applyVenueTheme(exp.themeId);
        cacheVenueTheme(res.venue.slug, exp.themeId);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Storefront not found'))
      .finally(() => setLoading(false));
  }, [slug]);

  // Tawk.to Live Chat Injection (Venue override -> Platform Default Fallback -> Cleanup on route leave)
  useEffect(() => {
    if (!venue) return;
    const exp = extractVenueExperienceConfig(venue);
    const useVenueOwn = exp.tawkToEnabled && Boolean(exp.tawkToPropertyId);
    const usePlatformDefault =
      !useVenueOwn &&
      exp.usePlatformTawkFallback &&
      Boolean(platformDefaults?.tawkTo?.enabled && platformDefaults?.tawkTo?.propertyId);

    const propertyId = useVenueOwn
      ? exp.tawkToPropertyId
      : usePlatformDefault
        ? platformDefaults!.tawkTo!.propertyId
        : '';
    const widgetId = useVenueOwn
      ? exp.tawkToWidgetId || 'default'
      : platformDefaults?.tawkTo?.widgetId || 'default';

    if (!propertyId) return;

    const scriptId = 'bwc-tawk-script';
    const existing = document.getElementById(scriptId);
    if (existing) existing.remove();

    const s1 = document.createElement('script');
    s1.id = scriptId;
    s1.async = true;
    s1.src = `https://embed.tawk.to/${propertyId}/${widgetId}`;
    s1.charset = 'UTF-8';
    s1.setAttribute('crossorigin', '*');
    document.head.appendChild(s1);

    return () => {
      const el = document.getElementById(scriptId);
      if (el) el.remove();
    };
  }, [venue?.id, platformDefaults?.tawkTo?.propertyId, platformDefaults?.tawkTo?.enabled]);

  // Verify Paystack deposit redirect (?paystack_ref=... or ?reference=... or ?trxref=...)
  useEffect(() => {
    const ref =
      searchParams.get('paystack_ref') ||
      searchParams.get('reference') ||
      searchParams.get('trxref');
    if (!ref) return;

    setVerifyingPaystack(true);
    apiFetch<{ verified: boolean; booking?: any }>(
      `/bookings/paystack/verify/${encodeURIComponent(ref)}`
    )
      .then((res) => {
        if (res.booking) {
          setPaystackVerifiedBooking(res.booking);
        }
      })
      .catch(() => {
        // Ignore silent verification error
      })
      .finally(() => {
        setVerifyingPaystack(false);
        const next = new URLSearchParams(searchParams);
        next.delete('paystack_ref');
        next.delete('reference');
        next.delete('trxref');
        setSearchParams(next, { replace: true });
      });
  }, []);

  if (loading) {
    return <VenueThemeLoader venueSlug={slug} message="Loading booking storefront..." />;
  }

  if (error || !venue) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 font-bold text-lg">
          404
        </div>
        <h1 className="text-2xl font-bold text-white">Storefront Unavailable</h1>
        <p className="text-xs text-slate-400 max-w-md">
          {error || 'This booking storefront could not be loaded right now. Try reloading the view.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold inline-flex items-center gap-2 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Reload View
        </button>
      </div>
    );
  }

  const exp = extractVenueExperienceConfig(venue);
  const themeDef = getVenueThemeDefinition(exp.themeId);
  const effCurrency = exp.operatingCurrency;
  const orderedServices = applyVenueServiceOrder(venue.services || [], exp.serviceOrder);
  const effectiveMarqueeText =
    exp.marqueeEnabled && exp.marqueeText
      ? exp.marqueeText
      : platformDefaults?.defaultAnnouncement?.trim() || '';
  const mapInfo = resolveGoogleMapsEmbed(exp.googleMapsUrl, [
    venue.address,
    venue.city,
    venue.country,
  ]);
  const venuePaymentSettings = extractVenuePaymentSettings(venue.paymentInstructions);
  const storefrontGateways = getAvailableVenueGateways(
    venue.paymentInstructions,
    venue.depositValue > 0 ? venue.depositValue : undefined,
    exp.allowedPaymentGateways
  );
  const storefrontDirectChannels = (venuePaymentSettings.proofOfPayment.channels || []).filter(
    (c) => c.enabled && c.accountDetails && c.accountDetails.trim().length > 0
  );

  const openBookingWizard = (serviceId?: string, staffId?: string) => {
    setWizardServiceId(serviceId || orderedServices[0]?.id);
    setWizardStaffId(staffId || 'ANY');
    setWizardOpen(true);
  };

  const whatsappMessage = encodeURIComponent(
    `Hi ${venue.name}! I would like to inquire about booking an appointment.`
  );
  const cleanPhone = (venue.whatsappPhone || '').replace(/[^0-9]/g, '');
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${whatsappMessage}`;

  return (
    <div
      data-venue-theme={exp.themeId}
      data-theme-mode={themeDef.isLight ? 'light' : 'dark'}
      className="min-h-screen bg-slate-950 text-slate-100 flex flex-col"
    >
      {/* 1. Lively Non-Sticky Left-to-Right Moving Announcement Banner */}
      {effectiveMarqueeText && (
        <div className="hybo-marquee-wrap overflow-hidden v-accent-bg py-2 text-[11px] sm:text-xs font-bold tracking-wide">
          <div className="hybo-marquee-track">
            <span className="px-6">{effectiveMarqueeText}</span>
          </div>
        </div>
      )}

      {/* 2. Storefront Header */}
      <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {venue.logoUrl && (
              <img
                src={venue.logoUrl}
                alt={venue.name}
                className="w-9 h-9 rounded-xl object-cover border border-slate-800 shrink-0"
              />
            )}
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider v-accent-text font-bold block truncate">
                {exp.businessTypeLabel}
              </span>
              <h1 className="text-lg sm:text-xl font-bold text-white truncate">{venue.name}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/lookup"
              className="text-xs text-slate-300 hover:text-white font-medium hidden sm:inline"
            >
              My Booking
            </Link>
            {exp.showWhatsApp && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            )}
            <button
              onClick={() => openBookingWizard()}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold flex items-center gap-1.5 shadow-lg transition"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Book Now</span>
            </button>
          </div>
        </div>
      </header>

      {/* Paystack Return Verification Banner */}
      {(verifyingPaystack || paystackVerifiedBooking) && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5">
          {verifyingPaystack ? (
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-300 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin v-accent-text" />
              Verifying your Paystack booking deposit...
            </div>
          ) : paystackVerifiedBooking ? (
            <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white">
                    Booking Confirmed! Ref: <span className="font-mono text-emerald-400">{paystackVerifiedBooking.referenceCode}</span>
                  </h3>
                  <p className="text-xs text-slate-300">
                    {paystackVerifiedBooking.service?.name} on {paystackVerifiedBooking.date} at{' '}
                    {paystackVerifiedBooking.startTime}. Confirmation &amp; calendar invite dispatched to{' '}
                    <strong>{paystackVerifiedBooking.customerEmail}</strong>.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${API_BASE}/bookings/${paystackVerifiedBooking.id}/ics`}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> .ics Calendar
                </a>
                <button
                  type="button"
                  onClick={() => setPaystackVerifiedBooking(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* 3. Visual Hero Banner (Supports Uploaded Hero Photography + Clean Layout — No Deposit-Protected Pill) */}
      <section
        className={`relative border-b border-slate-800 overflow-hidden ${
          venue.coverImageUrl ? 'min-h-[340px] sm:min-h-[420px] flex items-end' : 'py-12 bg-slate-900/60'
        }`}
      >
        {venue.coverImageUrl && (
          <>
            <img
              src={venue.coverImageUrl}
              alt={venue.name}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/25" />
          </>
        )}

        <div
          className={`relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 ${
            venue.coverImageUrl ? 'py-12 hero-photo-overlay' : ''
          }`}
        >
          <h2 className="text-3xl sm:text-5xl font-bold text-white mb-3 leading-tight max-w-4xl">
            {venue.tagline || venue.name}
          </h2>
          {venue.description && (
            <p className="text-sm sm:text-base text-slate-300 max-w-3xl mb-6 leading-relaxed">
              {venue.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            {(venue.address || venue.city || venue.country) && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 v-accent-text shrink-0" />
                {[venue.address, venue.city, venue.country].filter(Boolean).join(', ')}
              </span>
            )}
            <span className="flex items-center gap-1.5 text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {venue.cancellationWindowHrs}h Cancellation Policy •{' '}
              {venue.depositValue <= 0
                ? 'Pay at Venue ($0 Deposit)'
                : venue.depositType === 'PERCENTAGE'
                  ? `${venue.depositValue}% Booking Deposit`
                  : `${formatVenueCurrency(venue.depositValue, effCurrency)} Fixed Deposit`}
            </span>
          </div>
        </div>
      </section>

      {/* 4. Optional Pre-Services Portfolio Video / Image Slider + Horizontal Flex Client Reviews */}
      {(exp.showcaseMedia.enabled || exp.seededReviews.length > 0) && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-10 space-y-8">
          {exp.showcaseMedia.enabled && (
            <VenueShowcaseMedia config={exp.showcaseMedia} venueName={venue.name} />
          )}
          {exp.seededReviews.length > 0 && (
            <VenueReviewsCarousel reviews={exp.seededReviews} />
          )}
        </div>
      )}

      {/* 5. Services & Providers */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-3 gap-8 flex-1">
        <div className="lg:col-span-2 space-y-5">
          <div className="flex items-end justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xl sm:text-2xl font-bold text-white">{exp.catalogTitle}</h3>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 v-accent-text">
                  {exp.catalogBadge}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">{exp.catalogSubtitle}</p>
            </div>
            <span className="text-xs text-slate-400 shrink-0 font-mono">
              {orderedServices.length} services
            </span>
          </div>

          <div
            className={
              exp.serviceLayout === 'grid'
                ? 'grid grid-cols-1 sm:grid-cols-2 gap-4'
                : 'space-y-4'
            }
          >
            {orderedServices.map((srv) => {
              const bd = calculateServiceDeposit(
                srv.price,
                { depositType: venue.depositType, depositValue: venue.depositValue },
                srv.depositOverride
              );
              return (
                <div
                  key={srv.id}
                  className={`p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-brand-500/60 transition flex ${
                    exp.serviceLayout === 'grid'
                      ? 'flex-col justify-between gap-4'
                      : 'flex-col sm:flex-row gap-4 justify-between'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    {srv.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxImage({ url: srv.imageUrl!, alt: srv.name })}
                        className="relative group w-20 h-20 rounded-xl overflow-hidden border border-slate-800 shrink-0 cursor-zoom-in"
                        title="Click to view full image"
                      >
                        <img
                          src={srv.imageUrl}
                          alt={srv.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-1 right-1 p-1 rounded-full bg-slate-950/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                        </span>
                      </button>
                    )}
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold text-white leading-snug">{srv.name}</h4>
                        {srv.requiresIntake && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
                            Intake Form
                          </span>
                        )}
                      </div>
                      {srv.description && (
                        <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                          {srv.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 v-accent-text" />
                          {srv.durationMin} mins
                        </span>
                        <span className="flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {bd.depositAmount > 0
                            ? `Deposit: ${formatVenueCurrency(bd.depositAmount, effCurrency)}`
                            : 'No upfront deposit'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`flex ${
                      exp.serviceLayout === 'grid'
                        ? 'items-center justify-between pt-3 border-t border-slate-800/80'
                        : 'sm:flex-col items-center sm:items-end justify-between shrink-0 gap-2.5'
                    }`}
                  >
                    <div className={exp.serviceLayout === 'grid' ? 'text-left' : 'sm:text-right'}>
                      <div className="text-lg font-extrabold text-white font-mono">
                        {formatVenueCurrency(srv.price, effCurrency)}
                      </div>
                      <div className="text-[10px] text-slate-400">Full Service</div>
                    </div>
                    <button
                      onClick={() => openBookingWizard(srv.id)}
                      className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold transition shadow-sm"
                    >
                      Select &amp; Book
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Providers & Location Sidebar */}
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
              <UserCheck className="w-4 h-4 v-accent-text" />
              Our {exp.providerLabel}s
            </h3>
            <div className="space-y-3">
              {venue.staffMembers.map((st) => (
                <div
                  key={st.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {st.avatarUrl ? (
                      <img
                        src={st.avatarUrl}
                        alt={st.name}
                        className="w-10 h-10 rounded-full object-cover border border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-brand-600/20 flex items-center justify-center v-accent-text font-bold shrink-0 text-sm">
                        {st.name.charAt(0)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-white truncate">{st.name}</div>
                      <div className="text-[11px] v-accent-text truncate">{st.roleTitle}</div>
                      {st.bio && <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{st.bio}</p>}
                    </div>
                  </div>
                  <button
                    onClick={() => openBookingWizard(undefined, st.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-[11px] font-bold shrink-0 transition"
                  >
                    Book
                  </button>
                </div>
              ))}
            </div>
          </div>

          {mapInfo && (
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 v-accent-text" />
                  Find Us
                </h3>
                <a
                  href={mapInfo.openUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] v-accent-text hover:underline font-semibold inline-flex items-center gap-1"
                >
                  Directions <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              {(venue.address || venue.city || venue.country) && (
                <p className="text-[11px] text-slate-400">
                  {[venue.address, venue.city, venue.country].filter(Boolean).join(', ')}
                </p>
              )}
              <div className="rounded-xl overflow-hidden border border-slate-800 h-44">
                <iframe
                  title={`${venue.name} location map`}
                  src={mapInfo.embedUrl}
                  className="w-full h-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </div>
          )}

          {venue.cancellationPolicy && (
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-400 space-y-1.5">
              <div className="font-bold text-white">Cancellation &amp; Deposit Policy</div>
              <p className="leading-relaxed">{venue.cancellationPolicy}</p>
            </div>
          )}
        </div>
      </main>

      {/* 6. Accepted Payment Methods Visual Showcase */}
      {storefrontGateways.length > 0 && (
        <section className="max-w-4xl w-full mx-auto px-4 sm:px-6 pb-6">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 px-4 sm:px-5 py-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 v-accent-text" />
                Secure Accepted Payment Methods
              </span>
              <span className="text-[10px] text-slate-500">Encrypted Checkout</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {storefrontGateways.map((gw) => {
                const label =
                  gw === 'PAYSTACK'
                    ? 'Paystack'
                    : gw === 'MPESA'
                      ? 'M-Pesa'
                      : gw === 'STRIPE'
                        ? 'Cards'
                        : gw === 'PAYPAL'
                          ? 'PayPal'
                          : gw === 'PROOF_OF_PAYMENT'
                            ? 'Direct Transfer'
                            : 'Pay at Venue';
                return (
                  <div
                    key={gw}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800"
                  >
                    <PaymentGatewayLogo
                      gatewayId={gw}
                      paymentSettings={venuePaymentSettings}
                      platformPaymentLogos={platformDefaults?.paymentLogos}
                      size="sm"
                      alt={label}
                    />
                    <span className="text-[11px] font-semibold text-slate-200">{label}</span>
                    {(gw === 'STRIPE' || gw === 'PAYSTACK') && (
                      <PaymentCardBadges gatewayId={gw} paymentSettings={venuePaymentSettings} size="xs" />
                    )}
                  </div>
                );
              })}
              {storefrontGateways.includes('PROOF_OF_PAYMENT') &&
                storefrontDirectChannels.slice(0, 4).map((ch) => (
                  <div
                    key={`ch-${ch.id}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800"
                  >
                    <DirectChannelLogo channel={ch} size="sm" />
                    <span className="text-[11px] font-medium text-slate-300">{ch.name}</span>
                  </div>
                ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. Compact Equal-Length 3-Card Trust / Benefits Strip Just Above Footer */}
      <section className="max-w-4xl w-full mx-auto px-4 sm:px-6 pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
          {exp.benefits.map((b, idx) => (
            <div
              key={idx}
              className="h-full flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900 border border-slate-800"
            >
              <div className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center v-accent-text shrink-0">
                {b.icon === 'calendar' ? (
                  <Calendar className="w-4 h-4" />
                ) : b.icon === 'shield' ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white leading-tight">{b.title}</div>
                <div className="text-[11px] text-slate-400 leading-snug mt-0.5">{b.subtitle}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-6 px-4 text-center text-[11px] text-slate-500">
        © {new Date().getFullYear()} {venue.name} • Online Booking &amp; Appointment Portal
      </footer>

      {/* Full-Size Service Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-900 border border-slate-700 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.alt}
            className="max-h-[88vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {wizardOpen && (
        <BookingWizardModal
          venueId={venue.id}
          venueSlug={venue.slug}
          venueName={venue.name}
          currency={effCurrency}
          depositType={venue.depositType}
          depositValue={venue.depositValue}
          whatsappPhone={venue.whatsappPhone}
          showWhatsApp={exp.showWhatsApp}
          showHealthDisclaimer={exp.showHealthDisclaimer}
          inspoUploadMode={exp.inspoUploadMode}
          inspoUploadLabel={exp.inspoUploadLabel}
          providerLabel={exp.providerLabel}
          paymentInstructions={venue.paymentInstructions}
          platformPaymentLogos={platformDefaults?.paymentLogos}
          allowedPaymentGateways={exp.allowedPaymentGateways}
          services={orderedServices}
          staffMembers={venue.staffMembers}
          initialServiceId={wizardServiceId}
          initialStaffId={wizardStaffId}
          onClose={() => setWizardOpen(false)}
        />
      )}
    </div>
  );
};
