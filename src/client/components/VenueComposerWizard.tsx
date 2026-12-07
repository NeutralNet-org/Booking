import React, { useState } from 'react';
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Palette,
  ShieldCheck,
  Store,
  Layers,
} from 'lucide-react';
import { INDUSTRY_PACKS, IndustryPackKey } from '../../shared/industryPacks';
import { apiFetch } from '../lib/api';

interface CreatedVenue {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  industryPack: IndustryPackKey;
  currency: 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD';
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
  cancellationWindowHrs: number;
  whatsappPhone: string;
  city?: string;
  country: string;
  services: { id: string; name: string; price: number; durationMin: number }[];
  staffMembers: { id: string; name: string; roleTitle: string }[];
}

interface Props {
  onClose: () => void;
  onVenueCreated: (venue: CreatedVenue) => void;
}

export const VenueComposerWizard: React.FC<Props> = ({ onClose, onVenueCreated }) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [industryPack, setIndustryPack] = useState<IndustryPackKey>('TATTOO_PIERCING');

  // Step 2: Identity & Location
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [city, setCity] = useState('New York');
  const [country, setCountry] = useState('United States');
  const [timezone, setTimezone] = useState('America/New_York');
  const [whatsappPhone, setWhatsappPhone] = useState('+12125550199');

  // Step 3: Theme & Luxury Surface
  const [surfaceStyle, setSurfaceStyle] = useState<
    'dark-luxury' | 'obsidian-gold' | 'rose-velvet' | 'emerald-zen' | 'clinical-pearl'
  >('dark-luxury');
  const [primaryColor, setPrimaryColor] = useState('#8b5cf6');

  // Step 4: Deposit Rules & Manual Payment Accounts
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD'>('USD');
  const [depositType, setDepositType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [depositValue, setDepositValue] = useState<number>(30);
  const [cancellationWindowHrs, setCancellationWindowHrs] = useState<number>(48);
  const [revolutTag, setRevolutTag] = useState('@studioink');
  const [skrillEmail, setSkrillEmail] = useState('bookings@studioink.com');
  const [wiseAccount, setWiseAccount] = useState('IBAN GB29BWC0001928374');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectPack = (key: IndustryPackKey) => {
    const pack = INDUSTRY_PACKS[key];
    setIndustryPack(key);
    setDepositType(pack.depositType);
    setDepositValue(pack.depositValue);
    setCancellationWindowHrs(pack.cancellationWindowHrs);
    setSurfaceStyle(pack.themeConfig.surfaceStyle);
    setPrimaryColor(pack.themeConfig.primaryColor);
  };

  const handlePublishVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const createRes = await apiFetch<{ venue: CreatedVenue }>('/venues', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slug,
          industryPack,
          currency,
          depositType,
          depositValue: Number(depositValue),
          cancellationWindowHrs: Number(cancellationWindowHrs),
          whatsappPhone,
          city,
          country,
          timezone,
          seedPackDefaults: true,
        }),
      });

      // Apply custom theme & manual payment instructions from Step 3 & Step 4
      const patchRes = await apiFetch<{ venue: CreatedVenue }>(`/venues/${createRes.venue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          themeConfig: {
            ...INDUSTRY_PACKS[industryPack].themeConfig,
            surfaceStyle,
            primaryColor,
          },
          paymentInstructions: {
            revolutTag,
            skrillEmail,
            wiseAccount,
          },
        }),
      });

      onVenueCreated(patchRes.venue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision venue storefront');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full p-6 my-8 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              4-Step Visual Storefront Composer
            </span>
            <h2 className="text-xl font-bold text-white mt-0.5">
              {step === 1 && 'Step 1: Choose Your Turnkey Industry Starter Pack'}
              {step === 2 && 'Step 2: Studio Brand Identity & Location'}
              {step === 3 && 'Step 3: Aesthetic Surface & Theme Palette'}
              {step === 4 && 'Step 4: Deposit Rules & Payment Channels'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm"
          >
            ✕
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-4 gap-2 mb-6">
          {[
            { n: 1, title: '1. Industry Pack' },
            { n: 2, title: '2. Brand & City' },
            { n: 3, title: '3. Visual Theme' },
            { n: 4, title: '4. Deposit Rules' },
          ].map((item) => (
            <div
              key={item.n}
              className={`p-2 rounded-lg text-center text-xs font-semibold border ${
                step === item.n
                  ? 'bg-brand-600/20 border-brand-500 text-brand-200'
                  : step > item.n
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              {item.title}
            </div>
          ))}
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {/* STEP 1: 5 Industry Starter Packs */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
              {Object.values(INDUSTRY_PACKS).map((pack) => {
                const selected = pack.key === industryPack;
                return (
                  <button
                    type="button"
                    key={pack.key}
                    onClick={() => selectPack(pack.key)}
                    className={`p-4 rounded-xl border text-left transition flex flex-col justify-between ${
                      selected
                        ? 'bg-brand-600/15 border-brand-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-bold text-white">{pack.label}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-semibold">
                          {pack.depositType === 'PERCENTAGE'
                            ? `${pack.depositValue}% Deposit`
                            : `$${pack.depositValue} Deposit`}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mb-2">
                        {pack.description}
                      </p>
                    </div>
                    <div className="text-[10px] text-brand-300 flex items-center gap-2 pt-2 border-t border-slate-800/80">
                      <Layers className="w-3 h-3" />
                      {pack.services.length} curated services • {pack.staff.length} specialists •{' '}
                      {pack.cancellationWindowHrs}h policy
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                Next: Brand Identity <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Brand Identity & Location */}
        {step === 2 && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-300 mb-1">Studio / Venue Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    const autoSlug = e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '');
                    setSlug(autoSlug);
                    setRevolutTag(`@${autoSlug.replace(/-/g, '')}`);
                  }}
                  placeholder="Obsidian Ink & Piercing Studio"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Public Storefront URL Slug *</label>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="obsidian-ink-nyc"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Country</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="America/New_York">America/New_York (EST)</option>
                  <option value="America/Los_Angeles">America/Los_Angeles (PST)</option>
                  <option value="Europe/London">Europe/London (GMT/BST)</option>
                  <option value="Europe/Paris">Europe/Paris (CET)</option>
                  <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 mb-1">WhatsApp Concierge Phone</label>
              <input
                type="text"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button
                type="button"
                disabled={!name.trim() || !slug.trim()}
                onClick={() => setStep(3)}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white font-semibold flex items-center gap-1.5"
              >
                Next: Theme Palette <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Visual Theme & Surface Style */}
        {step === 3 && (
          <div className="space-y-4 text-xs">
            <div className="font-semibold text-slate-200 flex items-center gap-2">
              <Palette className="w-4 h-4 text-brand-400" />
              Select Storefront Aesthetic Surface
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'dark-luxury', label: 'Dark Obsidian Luxury', color: '#8b5cf6' },
                { id: 'obsidian-gold', label: 'Heritage Gold & Espresso', color: '#d97706' },
                { id: 'rose-velvet', label: 'Parisian Rose Velvet', color: '#ec4899' },
                { id: 'emerald-zen', label: 'Botanical Emerald Zen', color: '#10b981' },
                { id: 'clinical-pearl', label: 'Clinical Pearl & Cyan', color: '#06b6d4' },
              ].map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => {
                    setSurfaceStyle(s.id as typeof surfaceStyle);
                    setPrimaryColor(s.color);
                  }}
                  className={`p-3.5 rounded-xl border text-left transition ${
                    surfaceStyle === s.id
                      ? 'bg-brand-600/20 border-brand-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="font-bold">{s.label}</span>
                  </div>
                  <span className="text-[10px] text-slate-400">{s.id}</span>
                </button>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold flex items-center gap-1.5"
              >
                Next: Deposit & Payment Setup <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Deposit Protection & Manual Transfer Channels */}
        {step === 4 && (
          <form onSubmit={handlePublishVenue} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Storefront Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as typeof currency)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AUD">AUD (A$)</option>
                  <option value="CAD">CAD (C$)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Deposit Rule Type</label>
                <select
                  value={depositType}
                  onChange={(e) => setDepositType(e.target.value as 'PERCENTAGE' | 'FIXED')}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed Amount ({currency})</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">
                  Deposit Value ({depositType === 'PERCENTAGE' ? '%' : currency})
                </label>
                <input
                  type="number"
                  min={1}
                  value={depositValue}
                  onChange={(e) => setDepositValue(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
              <div>
                <label className="block text-slate-400 mb-1">Revolut Tag</label>
                <input
                  type="text"
                  value={revolutTag}
                  onChange={(e) => setRevolutTag(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Skrill Merchant Email</label>
                <input
                  type="text"
                  value={skrillEmail}
                  onChange={(e) => setSkrillEmail(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Wise / Wire IBAN</label>
                <input
                  type="text"
                  value={wiseAccount}
                  onChange={(e) => setWiseAccount(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Ready to provision <strong>{name}</strong> (<code>/v/{slug}</code>) with{' '}
                <strong>{INDUSTRY_PACKS[industryPack].label}</strong> services, specialists, and
                buffer rules.
              </span>
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold flex items-center gap-2 shadow-lg shadow-brand-600/25"
              >
                <Store className="w-4 h-4" />
                {submitting ? 'Provisioning Storefront...' : 'Launch Branded Storefront'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
