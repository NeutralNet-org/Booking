import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Palette,
  Building2,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Briefcase,
  Eye,
  EyeOff,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Copy,
  Check,
  KeyRound,
  Plus,
  Trash2,
  MapPin,
  Image as ImageIcon,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { INDUSTRY_PACKS, IndustryPackKey } from '../../../shared/industryPacks';
import {
  STOCK_BOOKING_MEDIA,
  VENUE_CURRENCIES,
  VENUE_THEMES,
  VenueThemeId,
  buildVenuePitchMessage,
  cacheVenueTheme,
  formatVenueCurrency,
  normalizeCurrencyCode,
} from '../../../shared/venueThemes';
import { ImageUploadWidget } from '../../components/ImageUploadWidget';

interface DraftService {
  name: string;
  categoryName: string;
  price: string;
  durationMin: string;
  description: string;
  imageUrl: string;
}

export const VenueComposerPage: React.FC = () => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Brand, Flexible Niche & Location
  const [starterPack, setStarterPack] = useState<IndustryPackKey | 'CUSTOM'>('HAIR_BEAUTY_SALON');
  const [venueName, setVenueName] = useState('');
  const [slug, setSlug] = useState('');
  const [customNiche, setCustomNiche] = useState('Hair & Beauty Atelier');
  const [providerLabel, setProviderLabel] = useState('Specialist');
  const [operatingCurrency, setOperatingCurrency] = useState('KES');
  const [useCustomCurrency, setUseCustomCurrency] = useState(false);
  const [customCurrencyInput, setCustomCurrencyInput] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('+254700000000');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Nairobi');
  const [country, setCountry] = useState('Kenya');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');

  // Step 2: Hero Visuals & Copy
  const [coverImageUrl, setCoverImageUrl] = useState(STOCK_BOOKING_MEDIA.HAIR_BEAUTY_SALON.hero);
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [marqueeText, setMarqueeText] = useState('Now accepting online appointments — Instant confirmation & WhatsApp concierge');

  // Step 3: Categories & Services with Real Visuals
  const [categoriesInput, setCategoriesInput] = useState('Signature Services, Luxury Treatments, Add-Ons');
  const [draftServices, setDraftServices] = useState<DraftService[]>(() =>
    INDUSTRY_PACKS.HAIR_BEAUTY_SALON.services.map((s) => ({
      name: s.name,
      categoryName: s.categoryName,
      price: String(s.price),
      durationMin: String(s.durationMin),
      description: s.description,
      imageUrl: s.imageUrl,
    }))
  );
  const [stockGalleryCategory, setStockGalleryCategory] = useState<string>('HAIR_BEAUTY_SALON');

  // Step 4: Visual Theme & Deposit Rules
  const [themeId, setThemeId] = useState<VenueThemeId>('blush-ivory');
  const [depositType, setDepositType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [depositValue, setDepositValue] = useState<string>('25');
  const [cancellationWindowHrs, setCancellationWindowHrs] = useState<string>('24');

  // Submission & Launch State
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAdminPwd, setShowAdminPwd] = useState(true);
  const [launched, setLaunched] = useState<{
    id: string;
    name: string;
    slug: string;
    adminCredentials?: { email: string; defaultPassword: string; role: string } | null;
  } | null>(null);

  const origin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    !/localhost|127\.0\.0\.1/i.test(window.location.origin)
      ? window.location.origin
      : 'https://www.haveyourbusiness.online';

  const handleSelectStarterTemplate = (packKey: IndustryPackKey | 'CUSTOM') => {
    setStarterPack(packKey);
    if (packKey === 'CUSTOM') {
      setCustomNiche('');
      setProviderLabel('Specialist');
      setCoverImageUrl(STOCK_BOOKING_MEDIA.CUSTOM_NICHE.hero);
      setStockGalleryCategory('CUSTOM_NICHE');
      setCategoriesInput('Core Appointments, Premium Packages, Consultations');
      setDraftServices([
        {
          name: 'Signature Session (60 mins)',
          categoryName: 'Core Appointments',
          price: operatingCurrency === 'KES' ? '3500' : '65',
          durationMin: '60',
          description: 'Full personalized appointment tailored to your exact preferences.',
          imageUrl: STOCK_BOOKING_MEDIA.CUSTOM_NICHE.services[0].imageUrl,
        },
        {
          name: 'VIP Consultation & Assessment',
          categoryName: 'Consultations',
          price: operatingCurrency === 'KES' ? '2000' : '40',
          durationMin: '45',
          description: 'Dedicated one-on-one session with our lead specialist.',
          imageUrl: STOCK_BOOKING_MEDIA.CUSTOM_NICHE.services[1].imageUrl,
        },
      ]);
      return;
    }

    const pack = INDUSTRY_PACKS[packKey];
    const stock = STOCK_BOOKING_MEDIA[packKey];
    setCustomNiche(pack.label);
    setTagline(pack.tagline);
    setDescription(pack.description);
    setDepositType(pack.depositType);
    setDepositValue(String(pack.depositValue));
    setCancellationWindowHrs(String(pack.cancellationWindowHrs));
    if (stock?.hero) setCoverImageUrl(stock.hero);
    setStockGalleryCategory(packKey);
    setCategoriesInput(pack.categories.map((c) => c.name).join(', '));
    setDraftServices(
      pack.services.map((s) => ({
        name: s.name,
        categoryName: s.categoryName,
        price: String(s.price),
        durationMin: String(s.durationMin),
        description: s.description,
        imageUrl: s.imageUrl,
      }))
    );

    if (packKey === 'BARBERSHOP') setThemeId('royal-gold');
    else if (packKey === 'HAIR_BEAUTY_SALON') setThemeId('rose-blush');
    else if (packKey === 'NAIL_AESTHETICS') setThemeId('blush-ivory');
    else if (packKey === 'SPA_WELLNESS') setThemeId('ocean-cyan');
    else setThemeId('cyber-electric');
  };

  const updateService = (index: number, patch: Partial<DraftService>) => {
    setDraftServices((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const addService = () => {
    const stockPool = STOCK_BOOKING_MEDIA[stockGalleryCategory]?.services || STOCK_BOOKING_MEDIA.CUSTOM_NICHE.services;
    const defaultImg = stockPool[draftServices.length % stockPool.length]?.imageUrl || '';
    const firstCat = categoriesInput.split(',')[0]?.trim() || 'Signature Services';
    setDraftServices((prev) => [
      ...prev,
      {
        name: '',
        categoryName: firstCat,
        price: operatingCurrency === 'KES' ? '3000' : '50',
        durationMin: '60',
        description: '',
        imageUrl: defaultImg,
      },
    ]);
  };

  const removeService = (index: number) => {
    if (draftServices.length <= 1) return;
    setDraftServices((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleLaunch = async () => {
    if (!venueName.trim() || !slug.trim()) {
      setError('Venue Name and URL Slug are required.');
      setStep(1);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const effectiveCurrency = normalizeCurrencyCode(
        useCustomCurrency ? customCurrencyInput : operatingCurrency
      );
      if (effectiveCurrency.length < 2) {
        setError('Please enter a valid 2–6 character currency code (e.g. AED, RWF, JPY, INR).');
        setStep(1);
        setSubmitting(false);
        return;
      }

      const validPrismaCurrencies = ['USD', 'EUR', 'GBP', 'AUD', 'CAD'];
      const prismaCurrency = validPrismaCurrencies.includes(effectiveCurrency)
        ? effectiveCurrency
        : 'USD';

      const cleanedServices = draftServices
        .filter((s) => s.name.trim().length >= 2)
        .map((s) => ({
          name: s.name.trim(),
          categoryName: s.categoryName.trim() || 'Signature Services',
          price: Math.max(0, Number(s.price) || 0),
          durationMin: Math.max(5, Number(s.durationMin) || 60),
          description: s.description.trim() || undefined,
          imageUrl: s.imageUrl.trim() || undefined,
        }));

      const categories = categoriesInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const res = await apiFetch<{
        venue: { id: string; name: string; slug: string };
        venueAdminCredentials?: { email: string; defaultPassword: string; role: string } | null;
      }>('/venues', {
        method: 'POST',
        body: JSON.stringify({
          name: venueName.trim(),
          slug: slug.trim().toLowerCase(),
          industryPack: starterPack === 'CUSTOM' ? 'HAIR_BEAUTY_SALON' : starterPack,
          customNiche: customNiche.trim() || 'Booking Studio',
          providerLabel: providerLabel.trim() || 'Specialist',
          tagline: tagline.trim() || `Book your next experience at ${venueName.trim()}`,
          description: description.trim() || undefined,
          currency: prismaCurrency,
          operatingCurrency: effectiveCurrency,
          themeId,
          logoUrl: logoUrl.trim() || null,
          coverImageUrl: coverImageUrl.trim() || null,
          marqueeText: marqueeText.trim() || undefined,
          googleMapsUrl: googleMapsUrl.trim() || undefined,
          whatsappPhone: whatsappPhone.trim() || '+254700000000',
          address: address.trim() || undefined,
          city: city.trim() || undefined,
          country: country.trim() || 'Kenya',
          depositType,
          depositValue: Math.max(0, Number(depositValue) || 0),
          cancellationWindowHrs: Math.max(0, Number(cancellationWindowHrs) || 24),
          customCategories: categories,
          customServices: cleanedServices,
          seedPackDefaults: cleanedServices.length === 0,
          provisionVenueAdmin: true,
        }),
      });

      cacheVenueTheme(res.venue.slug, themeId);
      setLaunched({
        id: res.venue.id,
        name: res.venue.name,
        slug: res.venue.slug,
        adminCredentials: res.venueAdminCredentials || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to launch booking venue.');
    } finally {
      setSubmitting(false);
    }
  };

  if (launched) {
    const pitchText = buildVenuePitchMessage(launched.name, launched.slug, origin);
    const liveUrl = `${origin}/v/${launched.slug}`;
    const adminLoginUrl = `${origin}/v/${launched.slug}/admin`;

    return (
      <div className="max-w-2xl mx-auto py-8 space-y-6">
        <div className="p-8 rounded-3xl bg-slate-900 border border-emerald-500/35 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-white">{launched.name} Is Live!</h1>
            <p className="text-xs text-slate-400 mt-1">
              Storefront published with real imagery, theme isolation, and auto-provisioned Venue Admin credentials.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-left">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Live Booking Storefront</span>
              <span className="text-xs font-mono text-emerald-400 truncate block">{liveUrl}</span>
            </div>
            <a
              href={liveUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              Open <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {launched.adminCredentials && (
            <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/30 text-left space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <KeyRound className="w-4 h-4" />
                Provisioned Venue Admin Credentials (Saved in Registry Vault)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Admin Email</span>
                  <span className="font-mono text-emerald-400 break-all">{launched.adminCredentials.email}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-400 block">Default Password</span>
                    <span className="font-mono text-amber-300 truncate block">
                      {showAdminPwd ? launched.adminCredentials.defaultPassword : '••••••••••••'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdminPwd((p) => !p)}
                    className="text-slate-400 hover:text-white"
                  >
                    {showAdminPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                Branded Admin Login: <code className="text-cyan-400">{adminLoginUrl}</code>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleCopy(pitchText, 'pitch')}
              className="py-2.5 px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              {copiedKey === 'pitch' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copiedKey === 'pitch' ? 'Pitch Copied!' : 'Copy Pitch Message'}
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(pitchText)}`}
              target="_blank"
              rel="noreferrer"
              className="py-2.5 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <MessageSquare className="w-4 h-4" />
              Send Pitch on WhatsApp
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-3 border-t border-slate-800">
            <Link
              to="/admin/venues"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
            >
              Go to Venue Registry
            </Link>
            <button
              type="button"
              onClick={() => {
                setLaunched(null);
                setVenueName('');
                setSlug('');
                setStep(1);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
            >
              Compose Another Venue
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            4-Step Visual Booking Storefront Composer
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
            Compose New Booking Venue
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Build for any booking niche with real Cloudinary photography, pre-seeded service visuals, Google Maps, and isolated Venue Admin logins.
          </p>
        </div>
        <Link
          to="/admin/venues"
          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 self-start"
        >
          Back to Venue Registry
        </Link>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { num: 1 as const, label: '1. Brand, Niche & Logo', icon: Building2 },
          { num: 2 as const, label: '2. Hero Visuals & Copy', icon: ImageIcon },
          { num: 3 as const, label: '3. Services & Photos', icon: Briefcase },
          { num: 4 as const, label: '4. Theme & Launch', icon: Palette },
        ].map((item) => {
          const Icon = item.icon;
          const active = step === item.num;
          const done = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`p-3 rounded-xl border text-left text-xs font-bold flex items-center gap-2 transition ${
                active
                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                  : done
                    ? 'bg-slate-900 border-emerald-500/30 text-emerald-400'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: BRAND, FLEXIBLE NICHE, LOGO & LOCATION */}
      {step === 1 && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-6 text-xs">
          <div>
            <h2 className="text-sm font-bold text-white mb-2">
              Optional Visual Starter Pack (or choose Custom for ANY Niche)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {(Object.values(INDUSTRY_PACKS) as { key: IndustryPackKey; label: string }[]).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handleSelectStarterTemplate(p.key)}
                  className={`p-2.5 rounded-xl border text-left font-semibold transition ${
                    starterPack === p.key
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleSelectStarterTemplate('CUSTOM')}
                className={`p-2.5 rounded-xl border text-left font-semibold transition ${
                  starterPack === 'CUSTOM'
                    ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                ✦ Custom / Any Niche
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Venue / Business Name *</label>
                <input
                  value={venueName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setVenueName(val);
                    setSlug(
                      val
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '')
                    );
                  }}
                  placeholder="e.g. Velvet Rose Aesthetics Nairobi"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">URL Slug *</label>
                <input
                  value={slug}
                  onChange={(e) =>
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                  }
                  placeholder="velvet-rose-nairobi"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Business Type / Custom Niche Label
                </label>
                <input
                  value={customNiche}
                  onChange={(e) => setCustomNiche(e.target.value)}
                  placeholder="e.g. Dental Clinic, Photography Studio, Car Detailing, Spa"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Provider / Staff Role Label
                </label>
                <input
                  value={providerLabel}
                  onChange={(e) => setProviderLabel(e.target.value)}
                  placeholder="e.g. Stylist, Doctor, Artist, Photographer, Coach"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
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
                      if (!customCurrencyInput) {
                        setCustomCurrencyInput('');
                      }
                    } else {
                      setUseCustomCurrency(false);
                      setOperatingCurrency(val);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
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
                      placeholder="e.g. RWF, AED, JPY, INR, CHF, ETB"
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
                <label className="block text-slate-300 font-semibold mb-1">WhatsApp Phone</label>
                <input
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  placeholder="+254712345678"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Street Address / Suite</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Westlands Square, 2nd Floor"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Nairobi"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Country</label>
                  <input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Kenya"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                  Google Maps Location Link (Optional — renders interactive map on storefront)
                </label>
                <input
                  value={googleMapsUrl}
                  onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  placeholder="https://maps.google.com/maps?q=Westlands+Nairobi or embed URL"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>

            {/* Navbar Logo Upload (Cloudinary hy6u2svl) */}
            <div className="space-y-3">
              <ImageUploadWidget
                label="Navbar Brand Logo (Optional)"
                folder="logos"
                currentImageUrl={logoUrl}
                onUploadSuccess={setLogoUrl}
                aspectClass="aspect-square max-h-48"
              />
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Uploaded directly to your dedicated Booking Composer Cloudinary CDN and displayed on the storefront navbar &amp; Venue Admin portal.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (!venueName.trim()) {
                  setError('Please enter a Venue Name first.');
                  return;
                }
                setError(null);
                setStep(2);
              }}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold inline-flex items-center gap-1.5"
            >
              Next: Hero Visuals &amp; Copy <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: HERO BANNER IMAGE & COPY */}
      {step === 2 && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <ImageUploadWidget
                label="Hero Banner Photograph (Cloudinary CDN)"
                folder="heroes"
                currentImageUrl={coverImageUrl}
                onUploadSuccess={setCoverImageUrl}
                aspectClass="aspect-video max-h-56"
              />
              <div>
                <span className="text-[11px] font-semibold text-slate-400 block mb-2">
                  Or 1-Click Curated Open-Source Hero Photography:
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(STOCK_BOOKING_MEDIA).map(([k, item]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setCoverImageUrl(item.hero)}
                      className={`group relative rounded-xl overflow-hidden border h-16 ${
                        coverImageUrl === item.hero ? 'border-emerald-500 ring-2 ring-emerald-500/40' : 'border-slate-800'
                      }`}
                    >
                      <img src={item.hero} alt={item.label} className="w-full h-full object-cover" />
                      <span className="absolute inset-x-0 bottom-0 bg-black/70 text-[9px] text-white px-1.5 py-0.5 truncate">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Hero Headline / Tagline</label>
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder={`Luxury ${customNiche || 'Appointments'} Tailored to You`}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Hero Subheadline / Story</label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your experience, expertise, and what clients love about booking with you..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Moving Top Announcement Banner (Left-to-Right Marquee)
                </label>
                <input
                  value={marqueeText}
                  onChange={(e) => setMarqueeText(e.target.value)}
                  placeholder="Now booking weekend slots • Instant confirmation"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold inline-flex items-center gap-1.5"
            >
              Next: Services &amp; Real Photos <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: CATEGORIES & SERVICES WITH ATTACHED VISUALS */}
      {step === 3 && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Service Categories (comma-separated)
              </label>
              <input
                value={categoriesInput}
                onChange={(e) => setCategoriesInput(e.target.value)}
                placeholder="Signature Services, Packages, Express Add-Ons"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex-1">
                <label className="block text-slate-300 font-semibold mb-1">Quick Stock Photo Pack</label>
                <select
                  value={stockGalleryCategory}
                  onChange={(e) => setStockGalleryCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  {Object.entries(STOCK_BOOKING_MEDIA).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={addService}
                className="mt-5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-4 h-4" /> Add Service
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {draftServices.map((srv, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-slate-950 border border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
              >
                {/* Service Image Upload + Stock Quick Pick */}
                <div className="lg:col-span-4 space-y-2">
                  <ImageUploadWidget
                    label={`Service #${idx + 1} Photo`}
                    folder="services"
                    currentImageUrl={srv.imageUrl}
                    onUploadSuccess={(url) => updateService(idx, { imageUrl: url })}
                    aspectClass="aspect-video max-h-36"
                  />
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {(STOCK_BOOKING_MEDIA[stockGalleryCategory]?.services || []).map((st, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        onClick={() => updateService(idx, { imageUrl: st.imageUrl })}
                        title={`Use stock photo: ${st.title}`}
                        className={`w-10 h-10 rounded-lg overflow-hidden border shrink-0 ${
                          srv.imageUrl === st.imageUrl ? 'border-emerald-500 ring-2 ring-emerald-500/40' : 'border-slate-800'
                        }`}
                      >
                        <img src={st.imageUrl} alt={st.title} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Editable Service Fields */}
                <div className="lg:col-span-8 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase text-cyan-400">
                      Service / Tier #{idx + 1}
                    </span>
                    {draftServices.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeService(idx)}
                        className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 text-[11px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">Service Title *</label>
                      <input
                        value={srv.name}
                        onChange={(e) => updateService(idx, { name: e.target.value })}
                        placeholder="e.g. Signature Silk Press"
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Category</label>
                      <input
                        value={srv.categoryName}
                        onChange={(e) => updateService(idx, { categoryName: e.target.value })}
                        placeholder="Signature Services"
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Price ({operatingCurrency})</label>
                      <input
                        type="number"
                        min={0}
                        value={srv.price}
                        onChange={(e) => updateService(idx, { price: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Duration (mins)</label>
                      <input
                        type="number"
                        min={5}
                        value={srv.durationMin}
                        onChange={(e) => updateService(idx, { durationMin: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">Short Description</label>
                    <input
                      value={srv.description}
                      onChange={(e) => updateService(idx, { description: e.target.value })}
                      placeholder="What's included in this appointment..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold inline-flex items-center gap-1.5"
            >
              Next: Theme &amp; Launch <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: VISUAL THEME, DEPOSIT RULES & LAUNCH */}
      {step === 4 && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-6 text-xs">
          <div>
            <h2 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
              <Palette className="w-4 h-4 text-emerald-400" />
              Select Storefront &amp; Venue Admin Theme
            </h2>
            <p className="text-[11px] text-slate-400 mb-3">
              Applies ONLY to this venue's live storefront, loading spinner, and Venue Admin login — never alters SuperAdmin.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {VENUE_THEMES.map((t) => {
                const selected = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    className={`p-3.5 rounded-xl border text-left transition space-y-1.5 ${
                      selected
                        ? 'bg-slate-950 border-emerald-500 ring-1 ring-emerald-500/40'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{t.name}</span>
                      <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                        {t.isLight ? 'light' : 'dark'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {t.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-5 h-5 rounded-full border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 line-clamp-2">{t.bestFor}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800">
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
              <label className="block text-slate-300 font-semibold mb-1">Cancellation Window (hrs)</label>
              <input
                type="number"
                min={0}
                value={cancellationWindowHrs}
                onChange={(e) => setCancellationWindowHrs(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleLaunch()}
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold inline-flex items-center gap-2 shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              {submitting ? 'Provisioning Venue & Admin Vault...' : 'Launch Booking Storefront'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
