import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Sparkles,
  ExternalLink,
  Trash2,
  AlertCircle,
  RefreshCw,
  Layers,
  Palette,
  Eye,
  EyeOff,
  KeyRound,
  Copy,
  Check,
  CheckCircle2,
  Send,
  Search,
  MessageSquare,
  Sliders,
  CreditCard,
  MapPin,
  Briefcase,
  Calendar,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { AdminVenue } from '../../hooks/useAdminVenues';
import {
  VENUE_THEMES,
  VenueThemeId,
  buildVenuePitchMessage,
  cacheVenueTheme,
  extractVenueExperienceConfig,
  getEffectiveVenueCurrency,
  getVenueThemeDefinition,
  resolveVenueThemeId,
} from '../../../shared/venueThemes';

const PLATFORM_PAYMENT_SYSTEMS = [
  { id: 'PAYSTACK', name: 'Paystack Cards & Transfers', desc: 'Visa, Mastercard, Verve, Mobile Money & bank transfers (Live/Test toggle).' },
  { id: 'MPESA', name: 'M-Pesa STK Push (PayHero & Daraja)', desc: 'Instant mobile money STK Push prompt for Kenya & East Africa.' },
  { id: 'STRIPE', name: 'Stripe Global Cards & Apple Pay', desc: 'International card deposits with automated webhook settlement.' },
  { id: 'PAYPAL', name: 'PayPal International', desc: 'Worldwide wallet & card deposit payments.' },
  { id: 'PROOF_OF_PAYMENT', name: 'Upload Proof of Payment / Direct Handles', desc: 'M-Pesa Till/Paybill, CashApp, Revolut, Zelle, Wire with receipt upload.' },
  { id: 'PAY_AT_VENUE', name: 'Pay at Venue ($0 Upfront Deposit)', desc: 'Instant slot confirmation with balance settled on arrival.' },
];

