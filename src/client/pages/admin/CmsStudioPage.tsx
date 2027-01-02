import React, { useEffect, useState } from 'react';
import {
  Palette,
  Video,
  MapPin,
  Mail,
  ShieldCheck,
  Save,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Sparkles,
  Send,
  Eye,
  EyeOff,
  Loader2,
  MessageCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useAdminVenues, AdminVenue } from '../../hooks/useAdminVenues';
import { AdminVenueHeaderBar } from '../../components/AdminVenueHeaderBar';
import { ImageUploadWidget } from '../../components/ImageUploadWidget';
import {
  VENUE_THEMES,
  VENUE_CURRENCIES,
  OPEN_SOURCE_REVIEW_AVATARS,
  STOCK_BOOKING_MEDIA,
  VenueThemeId,
  VenueSeededReview,
  extractVenueExperienceConfig,
  resolveGoogleMapsEmbed,
  cacheVenueTheme,
  formatVenueCurrency,
  normalizeCurrencyCode,
} from '../../../shared/venueThemes';

export const CmsStudioPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const { venues, selectedVenue, selectedVenueId, setSelectedVenueId, loading, updateVenueInList } =
    useAdminVenues();

  const [subTab, setSubTab] = useState<'branding' | 'media' | 'location' | 'channels' | 'policies'>(
    'branding'
  );
  const [platformPublic, setPlatformPublic] = useState<{
    tawkTo: { enabled: boolean; propertyId: string };
    brevoConfigured: boolean;
    brevoSenderName: string;
  } | null>(null);

  // Branding & Hero
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [themeId, setThemeId] = useState<VenueThemeId>('luxe-dark');
  const [operatingCurrency, setOperatingCurrency] = useState('USD');
  const [useCustomCurrency, setUseCustomCurrency] = useState(false);
  const [customCurrencyInput, setCustomCurrencyInput] = useState('');
  const [businessTypeLabel, setBusinessTypeLabel] = useState('');
  const [providerLabel, setProviderLabel] = useState('Specialist');
  const [marqueeEnabled, setMarqueeEnabled] = useState(true);
  const [marqueeText, setMarqueeText] = useState('');
  const [catalogTitle, setCatalogTitle] = useState('');
  const [catalogBadge, setCatalogBadge] = useState('');
  const [catalogSubtitle, setCatalogSubtitle] = useState('');

  // Showcase Media & Reviews
  const [showcaseEnabled, setShowcaseEnabled] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState<'video' | 'slider'>('slider');
  const [showcaseTitle, setShowcaseTitle] = useState('');
  const [showcaseSubtitle, setShowcaseSubtitle] = useState('');
  const [showcaseVideoUrl, setShowcaseVideoUrl] = useState('');
  const [showcaseImagesText, setShowcaseImagesText] = useState('');
  const [seededReviews, setSeededReviews] = useState<VenueSeededReview[]>([]);

  // Location & Google Maps
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');

  // Channels, Tawk.to & Brevo/SMTP Email
  const [showWhatsApp, setShowWhatsApp] = useState(true);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [facebook, setFacebook] = useState('');
  const [twitter, setTwitter] = useState('');
  const [tawkToEnabled, setTawkToEnabled] = useState(false);
  const [tawkToPropertyId, setTawkToPropertyId] = useState('');
  const [tawkToWidgetId, setTawkToWidgetId] = useState('default');
  const [usePlatformTawkFallback, setUsePlatformTawkFallback] = useState(true);

  const [emailEnabled, setEmailEnabled] = useState(false);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [fromName, setFromName] = useState('');
  const [replyToEmail, setReplyToEmail] = useState('');
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailTestResult, setEmailTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Policies
  const [depositType, setDepositType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [depositValue, setDepositValue] = useState('25');
  const [cancellationWindowHrs, setCancellationWindowHrs] = useState('24');
  const [cancellationPolicy, setCancellationPolicy] = useState('');
  const [showHealthDisclaimer, setShowHealthDisclaimer] = useState(true);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    apiFetch<{ defaults: any }>('/platform/defaults/public')
      .then((res) => setPlatformPublic(res.defaults))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedVenue) return;
    const exp = extractVenueExperienceConfig(selectedVenue);
    setName(selectedVenue.name || '');
    setTagline(selectedVenue.tagline || '');
    setDescription(selectedVenue.description || '');
    setLogoUrl(selectedVenue.logoUrl || '');
    setCoverImageUrl(selectedVenue.coverImageUrl || '');
    setThemeId(exp.themeId);
    setOperatingCurrency(exp.operatingCurrency);
    const isPreset = VENUE_CURRENCIES.some((c) => c.code === exp.operatingCurrency);
    setUseCustomCurrency(!isPreset);
    setCustomCurrencyInput(isPreset ? '' : exp.operatingCurrency);
    setBusinessTypeLabel(exp.businessTypeLabel);
    setProviderLabel(exp.providerLabel);
    setMarqueeEnabled(exp.marqueeEnabled);
    setMarqueeText(exp.marqueeText);
    setCatalogTitle(exp.catalogTitle);
    setCatalogBadge(exp.catalogBadge);
    setCatalogSubtitle(exp.catalogSubtitle);

    setShowcaseEnabled(exp.showcaseMedia.enabled);
    setShowcaseMode(exp.showcaseMedia.mode);
    setShowcaseTitle(exp.showcaseMedia.title || '');
    setShowcaseSubtitle(exp.showcaseMedia.subtitle || '');
    setShowcaseVideoUrl(exp.showcaseMedia.videoUrl || '');
    setShowcaseImagesText(exp.showcaseMedia.images.join('\n'));
    setSeededReviews(exp.seededReviews);

    setAddress(selectedVenue.address || '');
    setCity(selectedVenue.city || '');
    setCountry(selectedVenue.country || '');
    setGoogleMapsUrl(exp.googleMapsUrl);

    setShowWhatsApp(exp.showWhatsApp);
    setWhatsappPhone(selectedVenue.whatsappPhone || '');
    setContactEmail(selectedVenue.contactEmail || '');
    setInstagram(exp.socialLinks.instagram || '');
    setTiktok(exp.socialLinks.tiktok || '');
    setFacebook(exp.socialLinks.facebook || '');
    setTwitter(exp.socialLinks.twitter || '');
    setTawkToEnabled(exp.tawkToEnabled);
    setTawkToPropertyId(exp.tawkToPropertyId);
    setTawkToWidgetId(exp.tawkToWidgetId);
    setUsePlatformTawkFallback(exp.usePlatformTawkFallback);

    setEmailEnabled(Boolean(exp.emailSettings?.enabled));
    setSmtpHost(exp.emailSettings?.smtpHost || '');
    setSmtpPort(String(exp.emailSettings?.smtpPort || 465));
    setSmtpUser(exp.emailSettings?.smtpUser || '');
    setSmtpPass(exp.emailSettings?.smtpPass || '');
    setFromName(exp.emailSettings?.fromName || '');
    setReplyToEmail(exp.emailSettings?.replyToEmail || '');

    setDepositType(selectedVenue.depositType || 'PERCENTAGE');
    setDepositValue(String(selectedVenue.depositValue ?? 0));
    setCancellationWindowHrs(String(selectedVenue.cancellationWindowHrs ?? 24));
    setCancellationPolicy(selectedVenue.cancellationPolicy || '');
    setShowHealthDisclaimer(exp.showHealthDisclaimer);
    setFeedback(null);
  }, [selectedVenue?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVenue) return;
    setSaving(true);
    setFeedback(null);

    try {
      const effectiveCurrency =
        normalizeCurrencyCode(useCustomCurrency ? customCurrencyInput : operatingCurrency) ||
        selectedVenue.currency ||
        'USD';
      const validPrismaCurrencies = ['USD', 'EUR', 'GBP', 'AUD', 'CAD'];
      const prismaCurrency = validPrismaCurrencies.includes(effectiveCurrency)
        ? effectiveCurrency
        : selectedVenue.currency || 'USD';

      const imagesList = showcaseImagesText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      const res = await apiFetch<{ venue: AdminVenue }>(`/venues/${selectedVenue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          logoUrl: logoUrl.trim() || null,
          coverImageUrl: coverImageUrl.trim() || null,
          currency: prismaCurrency,
          depositType,
          depositValue: Math.max(0, Number(depositValue) || 0),
          cancellationWindowHrs: Math.max(0, Number(cancellationWindowHrs) || 0),
          cancellationPolicy: cancellationPolicy.trim(),
          whatsappPhone: whatsappPhone.trim(),
          contactEmail: contactEmail.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          country: country.trim() || 'Kenya',
          themeConfig: {
            themeId,
            operatingCurrency: effectiveCurrency,
            businessTypeLabel: businessTypeLabel.trim(),
            providerLabel: providerLabel.trim() || 'Specialist',
            marqueeEnabled,
            marqueeText: marqueeText.trim(),
            catalogTitle: catalogTitle.trim(),
            catalogBadge: catalogBadge.trim(),
            catalogSubtitle: catalogSubtitle.trim(),
            showWhatsApp,
            showHealthDisclaimer,
            googleMapsUrl: googleMapsUrl.trim(),
            socialLinks: {
              instagram: instagram.trim(),
              tiktok: tiktok.trim(),
              facebook: facebook.trim(),
              twitter: twitter.trim(),
            },
            tawkToEnabled,
            tawkToPropertyId: tawkToPropertyId.trim(),
            tawkToWidgetId: tawkToWidgetId.trim() || 'default',
            usePlatformTawkFallback,
            showcaseMedia: {
              enabled: showcaseEnabled,
              mode: showcaseMode,
              title: showcaseTitle.trim(),
              subtitle: showcaseSubtitle.trim(),
              videoUrl: showcaseVideoUrl.trim(),
              images: imagesList,
              autoSlide: true,
              intervalSec: 4,
            },
            seededReviews,
            emailSettings: {
              enabled: emailEnabled,
              smtpHost: smtpHost.trim(),
              smtpPort: Number(smtpPort) || 465,
              smtpUser: smtpUser.trim(),
              smtpPass: smtpPass.trim(),
              fromName: fromName.trim(),
              replyToEmail: replyToEmail.trim(),
            },
          },
        }),
      });

      updateVenueInList(res.venue);
      cacheVenueTheme(res.venue.slug, themeId);
      // If Venue Admin changed their own theme/logo, refresh their AdminShell theme cleanly!
      if (!isSuperAdmin) {
        await refreshUser();
      }
      setFeedback({ ok: true, msg: 'CMS Studio settings saved and published to storefront!' });
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    setEmailTestResult(null);
    try {
      const res = await apiFetch<{ ok: boolean; provider?: string; to?: string; latencyMs?: number; errorMessage?: string }>(
        '/diagnostics/test-email',
        {
          method: 'POST',
          body: JSON.stringify({ to: testEmailTo.trim() || undefined }),
        }
      );
      setEmailTestResult(
        res.ok
          ? { ok: true, msg: `Delivered to ${res.to} via ${res.provider} (${res.latencyMs}ms)` }
          : { ok: false, msg: res.errorMessage || 'Test email failed' }
      );
    } catch (err) {
      setEmailTestResult({ ok: false, msg: err instanceof Error ? err.message : 'Test failed' });
    } finally {
      setTestingEmail(false);
    }
  };

  const mapPreview = resolveGoogleMapsEmbed(googleMapsUrl, [address, city, country]);

  return (
    <div className="pb-12">
      <AdminVenueHeaderBar
        title="CMS Studio"
        subtitle="Customize storefront visuals, logo, hero photography, Google Maps location, Tawk.to live chat, and email notifications."
        badge="Storefront Builder"
        venues={venues}
        selectedVenue={selectedVenue}
        selectedVenueId={selectedVenueId}
        onSelectVenue={setSelectedVenueId}
      />

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin v-accent-text" />
        </div>
      ) : !selectedVenue ? (
        <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No venue available.
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6 text-xs">
          {/* Sub-Tabs + Save Button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'branding', label: 'Branding & Hero', icon: Palette },
                  { id: 'media', label: 'Showcase & Reviews', icon: Video },
                  { id: 'location', label: 'Location & Google Maps', icon: MapPin },
                  { id: 'channels', label: 'Channels, Tawk.to & Email', icon: Mail },
                  { id: 'policies', label: 'Deposit & Policies', icon: ShieldCheck },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 transition ${
                      subTab === t.id
                        ? 'bg-brand-600'
                        : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold inline-flex items-center gap-1.5 shadow-lg"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save CMS Changes'}
            </button>
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-xl border flex items-center gap-2 ${
                feedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{feedback.msg}</span>
            </div>
          )}

          {/* TAB 1: BRANDING, HERO & THEME */}
          {subTab === 'branding' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ImageUploadWidget
                  label="Navbar Brand Logo (Cloudinary CDN)"
                  folder="logos"
                  currentImageUrl={logoUrl}
                  onUploadSuccess={setLogoUrl}
                  aspectClass="aspect-video max-h-40"
                />
                <div className="space-y-2">
                  <ImageUploadWidget
                    label="Hero Banner Photograph (Cloudinary CDN)"
                    folder="heroes"
                    currentImageUrl={coverImageUrl}
                    onUploadSuccess={setCoverImageUrl}
                    aspectClass="aspect-video max-h-40"
                  />
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {Object.entries(STOCK_BOOKING_MEDIA).map(([k, item]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setCoverImageUrl(item.hero)}
                        className="w-12 h-8 rounded-md overflow-hidden border border-slate-800 hover:border-emerald-500 shrink-0"
                        title={`Use ${item.label} Hero`}
                      >
                        <img src={item.hero} alt={item.label} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Venue Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Business Type / Niche Label</label>
                  <input
                    value={businessTypeLabel}
                    onChange={(e) => setBusinessTypeLabel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Operating Currency</label>
                  <select
                    value={useCustomCurrency ? '__CUSTOM__' : operatingCurrency}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__CUSTOM__') {
                        setUseCustomCurrency(true);
                      } else {
                        setUseCustomCurrency(false);
                        setOperatingCurrency(val);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    {VENUE_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Custom Currency (Type code...)</option>
                  </select>
                  {useCustomCurrency && (
                    <div className="mt-2 space-y-1">
                      <input
                        value={customCurrencyInput}
                        onChange={(e) => {
                          const clean = normalizeCurrencyCode(e.target.value);
                          setCustomCurrencyInput(clean);
                          if (clean.length >= 2) {
                            setOperatingCurrency(clean);
                          }
                        }}
                        placeholder="e.g. RWF, AED, JPY, INR, CHF"
                        maxLength={6}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-emerald-500/40 text-white font-mono uppercase"
                      />
                      <span className="text-[10px] text-slate-400 block">
                        {normalizeCurrencyCode(customCurrencyInput).length >= 2
                          ? `Preview: ${formatVenueCurrency(1500, normalizeCurrencyCode(customCurrencyInput))}`
                          : 'Enter any ISO or custom 2–6 character currency code.'}
                      </span>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Provider / Specialist Title</label>
                  <input
                    value={providerLabel}
                    onChange={(e) => setProviderLabel(e.target.value)}
                    placeholder="Stylist, Artist, Doctor, Coach..."
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">Hero Headline / Tagline</label>
                  <input
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">Hero Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div className="sm:col-span-2 pt-3 border-t border-slate-800 space-y-2">
                  <label className="flex items-center gap-2 font-bold text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={marqueeEnabled}
                      onChange={(e) => setMarqueeEnabled(e.target.checked)}
                    />
                    Enable Moving Top Announcement Banner (Left-to-Right)
                  </label>
                  <input
                    value={marqueeText}
                    onChange={(e) => setMarqueeText(e.target.value)}
                    placeholder="Weekend slots open — Instant online confirmation"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Services Section Title</label>
                  <input
                    value={catalogTitle}
                    onChange={(e) => setCatalogTitle(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Services Section Badge</label>
                  <input
                    value={catalogBadge}
                    onChange={(e) => setCatalogBadge(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">Services Section Subtitle</label>
                  <input
                    value={catalogSubtitle}
                    onChange={(e) => setCatalogSubtitle(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              {/* Theme Picker (Applies ONLY to Storefront & Venue Admin — never alters SuperAdmin!) */}
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-white">Storefront Aesthetic Theme</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {VENUE_THEMES.map((t) => {
                    const selected = themeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setThemeId(t.id)}
                        className={`p-3 rounded-xl border text-left transition space-y-1.5 ${
                          selected
                            ? 'bg-slate-950 border-emerald-500 ring-1 ring-emerald-500/40'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{t.name}</span>
                          <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-400">
                            {t.isLight ? 'light' : 'dark'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {t.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-4 h-4 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <p className="text-[10px] text-slate-400 line-clamp-1">{t.bestFor}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SHOWCASE MEDIA & REVIEWS */}
          {subTab === 'media' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Portfolio Video / Image Slider</h3>
                  <label className="flex items-center gap-2 font-semibold text-white">
                    <input
                      type="checkbox"
                      checked={showcaseEnabled}
                      onChange={(e) => setShowcaseEnabled(e.target.checked)}
                    />
                    Show on Storefront
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Mode</label>
                    <select
                      value={showcaseMode}
                      onChange={(e) => setShowcaseMode(e.target.value as 'video' | 'slider')}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="slider">Auto Image Slider</option>
                      <option value="video">Promo Video (YouTube / Vimeo / MP4)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Section Title</label>
                    <input
                      value={showcaseTitle}
                      onChange={(e) => setShowcaseTitle(e.target.value)}
                      placeholder="Inside Our Studio"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                </div>

                {showcaseMode === 'video' ? (
                  <input
                    value={showcaseVideoUrl}
                    onChange={(e) => setShowcaseVideoUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=... or MP4 URL"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                ) : (
                  <div className="space-y-2">
                    <ImageUploadWidget
                      label="Upload Showcase Slide (appends to slider)"
                      folder="showcase"
                      onUploadSuccess={(url) => {
                        if (!url) return;
                        setShowcaseImagesText((prev) => (prev.trim() ? `${prev.trim()}\n${url}` : url));
                      }}
                      aspectClass="aspect-video max-h-36"
                    />
                    <textarea
                      rows={4}
                      value={showcaseImagesText}
                      onChange={(e) => setShowcaseImagesText(e.target.value)}
                      placeholder="One image URL per line..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                )}
              </div>

              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-sm font-bold text-white">Client Reviews Carousel ({seededReviews.length})</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSeededReviews((prev) => [
                          ...prev,
                          {
                            id: `rev-${Date.now()}-1`,
                            authorName: 'Amara Ochieng',
                            location: city || 'Nairobi',
                            rating: 5,
                            comment: `Seamless online booking and zero wait time at ${name}. Highly recommend!`,
                            avatarUrl: OPEN_SOURCE_REVIEW_AVATARS[0],
                            dateLabel: 'Verified Client',
                          },
                          {
                            id: `rev-${Date.now()}-2`,
                            authorName: 'Daniel Mwangi',
                            location: city || 'Nairobi',
                            rating: 5,
                            comment: `Instant calendar invite and amazing service from start to finish.`,
                            avatarUrl: OPEN_SOURCE_REVIEW_AVATARS[1],
                            dateLabel: 'Verified Client',
                          },
                        ])
                      }
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-bold inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Quick-Seed 2 Reviews
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSeededReviews((prev) => [
                          ...prev,
                          {
                            id: `rev-${Date.now()}`,
                            authorName: 'New Client',
                            rating: 5,
                            comment: '',
                            avatarUrl: OPEN_SOURCE_REVIEW_AVATARS[prev.length % OPEN_SOURCE_REVIEW_AVATARS.length],
                            dateLabel: 'Verified Client',
                          },
                        ])
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Review
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {seededReviews.map((rev, idx) => (
                    <div key={rev.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          value={rev.authorName}
                          onChange={(e) =>
                            setSeededReviews((p) =>
                              p.map((r, i) => (i === idx ? { ...r, authorName: e.target.value } : r))
                            )
                          }
                          placeholder="Client Name"
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                        />
                        <input
                          value={rev.location || ''}
                          onChange={(e) =>
                            setSeededReviews((p) =>
                              p.map((r, i) => (i === idx ? { ...r, location: e.target.value } : r))
                            )
                          }
                          placeholder="City"
                          className="w-32 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setSeededReviews((p) => p.filter((_, i) => i !== idx))}
                          className="p-1.5 text-rose-400 hover:bg-rose-500/15 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={rev.comment}
                        onChange={(e) =>
                          setSeededReviews((p) =>
                            p.map((r, i) => (i === idx ? { ...r, comment: e.target.value } : r))
                          )
                        }
                        placeholder="Client review text..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BASE LOCATION & GOOGLE MAPS */}
          {subTab === 'location' && (
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-cyan-400" />
                Venue Base Location &amp; Interactive Google Maps
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-3">
                  <label className="block text-slate-300 font-semibold mb-1">Street Address / Building</label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Westlands Square, Ring Road, 2nd Floor"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Country</label>
                  <input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Google Maps Link or Embed URL</label>
                  <input
                    value={googleMapsUrl}
                    onChange={(e) => setGoogleMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              {mapPreview && (
                <div className="rounded-2xl overflow-hidden border border-slate-800 h-64">
                  <iframe
                    title="Venue Google Maps Preview"
                    src={mapPreview.embedUrl}
                    className="w-full h-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CHANNELS, TAWK.TO & BREVO / CUSTOM EMAIL */}
          {subTab === 'channels' && (
            <div className="space-y-6">
              {/* WhatsApp & Socials */}
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">WhatsApp Concierge &amp; Social Profiles</h3>
                  <label className="flex items-center gap-2 font-semibold text-white">
                    <input
                      type="checkbox"
                      checked={showWhatsApp}
                      onChange={(e) => setShowWhatsApp(e.target.checked)}
                    />
                    Show WhatsApp Button
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    placeholder="WhatsApp Phone (+2547...)"
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Venue Contact / Reply-To Email"
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="Instagram URL"
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={tiktok}
                    onChange={(e) => setTiktok(e.target.value)}
                    placeholder="TikTok URL"
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={facebook}
                    onChange={(e) => setFacebook(e.target.value)}
                    placeholder="Facebook URL"
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={twitter}
                    onChange={(e) => setTwitter(e.target.value)}
                    placeholder="X / Twitter URL"
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              {/* Tawk.to Live Chat (with Platform Default Fallback) */}
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-cyan-400" />
                      Tawk.to Live Chat Widget
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Platform Default Tawk.to:{' '}
                      <strong className={platformPublic?.tawkTo?.enabled ? 'text-emerald-400' : 'text-amber-400'}>
                        {platformPublic?.tawkTo?.enabled ? 'ACTIVE (Ready as Fallback)' : 'Not configured in SuperAdmin Status'}
                      </strong>
                    </p>
                  </div>
                  <label className="flex items-center gap-2 font-semibold text-white">
                    <input
                      type="checkbox"
                      checked={usePlatformTawkFallback}
                      onChange={(e) => setUsePlatformTawkFallback(e.target.checked)}
                    />
                    Use Platform Default if Blank
                  </label>
                </div>

                <label className="flex items-center gap-2 font-semibold text-slate-300">
                  <input
                    type="checkbox"
                    checked={tawkToEnabled}
                    onChange={(e) => setTawkToEnabled(e.target.checked)}
                  />
                  Override with this venue's own Tawk.to account
                </label>

                {tawkToEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      value={tawkToPropertyId}
                      onChange={(e) => setTawkToPropertyId(e.target.value)}
                      placeholder="Venue Tawk.to Property ID"
                      className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                    <input
                      value={tawkToWidgetId}
                      onChange={(e) => setTawkToWidgetId(e.target.value)}
                      placeholder="Widget ID (default)"
                      className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Email Notifications (Platform Brevo Default + Optional Custom SMTP) */}
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Mail className="w-4 h-4 text-emerald-400" />
                      Booking Confirmation Emails &amp; Calendar Invites (.ics)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Default Relay:{' '}
                      <strong className={platformPublic?.brevoConfigured ? 'text-emerald-400' : 'text-amber-400'}>
                        {platformPublic?.brevoConfigured
                          ? `Platform Brevo Relay Active (${platformPublic.brevoSenderName})`
                          : 'Configure Platform Brevo Default in SuperAdmin Status'}
                      </strong>
                    </p>
                  </div>
                  <label className="flex items-center gap-2 font-semibold text-white">
                    <input
                      type="checkbox"
                      checked={emailEnabled}
                      onChange={(e) => setEmailEnabled(e.target.checked)}
                    />
                    Use Custom Venue SMTP Override
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    placeholder={`Display Sender Name (defaults to ${name})`}
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={replyToEmail}
                    onChange={(e) => setReplyToEmail(e.target.value)}
                    placeholder="Reply-To Email Address"
                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>

                {emailEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                    <input
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      placeholder="Custom SMTP Host"
                      className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                    <input
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(e.target.value)}
                      placeholder="Port (465 or 587)"
                      className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                    <input
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      placeholder="SMTP Username"
                      className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                    <div className="relative">
                      <input
                        type={showSmtpPass ? 'text' : 'password'}
                        value={smtpPass}
                        onChange={(e) => setSmtpPass(e.target.value)}
                        placeholder="SMTP Password / App Password"
                        className="w-full pl-3 pr-9 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSmtpPass((p) => !p)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                      >
                        {showSmtpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="Send test email to..."
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                  <button
                    type="button"
                    disabled={testingEmail}
                    onClick={() => void handleTestEmail()}
                    className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingEmail ? 'Sending...' : 'Send Live Test Email'}
                  </button>
                </div>
                {emailTestResult && (
                  <div
                    className={`p-3 rounded-xl border ${
                      emailTestResult.ok
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    {emailTestResult.msg}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: DEPOSIT & POLICIES */}
          {subTab === 'policies' && (
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Deposit Type</label>
                  <select
                    value={depositType}
                    onChange={(e) => setDepositType(e.target.value as 'PERCENTAGE' | 'FIXED')}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED">Fixed Amount ({operatingCurrency})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Deposit Value (0 = Pay at Venue)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={depositValue}
                    onChange={(e) => setDepositValue(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Cancellation Window (Hours)</label>
                  <input
                    type="number"
                    min={0}
                    value={cancellationWindowHrs}
                    onChange={(e) => setCancellationWindowHrs(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Cancellation Policy Text</label>
                <textarea
                  rows={3}
                  value={cancellationPolicy}
                  onChange={(e) => setCancellationPolicy(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={showHealthDisclaimer}
                  onChange={(e) => setShowHealthDisclaimer(e.target.checked)}
                />
                Require Client Health / Consent Checkbox during Booking
              </label>
            </div>
          )}
        </form>
      )}
    </div>
  );
};
