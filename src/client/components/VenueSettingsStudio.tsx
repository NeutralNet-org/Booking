import React, { useState } from 'react';
import {
  Palette,
  CreditCard,
  Mail,
  Save,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Plus,
  Trash2,
  Sparkles,
  Star,
  Video,
  Send,
  Eye,
  EyeOff,
} from 'lucide-react';
import { apiFetch, getAbsoluteApiUrl } from '../lib/api';
import {
  VENUE_THEMES,
  VENUE_CURRENCIES,
  OPEN_SOURCE_REVIEW_AVATARS,
  extractVenueExperienceConfig,
  applyVenueTheme,
  formatVenueCurrency,
  normalizeCurrencyCode,
  VenueThemeId,
  ExtendedCurrencyCode,
  VenueSeededReview,
  InspoUploadMode,
} from '../../shared/venueThemes';
import {
  extractVenuePaymentSettings,
  VenuePaymentSettings,
  DirectTransferChannel,
} from '../../shared/paymentConfig';

interface Props {
  venue: any;
  onVenueSaved: (updatedVenue: any) => void;
}

export const VenueSettingsStudio: React.FC<Props> = ({ venue, onVenueSaved }) => {
  const initialExp = extractVenueExperienceConfig(venue);
  const initialPay = extractVenuePaymentSettings(venue.paymentInstructions);

  const [subTab, setSubTab] = useState<'theme' | 'payments' | 'email'>('theme');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Core Venue Identity & Policy
  const [name, setName] = useState<string>(venue.name || '');
  const [tagline, setTagline] = useState<string>(venue.tagline || '');
  const [description, setDescription] = useState<string>(venue.description || '');
  const [logoUrl, setLogoUrl] = useState<string>(venue.logoUrl || '');
  const [whatsappPhone, setWhatsappPhone] = useState<string>(venue.whatsappPhone || '');
  const [contactEmail, setContactEmail] = useState<string>(venue.contactEmail || '');
  const [address, setAddress] = useState<string>(venue.address || '');
  const [city, setCity] = useState<string>(venue.city || '');
  const [country, setCountry] = useState<string>(venue.country || '');
  const [depositType, setDepositType] = useState<'PERCENTAGE' | 'FIXED'>(venue.depositType || 'PERCENTAGE');
  const [depositValue, setDepositValue] = useState<string>(String(venue.depositValue ?? 25));
  const [cancellationWindowHrs, setCancellationWindowHrs] = useState<string>(
    String(venue.cancellationWindowHrs ?? 24)
  );
  const [cancellationPolicy, setCancellationPolicy] = useState<string>(venue.cancellationPolicy || '');

  // Theme & Experience State
  const [themeId, setThemeId] = useState<VenueThemeId>(initialExp.themeId);
  const [operatingCurrency, setOperatingCurrency] = useState<ExtendedCurrencyCode>(
    initialExp.operatingCurrency
  );
  const [useCustomCurrency, setUseCustomCurrency] = useState<boolean>(
    !VENUE_CURRENCIES.some((c) => c.code === initialExp.operatingCurrency)
  );
  const [customCurrencyInput, setCustomCurrencyInput] = useState<string>(
    VENUE_CURRENCIES.some((c) => c.code === initialExp.operatingCurrency)
      ? ''
      : initialExp.operatingCurrency
  );
  const [businessTypeLabel, setBusinessTypeLabel] = useState(initialExp.businessTypeLabel);
  const [providerLabel, setProviderLabel] = useState(initialExp.providerLabel);
  const [marqueeEnabled, setMarqueeEnabled] = useState(initialExp.marqueeEnabled);
  const [marqueeText, setMarqueeText] = useState(initialExp.marqueeText);
  const [catalogTitle, setCatalogTitle] = useState(initialExp.catalogTitle);
  const [catalogBadge, setCatalogBadge] = useState(initialExp.catalogBadge);
  const [catalogSubtitle, setCatalogSubtitle] = useState(initialExp.catalogSubtitle);
  const [serviceLayout, setServiceLayout] = useState<'list' | 'grid'>(initialExp.serviceLayout);
  const [showWhatsApp, setShowWhatsApp] = useState(initialExp.showWhatsApp);
  const [showHealthDisclaimer, setShowHealthDisclaimer] = useState(initialExp.showHealthDisclaimer);
  const [inspoUploadMode, setInspoUploadMode] = useState<InspoUploadMode>(initialExp.inspoUploadMode);
  const [inspoUploadLabel, setInspoUploadLabel] = useState<string>(initialExp.inspoUploadLabel);

  // Showcase Media (Video or Auto/Manual Image Slider)
  const [showcaseEnabled, setShowcaseEnabled] = useState(initialExp.showcaseMedia.enabled);
  const [showcaseMode, setShowcaseMode] = useState<'video' | 'slider'>(initialExp.showcaseMedia.mode);
  const [showcaseTitle, setShowcaseTitle] = useState(initialExp.showcaseMedia.title || '');
  const [showcaseVideoUrl, setShowcaseVideoUrl] = useState(initialExp.showcaseMedia.videoUrl || '');
  const [showcaseImagesText, setShowcaseImagesText] = useState(
    (initialExp.showcaseMedia.images || []).join('\n')
  );
  const [showcaseAutoSlide, setShowcaseAutoSlide] = useState(initialExp.showcaseMedia.autoSlide);

  // Seeded Reviews Carousel
  const [seededReviews, setSeededReviews] = useState<VenueSeededReview[]>(initialExp.seededReviews);

  // Decoupled Payments State
  const [paySettings, setPaySettings] = useState<VenuePaymentSettings>(initialPay);

  // Email Settings + Live Test Diagnostic
  const [emailEnabled, setEmailEnabled] = useState(Boolean(initialExp.emailSettings?.enabled));
  const [smtpHost, setSmtpHost] = useState(initialExp.emailSettings?.smtpHost || '');
  const [smtpPort, setSmtpPort] = useState(String(initialExp.emailSettings?.smtpPort || 465));
  const [smtpUser, setSmtpUser] = useState(initialExp.emailSettings?.smtpUser || '');
  const [smtpPass, setSmtpPass] = useState(initialExp.emailSettings?.smtpPass || '');
  const [fromName, setFromName] = useState(initialExp.emailSettings?.fromName || '');
  const [replyToEmail, setReplyToEmail] = useState(initialExp.emailSettings?.replyToEmail || '');
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailTestResult, setEmailTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});

  const toggleSecret = (key: string) => {
    setRevealedSecrets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleQuickSeedReviews = () => {
    const samples: VenueSeededReview[] = [
      {
        id: `rev-${Date.now()}-1`,
        authorName: 'Amelia Clarke',
        location: 'London',
        rating: 5,
        comment: `Effortless online booking and zero wait time at ${name}. Easily the best studio experience I have had.`,
        avatarUrl: OPEN_SOURCE_REVIEW_AVATARS[0],
        dateLabel: 'Verified Client',
      },
      {
        id: `rev-${Date.now()}-2`,
        authorName: 'Marcus Reid',
        location: 'Manchester',
        rating: 5,
        comment: `Booked in under a minute, got my calendar invite straight away, and the attention to detail was unmatched.`,
        avatarUrl: OPEN_SOURCE_REVIEW_AVATARS[1],
        dateLabel: 'Verified Client',
      },
      {
        id: `rev-${Date.now()}-3`,
        authorName: 'Sofia Alvarez',
        location: 'Bristol',
        rating: 5,
        comment: `Loved how smooth the deposit & reminder process was. Already scheduled my next visit!`,
        avatarUrl: OPEN_SOURCE_REVIEW_AVATARS[2],
        dateLabel: 'Verified Client',
      },
    ];
    setSeededReviews((prev) => [...prev, ...samples]);
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const effectiveCurrency =
        normalizeCurrencyCode(useCustomCurrency ? customCurrencyInput : operatingCurrency) ||
        venue.currency ||
        'USD';
      const validPrismaCurrencies = ['USD', 'EUR', 'GBP', 'AUD', 'CAD'];
      const prismaCurrency = validPrismaCurrencies.includes(effectiveCurrency)
        ? effectiveCurrency
        : venue.currency || 'USD';

      const imagesList = showcaseImagesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const nextThemeConfig = {
        ...(venue.themeConfig || {}),
        themeId,
        operatingCurrency: effectiveCurrency,
        businessTypeLabel: businessTypeLabel.trim(),
        providerLabel: providerLabel.trim() || 'Specialist',
        marqueeEnabled,
        marqueeText: marqueeText.trim(),
        catalogTitle: catalogTitle.trim(),
        catalogBadge: catalogBadge.trim(),
        catalogSubtitle: catalogSubtitle.trim(),
        serviceLayout,
        showWhatsApp,
        showHealthDisclaimer,
        inspoUploadMode,
        inspoUploadLabel: inspoUploadLabel.trim() || 'Upload Inspo / Reference Photo',
        seededReviews,
        showcaseMedia: {
          enabled: showcaseEnabled,
          mode: showcaseMode,
          title: showcaseTitle.trim(),
          videoUrl: showcaseVideoUrl.trim(),
          images: imagesList,
          autoSlide: showcaseAutoSlide,
          intervalSec: 4,
        },
        emailSettings: {
          enabled: emailEnabled,
          smtpHost: smtpHost.trim(),
          smtpPort: Number(smtpPort) || 465,
          smtpUser: smtpUser.trim(),
          smtpPass: smtpPass,
          fromName: fromName.trim(),
          replyToEmail: replyToEmail.trim(),
        },
      };

      const nextPaymentInstructions = {
        ...(venue.paymentInstructions || {}),
        paymentSettings: paySettings,
      };

      const res = await apiFetch<{ venue: any }>(`/venues/${venue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          logoUrl: logoUrl.trim() || null,
          currency: prismaCurrency,
          depositType,
          depositValue: Math.max(0, Number(depositValue) || 0),
          cancellationWindowHrs: Math.max(0, Number(cancellationWindowHrs) || 0),
          cancellationPolicy: cancellationPolicy.trim(),
          whatsappPhone: whatsappPhone.trim(),
          contactEmail: contactEmail.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          country: country.trim() || 'United Kingdom',
          themeConfig: nextThemeConfig,
          paymentInstructions: nextPaymentInstructions,
        }),
      });

      applyVenueTheme(themeId);
      onVenueSaved(res.venue);
      setFeedback({ type: 'success', msg: 'Venue theme, business settings & payment gateways saved!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Failed to save venue settings',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    setEmailTestResult(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        provider?: string;
        to?: string;
        latencyMs?: number;
        errorMessage?: string;
      }>('/diagnostics/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: testEmailTo.trim() || undefined }),
      });
      if (res.ok) {
        setEmailTestResult({
          ok: true,
          msg: `Test email sent to ${res.to} via ${res.provider} (${res.latencyMs}ms)`,
        });
      } else {
        setEmailTestResult({
          ok: false,
          msg: res.errorMessage || 'Email test failed',
        });
      }
    } catch (err) {
      setEmailTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Email diagnostic failed',
      });
    } finally {
      setTestingEmail(false);
    }
  };

  const origin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://haveyourshop.online';

  return (
    <form onSubmit={handleSaveAll} className="space-y-6">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-2 rounded-2xl">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('theme')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              subTab === 'theme'
                ? 'bg-brand-600'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Palette className="w-3.5 h-3.5" /> Theme, Branding &amp; Experience
          </button>
          <button
            type="button"
            onClick={() => setSubTab('payments')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              subTab === 'payments'
                ? 'bg-brand-600'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" /> Decoupled Payment Gateways
          </button>
          <button
            type="button"
            onClick={() => setSubTab('email')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              subTab === 'email'
                ? 'bg-brand-600'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> Email &amp; Live Diagnostics
          </button>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save All Changes'}
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* TAB 1: THEME, BUSINESS FLEXIBILITY, MARQUEE, SHOWCASE & REVIEWS */}
      {subTab === 'theme' && (
        <div className="space-y-6">
          {/* 9-Theme Selector */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Palette className="w-4 h-4 v-accent-text" />
                Select Storefront &amp; Admin Theme (9 Palettes)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Automatically synchronizes across your live booking storefront, admin dashboard, and branded login page.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {VENUE_THEMES.map((t) => {
                const active = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setThemeId(t.id);
                      applyVenueTheme(t.id);
                    }}
                    className={`p-3.5 rounded-xl border text-left transition space-y-2 ${
                      active
                        ? 'bg-slate-950 border-brand-500 ring-1 ring-brand-500/40'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {t.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-4 h-4 rounded-full border border-white/25"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {t.isLight ? 'Light' : 'Dark'}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">{t.name}</div>
                      <div className="text-[11px] text-slate-400 line-clamp-1">{t.tagline}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Flexible Business Identity & Deposit Policy */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h3 className="text-sm font-bold text-white">
              Flexible Business Identity, Currency &amp; Deposit Policy
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Business Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Custom Business Type Label (Any Booking Vertical)
                </label>
                <input
                  value={businessTypeLabel}
                  onChange={(e) => setBusinessTypeLabel(e.target.value)}
                  placeholder="e.g. Dental Clinic, Photography Studio, Barbershop, Auto Detailing"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Provider / Staff Terminology
                </label>
                <input
                  value={providerLabel}
                  onChange={(e) => setProviderLabel(e.target.value)}
                  placeholder="e.g. Specialist, Barber, Stylist, Doctor, Trainer, Photographer"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Operating Currency</label>
                <select
                  value={useCustomCurrency ? '__CUSTOM__' : operatingCurrency}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__CUSTOM__') {
                      setUseCustomCurrency(true);
                    } else {
                      setUseCustomCurrency(false);
                      setOperatingCurrency(val as ExtendedCurrencyCode);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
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
                          setOperatingCurrency(clean as ExtendedCurrencyCode);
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
                <label className="block text-slate-400 mb-1">Deposit Rule Type</label>
                <select
                  value={depositType}
                  onChange={(e) => setDepositType(e.target.value as 'PERCENTAGE' | 'FIXED')}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="PERCENTAGE">Percentage of Service Price (%)</option>
                  <option value="FIXED">Fixed Booking Deposit Amount</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Deposit Value (Set 0 for No Upfront Deposit)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={depositValue}
                  onChange={(e) => setDepositValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Tagline / Hero Headline</label>
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Logo Image URL (Optional)</label>
                <input
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">WhatsApp Phone</label>
                <input
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  placeholder="+44 7700 900123"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Cancellation Window (Hours)</label>
                <input
                  type="number"
                  min={0}
                  value={cancellationWindowHrs}
                  onChange={(e) => setCancellationWindowHrs(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Street Address</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="221B Baker Street"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="London"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Country</label>
                  <input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="United Kingdom"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">About / Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Cancellation &amp; Deposit Policy Text</label>
                <textarea
                  rows={2}
                  value={cancellationPolicy}
                  onChange={(e) => setCancellationPolicy(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-2 border-t border-slate-800 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showWhatsApp}
                  onChange={(e) => setShowWhatsApp(e.target.checked)}
                />
                <span className="text-slate-200">Show WhatsApp Concierge Button</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showHealthDisclaimer}
                  onChange={(e) => setShowHealthDisclaimer(e.target.checked)}
                />
                <span className="text-slate-200">Require Booking Policy / Disclaimer Checkbox</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">
                  Client &ldquo;Upload Inspo&rdquo; Image Policy
                </label>
                <select
                  value={inspoUploadMode}
                  onChange={(e) => setInspoUploadMode(e.target.value as InspoUploadMode)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="service">Per-Service Setting (Only services with Inspo enabled)</option>
                  <option value="always">Always Show (Optional for all services)</option>
                  <option value="required">Always Show &amp; Mandatory (Required to book)</option>
                  <option value="disabled">Disabled (Hide Inspo upload everywhere)</option>
                </select>
              </div>
              {inspoUploadMode !== 'disabled' && (
                <div>
                  <label className="block text-slate-400 mb-1">
                    Inspo Upload Prompt Label
                  </label>
                  <input
                    value={inspoUploadLabel}
                    onChange={(e) => setInspoUploadLabel(e.target.value)}
                    placeholder="Upload Inspo / Reference Photo"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Animated Marquee + Editable Menu Titles + Layout */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 v-accent-text" />
              Moving Announcement Marquee &amp; Service Menu Layout
            </h3>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={marqueeEnabled}
                onChange={(e) => setMarqueeEnabled(e.target.checked)}
              />
              <span className="text-white font-semibold">
                Enable Left-to-Right Moving Top Banner
              </span>
            </label>
            {marqueeEnabled && (
              <input
                value={marqueeText}
                onChange={(e) => setMarqueeText(e.target.value)}
                placeholder="✨ Welcome! Instant Online Booking • Deposit Protected • Free 24h Reschedule"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div>
                <label className="block text-slate-400 mb-1">Service Menu Heading</label>
                <input
                  value={catalogTitle}
                  onChange={(e) => setCatalogTitle(e.target.value)}
                  placeholder="Service Menu & Instant Booking"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Menu Badge</label>
                <input
                  value={catalogBadge}
                  onChange={(e) => setCatalogBadge(e.target.value)}
                  placeholder="Instant Booking"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Service Card Display</label>
                <select
                  value={serviceLayout}
                  onChange={(e) => setServiceLayout(e.target.value as 'list' | 'grid')}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="list">Single Column Stacked List (Default)</option>
                  <option value="grid">2-Column Side-by-Side Grid</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-slate-400 mb-1">Service Menu Subtitle</label>
                <input
                  value={catalogSubtitle}
                  onChange={(e) => setCatalogSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>
          </div>

          {/* Optional Pre-Services Video or Portfolio Image Slider */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Video className="w-4 h-4 v-accent-text" />
                Optional Pre-Services Video / Portfolio Image Slider
              </h3>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showcaseEnabled}
                  onChange={(e) => setShowcaseEnabled(e.target.checked)}
                />
                <span className="font-semibold text-white">Enable Showcase</span>
              </label>
            </div>
            {showcaseEnabled && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Showcase Mode</label>
                    <select
                      value={showcaseMode}
                      onChange={(e) => setShowcaseMode(e.target.value as 'video' | 'slider')}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="slider">Portfolio Image Slider (Auto / Manual)</option>
                      <option value="video">Showcase Video (YouTube / Vimeo / MP4)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Section Title (Optional)</label>
                    <input
                      value={showcaseTitle}
                      onChange={(e) => setShowcaseTitle(e.target.value)}
                      placeholder="e.g. Recent Transformations & Studio Tour"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                </div>
                {showcaseMode === 'video' ? (
                  <div>
                    <label className="block text-slate-400 mb-1">Video URL</label>
                    <input
                      value={showcaseVideoUrl}
                      onChange={(e) => setShowcaseVideoUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=... or direct .mp4 URL"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-slate-400 mb-1">
                        Slide Image URLs (one URL per line)
                      </label>
                      <textarea
                        rows={3}
                        value={showcaseImagesText}
                        onChange={(e) => setShowcaseImagesText(e.target.value)}
                        placeholder={'https://images.unsplash.com/...\nhttps://images.unsplash.com/...'}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono text-[11px]"
                      />
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showcaseAutoSlide}
                        onChange={(e) => setShowcaseAutoSlide(e.target.checked)}
                      />
                      <span className="text-slate-300">Auto-slide images every 4 seconds</span>
                    </label>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Client Reviews Carousel Seed Editor */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  Client Reviews Carousel (&ldquo;What some of our clients say&rdquo;)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Displayed as a horizontal auto-sliding flex strip directly above your service menu.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleQuickSeedReviews}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold"
                >
                  + Quick Seed 3 Reviews
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSeededReviews((prev) => [
                      ...prev,
                      {
                        id: `rev-${Date.now()}`,
                        authorName: '',
                        rating: 5,
                        comment: '',
                        location: '',
                        avatarUrl:
                          OPEN_SOURCE_REVIEW_AVATARS[prev.length % OPEN_SOURCE_REVIEW_AVATARS.length],
                        dateLabel: 'Verified Client',
                      },
                    ])
                  }
                  className="px-3 py-1.5 rounded-lg bg-brand-600 font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Review
                </button>
              </div>
            </div>

            {seededReviews.length > 0 && (
              <div className="space-y-2.5">
                {seededReviews.map((rev, idx) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      value={rev.authorName}
                      onChange={(e) =>
                        setSeededReviews((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, authorName: e.target.value } : r))
                        )
                      }
                      placeholder="Client Name"
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                    <input
                      value={rev.location || ''}
                      onChange={(e) =>
                        setSeededReviews((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, location: e.target.value } : r))
                        )
                      }
                      placeholder="City"
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                    <input
                      value={rev.comment}
                      onChange={(e) =>
                        setSeededReviews((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, comment: e.target.value } : r))
                        )
                      }
                      placeholder="Client testimonial quote..."
                      className="sm:col-span-6 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setSeededReviews((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 justify-self-end"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DECOUPLED PER-VENUE PAYMENT GATEWAYS */}
      {subTab === 'payments' && (
        <div className="space-y-5 text-xs">
          {/* 1. Paystack (Dual Live & Test Key Slots + Universal Multi-Venue Webhook) */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-bold text-white">Paystack Cards &amp; Digital Payments</h4>
                <p className="text-slate-400 text-[11px]">
                  Visa, Mastercard, Verve, Apple Pay &amp; Bank Transfers (USD, KES, NGN, GHS, ZAR)
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paySettings.paystack.enabled}
                    onChange={(e) =>
                      setPaySettings({
                        ...paySettings,
                        paystack: { ...paySettings.paystack, enabled: e.target.checked },
                      })
                    }
                  />
                  <span className="font-bold text-white">Enable</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setPaySettings({
                      ...paySettings,
                      paystack: { ...paySettings.paystack, testMode: !paySettings.paystack.testMode },
                    })
                  }
                  className={`px-3 py-1 rounded-full font-mono font-bold border ${
                    paySettings.paystack.testMode
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-400'
                      : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                  }`}
                >
                  {paySettings.paystack.testMode ? '🧪 Sandbox Mode' : '⚡ Live Mode'}
                </button>
              </div>
            </div>

            {paySettings.paystack.enabled && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      !paySettings.paystack.testMode
                        ? 'bg-emerald-500/5 border-emerald-500/40'
                        : 'bg-slate-950 border-slate-800 opacity-80'
                    }`}
                  >
                    <span className="font-bold text-white block">
                      Live Production Keys {!paySettings.paystack.testMode && '(Active)'}
                    </span>
                    <input
                      value={paySettings.paystack.livePublicKey || ''}
                      onChange={(e) =>
                        setPaySettings({
                          ...paySettings,
                          paystack: { ...paySettings.paystack, livePublicKey: e.target.value },
                        })
                      }
                      placeholder="pk_live_..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                    />
                    <div className="relative">
                      <input
                        type={revealedSecrets.paystackLive ? 'text' : 'password'}
                        value={paySettings.paystack.liveSecretKey || ''}
                        onChange={(e) =>
                          setPaySettings({
                            ...paySettings,
                            paystack: { ...paySettings.paystack, liveSecretKey: e.target.value },
                          })
                        }
                        placeholder="sk_live_..."
                        className="w-full pl-3 pr-9 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSecret('paystackLive')}
                        aria-label={revealedSecrets.paystackLive ? 'Hide live secret key' : 'Show live secret key'}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-white transition"
                      >
                        {revealedSecrets.paystackLive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      paySettings.paystack.testMode
                        ? 'bg-amber-500/5 border-amber-500/40'
                        : 'bg-slate-950 border-slate-800 opacity-80'
                    }`}
                  >
                    <span className="font-bold text-white block">
                      Sandbox / Test Keys {paySettings.paystack.testMode && '(Active)'}
                    </span>
                    <input
                      value={paySettings.paystack.testPublicKey || ''}
                      onChange={(e) =>
                        setPaySettings({
                          ...paySettings,
                          paystack: { ...paySettings.paystack, testPublicKey: e.target.value },
                        })
                      }
                      placeholder="pk_test_... (optional — blank uses built-in simulator)"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                    />
                    <div className="relative">
                      <input
                        type={revealedSecrets.paystackTest ? 'text' : 'password'}
                        value={paySettings.paystack.testSecretKey || ''}
                        onChange={(e) =>
                          setPaySettings({
                            ...paySettings,
                            paystack: { ...paySettings.paystack, testSecretKey: e.target.value },
                          })
                        }
                        placeholder="sk_test_..."
                        className="w-full pl-3 pr-9 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSecret('paystackTest')}
                        aria-label={revealedSecrets.paystackTest ? 'Hide test secret key' : 'Show test secret key'}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-white transition"
                      >
                        {revealedSecrets.paystackTest ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Copyable Callback + Multi-Venue Webhook URLs */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-emerald-400 block">
                        Paystack Callback URL
                      </span>
                      <code className="text-[11px] text-slate-300 font-mono truncate block">
                        {origin}/v/{venue.slug}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`${origin}/v/${venue.slug}`, 'ps-cb')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white shrink-0 inline-flex items-center gap-1"
                    >
                      {copiedKey === 'ps-cb' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'ps-cb' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-cyan-400 block">
                        Universal Multi-Venue Webhook URL
                      </span>
                      <code className="text-[11px] text-slate-300 font-mono truncate block">
                        {getAbsoluteApiUrl('/webhooks/paystack')}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(getAbsoluteApiUrl('/webhooks/paystack'), 'ps-wh')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white shrink-0 inline-flex items-center gap-1"
                    >
                      {copiedKey === 'ps-wh' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'ps-wh' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. M-Pesa STK Push (Kenya) */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-white">M-Pesa STK Push (Kenya)</h4>
                <p className="text-slate-400 text-[11px]">
                  Instant mobile prompt via PayHero Kenya or Safaricom Daraja
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paySettings.mpesa.enabled}
                    onChange={(e) =>
                      setPaySettings({
                        ...paySettings,
                        mpesa: { ...paySettings.mpesa, enabled: e.target.checked },
                      })
                    }
                  />
                  <span className="font-bold text-white">Enable</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setPaySettings({
                      ...paySettings,
                      mpesa: { ...paySettings.mpesa, testMode: !paySettings.mpesa.testMode },
                    })
                  }
                  className={`px-3 py-1 rounded-full font-mono font-bold border ${
                    paySettings.mpesa.testMode
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-400'
                      : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                  }`}
                >
                  {paySettings.mpesa.testMode ? '🧪 Sandbox Mode' : '⚡ Live Mode'}
                </button>
              </div>
            </div>

            {paySettings.mpesa.enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
                <select
                  value={paySettings.mpesa.provider}
                  onChange={(e) =>
                    setPaySettings({
                      ...paySettings,
                      mpesa: { ...paySettings.mpesa, provider: e.target.value as 'PAYHERO' | 'DARAJA' },
                    })
                  }
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="PAYHERO">PayHero Kenya (Instant)</option>
                  <option value="DARAJA">Safaricom Daraja</option>
                </select>
                <input
                  value={paySettings.mpesa.payheroChannelId || paySettings.mpesa.shortcode || ''}
                  onChange={(e) =>
                    setPaySettings({
                      ...paySettings,
                      mpesa: {
                        ...paySettings.mpesa,
                        payheroChannelId: e.target.value,
                        shortcode: e.target.value,
                      },
                    })
                  }
                  placeholder={paySettings.mpesa.provider === 'PAYHERO' ? 'PayHero Channel ID' : 'Till / Paybill Shortcode'}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
                <div className="relative">
                  <input
                    type={revealedSecrets.mpesaSecret ? 'text' : 'password'}
                    value={paySettings.mpesa.payheroApiKey || paySettings.mpesa.consumerSecret || ''}
                    onChange={(e) =>
                      setPaySettings({
                        ...paySettings,
                        mpesa: {
                          ...paySettings.mpesa,
                          payheroApiKey: e.target.value,
                          consumerSecret: e.target.value,
                        },
                      })
                    }
                    placeholder={paySettings.mpesa.provider === 'PAYHERO' ? 'PayHero Basic Auth Token' : 'Daraja Consumer Secret'}
                    className="w-full pl-3 pr-9 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => toggleSecret('mpesaSecret')}
                    aria-label={revealedSecrets.mpesaSecret ? 'Hide M-Pesa secret' : 'Show M-Pesa secret'}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-white transition"
                  >
                    {revealedSecrets.mpesaSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Stripe, PayPal & Pay at Venue */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Stripe Cards</span>
                <input
                  type="checkbox"
                  checked={paySettings.stripe.enabled}
                  onChange={(e) =>
                    setPaySettings({
                      ...paySettings,
                      stripe: { ...paySettings.stripe, enabled: e.target.checked },
                    })
                  }
                />
              </div>
              {paySettings.stripe.enabled && (
                <div className="space-y-2">
                  <input
                    value={paySettings.stripe.publishableKey || ''}
                    onChange={(e) =>
                      setPaySettings({
                        ...paySettings,
                        stripe: { ...paySettings.stripe, publishableKey: e.target.value },
                      })
                    }
                    placeholder="pk_live_... or pk_test_..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                  <div className="relative">
                    <input
                      type={revealedSecrets.stripeSecret ? 'text' : 'password'}
                      value={paySettings.stripe.secretKey || ''}
                      onChange={(e) =>
                        setPaySettings({
                          ...paySettings,
                          stripe: { ...paySettings.stripe, secretKey: e.target.value },
                        })
                      }
                      placeholder="sk_live_... or sk_test_..."
                      className="w-full pl-2.5 pr-8 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => toggleSecret('stripeSecret')}
                      aria-label={revealedSecrets.stripeSecret ? 'Hide Stripe secret key' : 'Show Stripe secret key'}
                      className="absolute right-2 top-1.5 text-slate-400 hover:text-white transition"
                    >
                      {revealedSecrets.stripeSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">PayPal International</span>
                <input
                  type="checkbox"
                  checked={paySettings.paypal.enabled}
                  onChange={(e) =>
                    setPaySettings({
                      ...paySettings,
                      paypal: { ...paySettings.paypal, enabled: e.target.checked },
                    })
                  }
                />
              </div>
              {paySettings.paypal.enabled && (
                <div className="space-y-2">
                  <input
                    value={paySettings.paypal.clientId || ''}
                    onChange={(e) =>
                      setPaySettings({
                        ...paySettings,
                        paypal: { ...paySettings.paypal, clientId: e.target.value },
                      })
                    }
                    placeholder="PayPal Client ID"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                  <div className="relative">
                    <input
                      type={revealedSecrets.paypalSecret ? 'text' : 'password'}
                      value={paySettings.paypal.secret || ''}
                      onChange={(e) =>
                        setPaySettings({
                          ...paySettings,
                          paypal: { ...paySettings.paypal, secret: e.target.value },
                        })
                      }
                      placeholder="PayPal Secret"
                      className="w-full pl-2.5 pr-8 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => toggleSecret('paypalSecret')}
                      aria-label={revealedSecrets.paypalSecret ? 'Hide PayPal secret' : 'Show PayPal secret'}
                      className="absolute right-2 top-1.5 text-slate-400 hover:text-white transition"
                    >
                      {revealedSecrets.paypalSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Pay at Venue ($0 Deposit)</span>
                <input
                  type="checkbox"
                  checked={paySettings.payAtVenue.enabled}
                  onChange={(e) =>
                    setPaySettings({
                      ...paySettings,
                      payAtVenue: { enabled: e.target.checked },
                    })
                  }
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Allow clients to reserve a slot immediately and pay in person at their appointment.
              </p>
            </div>
          </div>

          {/* 4. Direct Transfer / Proof of Payment Channels */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-bold text-white">
                  Direct Account Transfer &amp; Proof of Payment Channels
                </h4>
                <p className="text-[11px] text-slate-400">
                  Only enabled channels with account details appear as click-to-reveal buttons during client booking.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paySettings.proofOfPayment.enabled}
                    onChange={(e) =>
                      setPaySettings({
                        ...paySettings,
                        proofOfPayment: {
                          ...paySettings.proofOfPayment,
                          enabled: e.target.checked,
                        },
                      })
                    }
                  />
                  <span className="font-bold text-white">Enable</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const nextCh: DirectTransferChannel = {
                      id: `custom_${Date.now()}`,
                      name: 'Custom Transfer',
                      enabled: true,
                      accountDetails: '',
                      accountName: '',
                      showAccountName: true,
                      instructions: 'Include your Booking Reference in the transfer memo.',
                    };
                    setPaySettings({
                      ...paySettings,
                      proofOfPayment: {
                        ...paySettings.proofOfPayment,
                        channels: [...paySettings.proofOfPayment.channels, nextCh],
                      },
                    });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Mode
                </button>
              </div>
            </div>

            {paySettings.proofOfPayment.enabled && (
              <div className="space-y-2.5">
                {paySettings.proofOfPayment.channels.map((ch, idx) => (
                  <div
                    key={ch.id}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <label className="sm:col-span-3 flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ch.enabled}
                        onChange={(e) =>
                          setPaySettings({
                            ...paySettings,
                            proofOfPayment: {
                              ...paySettings.proofOfPayment,
                              channels: paySettings.proofOfPayment.channels.map((item, i) =>
                                i === idx ? { ...item, enabled: e.target.checked } : item
                              ),
                            },
                          })
                        }
                      />
                      <input
                        value={ch.name}
                        onChange={(e) =>
                          setPaySettings({
                            ...paySettings,
                            proofOfPayment: {
                              ...paySettings.proofOfPayment,
                              channels: paySettings.proofOfPayment.channels.map((item, i) =>
                                i === idx ? { ...item, name: e.target.value } : item
                              ),
                            },
                          })
                        }
                        className="w-full bg-transparent text-white font-bold focus:outline-none"
                      />
                    </label>
                    <input
                      value={ch.accountDetails}
                      onChange={(e) =>
                        setPaySettings({
                          ...paySettings,
                          proofOfPayment: {
                            ...paySettings.proofOfPayment,
                            channels: paySettings.proofOfPayment.channels.map((item, i) =>
                              i === idx ? { ...item, accountDetails: e.target.value } : item
                            ),
                          },
                        })
                      }
                      placeholder={ch.placeholder || 'Handle / Account / Till'}
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                    />
                    <input
                      value={ch.accountName || ''}
                      onChange={(e) =>
                        setPaySettings({
                          ...paySettings,
                          proofOfPayment: {
                            ...paySettings.proofOfPayment,
                            channels: paySettings.proofOfPayment.channels.map((item, i) =>
                              i === idx ? { ...item, accountName: e.target.value } : item
                            ),
                          },
                        })
                      }
                      placeholder="Recipient Name (Optional)"
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPaySettings({
                          ...paySettings,
                          proofOfPayment: {
                            ...paySettings.proofOfPayment,
                            channels: paySettings.proofOfPayment.channels.filter((_, i) => i !== idx),
                          },
                        })
                      }
                      className="sm:col-span-1 p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg justify-self-end"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: EMAIL SETTINGS & LIVE HTTPS / SMTP DIAGNOSTIC */}
      {subTab === 'email' && (
        <div className="space-y-5 text-xs">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div>
              <h4 className="text-sm font-bold text-white">
                Platform Email Delivery &amp; Per-Venue Isolation
              </h4>
              <p className="text-slate-400 text-[11px] mt-0.5">
                By default, confirmations &amp; .ics calendar invites dispatch via the platform HTTPS email relay (Brevo / Resend) branded under <strong>{name}</strong> with replies isolated to your Contact / Reply-To Email below.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Venue Contact / Reply-To Email</label>
                <input
                  type="email"
                  value={replyToEmail || contactEmail}
                  onChange={(e) => {
                    setReplyToEmail(e.target.value);
                    setContactEmail(e.target.value);
                  }}
                  placeholder="bookings@yourstudio.co.uk"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Custom Email Display Name (Optional)</label>
                <input
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  placeholder={name}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>

            {/* 1-Click Live Email Diagnostic */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
              <span className="font-bold text-white block">1-Click Live Email Diagnostic</span>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="Recipient email (leave blank to send to your login email)"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={handleTestEmail}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {testingEmail ? 'Sending...' : 'Send Test Email'}
                </button>
              </div>
              {emailTestResult && (
                <div
                  className={`p-2.5 rounded-lg border font-mono text-[11px] ${
                    emailTestResult.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {emailTestResult.msg}
                </div>
              )}
            </div>

            {/* Optional Custom Merchant SMTP Override */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailEnabled}
                  onChange={(e) => setEmailEnabled(e.target.checked)}
                />
                <span className="font-bold text-white">
                  Use Custom Venue SMTP Server (Optional — Advanced)
                </span>
              </label>

              {emailEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="SMTP Host (e.g. smtp.yourdomain.com)"
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                    placeholder="Port (465 or 587)"
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="SMTP Username"
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                  <div className="relative">
                    <input
                      type={revealedSecrets.smtpPass ? 'text' : 'password'}
                      value={smtpPass}
                      onChange={(e) => setSmtpPass(e.target.value)}
                      placeholder="SMTP Password / App Password"
                      className="w-full pl-3 pr-9 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => toggleSecret('smtpPass')}
                      aria-label={revealedSecrets.smtpPass ? 'Hide SMTP password' : 'Show SMTP password'}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-white transition"
                    >
                      {revealedSecrets.smtpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </form>
  );
};