export const VenueRegistryPage: React.FC = () => {
  const [venues, setVenues] = useState<AdminVenue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [viewFilter, setViewFilter] = useState<'active' | 'unpitched' | 'pitched' | 'hidden'>('active');
  const [searchQuery, setSearchQuery] = useState('');

  // Credential Vault Modal
  const [vaultVenue, setVaultVenue] = useState<AdminVenue | null>(null);
  const [showVaultPwd, setShowVaultPwd] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // SuperAdmin Configure Venue Modal
  const [editingVenue, setEditingVenue] = useState<AdminVenue | null>(null);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editNiche, setEditNiche] = useState('');
  const [editThemeId, setEditThemeId] = useState<VenueThemeId>('luxe-dark');
  const [editGateways, setEditGateways] = useState<string[]>([]);
  const [editMapsUrl, setEditMapsUrl] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const origin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    !/localhost|127\.0\.0\.1/i.test(window.location.origin)
      ? window.location.origin
      : 'https://www.haveyourbusiness.online';

  const fetchVenues = async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ venues: AdminVenue[] }>('/venues/my-venues');
      setVenues(data.venues);
      data.venues.forEach((v) => {
        cacheVenueTheme(v.slug, resolveVenueThemeId(v));
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load venue registry.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchVenues();
  }, []);

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleOpenConfigure = (venue: AdminVenue) => {
    const exp = extractVenueExperienceConfig(venue);
    setEditingVenue(venue);
    setEditName(venue.name);
    setEditSlug(venue.slug);
    setEditNiche(exp.businessTypeLabel);
    setEditThemeId(exp.themeId);
    setEditGateways(exp.allowedPaymentGateways);
    setEditMapsUrl(exp.googleMapsUrl);
    setEditError('');
  };

  const handleToggleGateway = (id: string) => {
    setEditGateways((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]
    );
  };

  const handleSaveConfigure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVenue) return;
    if (!editName.trim() || !editSlug.trim()) {
      setEditError('Venue name and URL slug are required.');
      return;
    }
    if (editGateways.length === 0) {
      setEditError('Select at least one permitted payment gateway.');
      return;
    }

    setIsSavingEdit(true);
    setEditError('');
    try {
      const res = await apiFetch<{ venue: AdminVenue }>(`/venues/${editingVenue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          slug: editSlug.trim(),
          themeConfig: {
            themeId: editThemeId,
            businessTypeLabel: editNiche.trim() || undefined,
            allowedPaymentGateways: editGateways,
            googleMapsUrl: editMapsUrl.trim(),
          },
        }),
      });
      setVenues((prev) => prev.map((v) => (v.id === editingVenue.id ? { ...v, ...res.venue } : v)));
      cacheVenueTheme(res.venue.slug, editThemeId);
      setEditingVenue(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save configuration');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleTogglePitched = async (venue: AdminVenue) => {
    const currentlyPitched = Boolean(venue.themeConfig?.isPitched);
    const nextPitched = !currentlyPitched;
    setTogglingId(`pitch-${venue.id}`);
    try {
      const res = await apiFetch<{ venue: AdminVenue }>(`/venues/${venue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          themeConfig: {
            isPitched: nextPitched,
            pitchedAt: nextPitched ? new Date().toISOString() : null,
          },
        }),
      });
      setVenues((prev) => prev.map((v) => (v.id === venue.id ? { ...v, ...res.venue } : v)));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update pitch status');
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleHidden = async (venue: AdminVenue) => {
    const currentlyHidden = Boolean(venue.themeConfig?.isHidden);
    const nextHidden = !currentlyHidden;
    setTogglingId(`hide-${venue.id}`);
    try {
      const res = await apiFetch<{ venue: AdminVenue }>(`/venues/${venue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          themeConfig: { isHidden: nextHidden },
        }),
      });
      setVenues((prev) => prev.map((v) => (v.id === venue.id ? { ...v, ...res.venue } : v)));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update visibility');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (venue: AdminVenue) => {
    if (!window.confirm(`Delete venue "${venue.name}" (/v/${venue.slug})? This cannot be undone.`)) {
      return;
    }
    setDeletingId(venue.id);
    try {
      await apiFetch(`/venues/${venue.id}`, { method: 'DELETE' });
      setVenues((prev) => prev.filter((v) => v.id !== venue.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const activeVenues = venues.filter((v) => !v.themeConfig?.isHidden);
  const hiddenVenues = venues.filter((v) => Boolean(v.themeConfig?.isHidden));
  const pitchedVenues = activeVenues.filter((v) => Boolean(v.themeConfig?.isPitched));
  const unpitchedVenues = activeVenues.filter((v) => !v.themeConfig?.isPitched);

  const visibleVenues = (() => {
    let base = activeVenues;
    if (viewFilter === 'hidden') base = hiddenVenues;
    else if (viewFilter === 'pitched') base = pitchedVenues;
    else if (viewFilter === 'unpitched') base = unpitchedVenues;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((v) => {
      const exp = extractVenueExperienceConfig(v);
      return (
        v.name.toLowerCase().includes(q) ||
        v.slug.toLowerCase().includes(q) ||
        exp.businessTypeLabel.toLowerCase().includes(q)
      );
    });
  })();

  const vaultCreds = vaultVenue?.themeConfig?.initialAdminCredentials;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Venue Registry</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
              {activeVenues.length} Active
            </span>
            {pitchedVenues.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                {pitchedVenues.length} Pitched
              </span>
            )}
            {hiddenVenues.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                {hiddenVenues.length} Hidden
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Central directory of all booking storefronts instantiated through Have Your Business Online™.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchVenues()}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/admin/composer"
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shadow-lg transition"
          >
            <Sparkles className="w-4 h-4" />
            Compose Venue
          </Link>
        </div>
      </div>

      {/* Filter Bar & Search */}
      {venues.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-900/70 border border-slate-800 rounded-xl p-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'active', label: `Active (${activeVenues.length})`, activeClass: 'bg-emerald-500 text-slate-950' },
                { id: 'unpitched', label: `Not Pitched (${unpitchedVenues.length})`, activeClass: 'bg-cyan-500 text-slate-950' },
                { id: 'pitched', label: `Pitched (${pitchedVenues.length})`, activeClass: 'bg-emerald-500 text-slate-950' },
                { id: 'hidden', label: `Hidden (${hiddenVenues.length})`, activeClass: 'bg-amber-500 text-slate-950' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  viewFilter === tab.id
                    ? tab.activeClass
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search venue, slug, or niche..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Venue Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 animate-pulse">
              <div className="h-5 bg-slate-800 rounded w-1/3" />
              <div className="h-7 bg-slate-800 rounded w-3/4" />
              <div className="h-4 bg-slate-800 rounded w-full" />
              <div className="h-10 bg-slate-800 rounded w-full" />
            </div>
          ))}
        </div>
      ) : venues.length === 0 ? (
        <div className="p-12 rounded-2xl bg-slate-900 border border-slate-800 text-center max-w-lg mx-auto space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 mx-auto flex items-center justify-center text-emerald-400">
            <Building2 className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-white">No Venues Composed Yet</h3>
          <p className="text-xs text-slate-400">
            Launch your first custom booking storefront with logo, hero photography, services, and auto-provisioned Venue Admin logins.
          </p>
          <Link
            to="/admin/composer"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
          >
            <Sparkles className="w-4 h-4" />
            Launch Venue Composer
          </Link>
        </div>
      ) : visibleVenues.length === 0 ? (
        <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center max-w-md mx-auto space-y-3">
          <Building2 className="w-8 h-8 text-slate-500 mx-auto" />
          <h3 className="text-base font-bold text-white">No Venues Match This Filter</h3>
          <button
            type="button"
            onClick={() => {
              setViewFilter('active');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
          >
            View Active Venues
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleVenues.map((venue) => {
            const exp = extractVenueExperienceConfig(venue);
            const themeObj = getVenueThemeDefinition(exp.themeId);
            const currency = getEffectiveVenueCurrency(venue);

            return (
              <div
                key={venue.id}
                className={`p-5 rounded-2xl bg-slate-900 border flex flex-col justify-between space-y-5 transition hover:border-slate-700 ${
                  exp.isPitched ? 'border-emerald-500/35' : 'border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Badges & Currency */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-cyan-500/15 text-cyan-400 border border-cyan-500/25">
                        {exp.businessTypeLabel}
                      </span>
                      {exp.isPitched && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                          ✓ Pitched
                        </span>
                      )}
                      {exp.isHidden && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25">
                          Hidden
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">{currency}</span>
                  </div>

                  {/* Logo + Venue Name + Slug */}
                  <div className="flex items-start gap-3">
                    {venue.logoUrl ? (
                      <img
                        src={venue.logoUrl}
                        alt={venue.name}
                        className="w-11 h-11 rounded-xl object-cover border border-slate-800 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-emerald-400 font-bold text-sm shrink-0">
                        {venue.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-bold text-lg text-white truncate">{venue.name}</h3>
                      <p className="text-xs font-mono text-emerald-400/90 truncate">/v/{venue.slug}</p>
                      {exp.isPitched && exp.pitchedAt && (
                        <p className="text-[10px] font-mono text-emerald-400/70 mt-0.5">
                          Contacted: {new Date(exp.pitchedAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {venue.description || venue.tagline || 'Configured via Booking Website Composer.'}
                  </p>

                  {/* Theme Swatch Pill (click to Configure — NEVER changes SuperAdmin theme!) + Counts */}
                  <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <button
                      type="button"
                      onClick={() => handleOpenConfigure(venue)}
                      title={`Active Theme: ${themeObj.name} (${themeObj.isLight ? 'light' : 'dark'}) — click to configure`}
                      className="inline-flex items-center gap-2 bg-slate-950 hover:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-800 transition"
                    >
                      <span className="flex items-center -space-x-1">
                        {themeObj.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-3 h-3 rounded-full border border-white/30"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <span className="font-semibold text-slate-200">{themeObj.name}</span>
                      <span className="text-[9px] uppercase font-mono px-1 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                        {themeObj.isLight ? 'light' : 'dark'}
                      </span>
                    </button>

                    <span className="inline-flex items-center gap-1 bg-slate-950 px-2 py-1 rounded-lg border border-slate-800">
                      <Briefcase className="w-3 h-3 text-amber-400" />
                      {venue._count?.services ?? venue.services?.length ?? 0} Services
                    </span>
                    <span className="inline-flex items-center gap-1 bg-slate-950 px-2 py-1 rounded-lg border border-slate-800">
                      <Calendar className="w-3 h-3 text-cyan-400" />
                      {venue._count?.bookings ?? 0} Bookings
                    </span>
                  </div>
                </div>

                {/* Decoupled Card CTAs (Exact E-Commerce Composer Parity) */}
                <div className="pt-4 border-t border-slate-800 space-y-2.5">
                  {/* 1-Click Copy Pitch Message */}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(buildVenuePitchMessage(venue.name, venue.slug, origin), `pitch-${venue.id}`)
                    }
                    className={`w-full py-2 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                      copiedField === `pitch-${venue.id}`
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-950 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/10'
                    }`}
                  >
                    {copiedField === `pitch-${venue.id}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    {copiedField === `pitch-${venue.id}` ? 'Pitch Message Copied!' : 'Copy Pitch Message'}
                  </button>

                  {/* Mark Pitched + Hide Venue */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={togglingId === `pitch-${venue.id}`}
                      onClick={() => void handleTogglePitched(venue)}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                        exp.isPitched
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300'
                      }`}
                    >
                      {exp.isPitched ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Send className="w-3.5 h-3.5 text-cyan-400" />
                      )}
                      {exp.isPitched ? 'Pitched' : 'Mark Pitched'}
                    </button>

                    <button
                      type="button"
                      disabled={togglingId === `hide-${venue.id}`}
                      onClick={() => void handleToggleHidden(venue)}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                        exp.isHidden
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-amber-500/40 hover:text-amber-300'
                      }`}
                    >
                      {exp.isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {exp.isHidden ? 'Unhide' : 'Hide Venue'}
                    </button>
                  </div>

                  {/* Primary Action Row: Live Venue | Preview | Configure | Credentials | Delete */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to={`/v/${venue.slug}`}
                      target="_blank"
                      className="flex-1 min-w-[105px] py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      Live Venue
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>

                    <Link
                      to={`/admin/preview/${venue.slug}`}
                      className="py-2 px-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 transition"
                      title="Preview Storefront"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleOpenConfigure(venue)}
                      className="py-2 px-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 transition"
                      title="Configure Venue Name, Theme, Gateways & Maps"
                    >
                      <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                      Configure
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setVaultVenue(venue);
                        setShowVaultPwd(false);
                      }}
                      className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 inline-flex items-center gap-1 transition"
                      title="Venue Admin Credentials Vault"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Creds
                    </button>

                    <button
                      type="button"
                      disabled={deletingId === venue.id}
                      onClick={() => void handleDelete(venue)}
                      className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/15 transition"
                      title="Delete Venue"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Venue Admin Credential Vault Modal */}
      {vaultVenue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-amber-500/30 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Venue Admin Vault</h3>
                  <p className="text-xs text-slate-400">
                    {vaultVenue.name} (/v/{vaultVenue.slug})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVaultVenue(null)}
                className="text-slate-400 hover:text-white text-xl leading-none"
              >
                &times;
              </button>
            </div>

            {vaultCreds ? (
              <div className="space-y-3 text-xs">
                <p className="text-slate-300 leading-relaxed">
                  Isolated Venue Admin credentials provisioned exclusively for <strong>{vaultVenue.name}</strong>.
                </p>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Venue Admin Email</span>
                    <span className="text-sm font-mono text-emerald-400 truncate block">{vaultCreds.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(vaultCreds.email, 'v-email')}
                    className="p-1.5 rounded-lg bg-slate-900 text-slate-300 hover:text-white"
                  >
                    {copiedField === 'v-email' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Default Password</span>
                    <span className="text-sm font-mono text-amber-400 truncate block">
                      {showVaultPwd ? vaultCreds.defaultPassword : '••••••••••••'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowVaultPwd((p) => !p)}
                      className="p-1.5 rounded-lg bg-slate-900 text-slate-300 hover:text-white"
                    >
                      {showVaultPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(vaultCreds.defaultPassword, 'v-pwd')}
                      className="p-1.5 rounded-lg bg-slate-900 text-slate-300 hover:text-white"
                    >
                      {copiedField === 'v-pwd' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Branded Venue Admin Login</span>
                    <span className="font-mono text-cyan-400 truncate block">{origin}/v/{vaultVenue.slug}/admin</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(`${origin}/v/${vaultVenue.slug}/admin`, 'v-login')}
                    className="p-1.5 rounded-lg bg-slate-900 text-slate-300 hover:text-white"
                  >
                    {copiedField === 'v-login' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Hello! Here are the access details for your booking website "${vaultVenue.name}":\n\n` +
                      `🌐 Live Booking Page: ${origin}/v/${vaultVenue.slug}\n` +
                      `🔐 Venue Admin Login: ${origin}/v/${vaultVenue.slug}/admin\n` +
                      `👤 Admin Email: ${vaultCreds.email}\n` +
                      `🔑 Password: ${vaultCreds.defaultPassword}\n\n` +
                      `You can sign in anytime and update your password from the top navbar.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold inline-flex items-center justify-center gap-2 transition"
                >
                  <MessageSquare className="w-4 h-4" />
                  Share via WhatsApp to Client
                </a>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-2 text-xs text-slate-400">
                <AlertCircle className="w-6 h-6 mx-auto text-slate-500" />
                <p>This demo venue was created prior to automatic Venue Admin Vault provisioning. Branded login URL:</p>
                <code className="text-cyan-400 block">{origin}/v/{vaultVenue.slug}/admin</code>
              </div>
            )}

            <button
              type="button"
              onClick={() => setVaultVenue(null)}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* SuperAdmin Configure Venue Modal (Name, Slug, Theme, Allowed Payment Gateways, Google Maps) */}
      {editingVenue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="max-w-xl w-full rounded-2xl bg-slate-900 border border-cyan-500/30 p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">SuperAdmin Venue Configuration</h3>
                  <p className="text-xs text-slate-400">
                    Edit identity, theme, Google Maps & permitted payment gateways
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingVenue(null)}
                className="text-slate-400 hover:text-white text-xl leading-none"
              >
                &times;
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveConfigure} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Venue Name *</label>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Business Type / Niche</label>
                  <input
                    value={editNiche}
                    onChange={(e) => setEditNiche(e.target.value)}
                    placeholder="e.g. Luxury Spa & Aesthetics"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">URL Slug *</label>
                <input
                  value={editSlug}
                  onChange={(e) =>
                    setEditSlug(
                      e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
                    )
                  }
                  required
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                />
                <span className="text-[11px] font-mono text-emerald-400 mt-1 block">
                  Live URL: {origin}/v/{editSlug || 'your-slug'}
                </span>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                  Google Maps Share / Embed URL (Optional)
                </label>
                <input
                  value={editMapsUrl}
                  onChange={(e) => setEditMapsUrl(e.target.value)}
                  placeholder="https://maps.google.com/... or street address"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              {/* Storefront Theme Picker */}
              <div className="space-y-2 pt-3 border-t border-slate-800">
                <label className="font-bold text-white flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-emerald-400" />
                  Venue Storefront &amp; Venue Admin Theme
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                  {VENUE_THEMES.map((t) => {
                    const selected = editThemeId === t.id;
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setEditThemeId(t.id)}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          selected
                            ? 'bg-slate-950 border-emerald-500 ring-1 ring-emerald-500/40'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                              style={{ backgroundColor: t.swatches[1] }}
                            />
                            <span className="font-bold text-white truncate">{t.name}</span>
                          </div>
                          <span className="text-[9px] font-mono uppercase text-slate-400">
                            {t.isLight ? 'light' : 'dark'}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 block truncate mt-0.5">{t.bestFor}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Permitted Payment Gateways Filter */}
              <div className="space-y-2 pt-3 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-white flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-cyan-400" />
                    Permitted Venue Payment Modes
                  </label>
                  <span className="text-[10px] font-mono text-cyan-400">
                    {editGateways.length} / {PLATFORM_PAYMENT_SYSTEMS.length} Active
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Unchecked payment options are hidden from this venue's Admin Payments tab and checkout.
                </p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {PLATFORM_PAYMENT_SYSTEMS.map((gw) => {
                    const checked = editGateways.includes(gw.id);
                    return (
                      <div
                        key={gw.id}
                        onClick={() => handleToggleGateway(gw.id)}
                        className={`p-2.5 rounded-xl border cursor-pointer flex items-start gap-2.5 select-none transition ${
                          checked
                            ? 'bg-cyan-500/10 border-cyan-500/40'
                            : 'bg-slate-950/60 border-slate-800 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <div
                          className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                              : 'border-slate-600 bg-slate-950'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-white block">{gw.name}</span>
                          <span className="text-[10px] text-slate-400 block">{gw.desc}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingVenue(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold"
                >
                  {isSavingEdit ? 'Saving...' : 'Save Venue Config'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
