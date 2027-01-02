import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  Plus,
  ExternalLink,
  Settings,
  CheckCircle2,
  LogOut,
  Layers,
  Shield,
  Briefcase,
  Users,
  Calendar,
  ShieldAlert,
  Copy,
  Check,
  Palette,
  KeyRound,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { INDUSTRY_PACKS, IndustryPackKey } from '../../shared/industryPacks';
import { ServiceCatalogManager } from '../components/ServiceCatalogManager';
import { StaffRosterManager } from '../components/StaffRosterManager';
import { MerchantCalendarManager } from '../components/MerchantCalendarManager';
import { PaymentReviewQueue } from '../components/PaymentReviewQueue';
import { VenueComposerWizard } from '../components/VenueComposerWizard';
import { ExportAndSecurityPanel } from '../components/ExportAndSecurityPanel';
import { VenueSettingsStudio } from '../components/VenueSettingsStudio';
import {
  applyVenueTheme,
  buildVenuePitchMessage,
  getEffectiveVenueCurrency,
  getVenueThemeDefinition,
  resolveVenueThemeId,
} from '../../shared/venueThemes';

interface MerchantVenue {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description?: string;
  industryPack: IndustryPackKey;
  currency: 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD';
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
  cancellationWindowHrs: number;
  cancellationPolicy?: string;
  whatsappPhone: string;
  contactEmail?: string;
  logoUrl?: string;
  address?: string;
  city?: string;
  country: string;
  themeConfig?: Record<string, any>;
  paymentInstructions?: Record<string, any>;
  services: { id: string; name: string; price: number; durationMin: number }[];
  staffMembers: { id: string; name: string; roleTitle: string }[];
}

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  const [searchParams] = useSearchParams();
  const venueIdParam = searchParams.get('venueId');

  const [venues, setVenues] = useState<MerchantVenue[]>([]);
  const [selectedVenue, setSelectedVenue] = useState<MerchantVenue | null>(null);
  const [activeTab, setActiveTab] = useState<
    'calendar' | 'reviews' | 'services' | 'staff' | 'settings' | 'export'
  >('calendar');
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadMyVenues = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ venues: MerchantVenue[] }>('/venues/my-venues');
      setVenues(res.venues);
      if (res.venues.length > 0) {
        setSelectedVenue((prev) => {
          if (venueIdParam) {
            const matched = res.venues.find((v) => v.id === venueIdParam);
            if (matched) return matched;
          }
          if (!prev) return res.venues[0];
          return res.venues.find((v) => v.id === prev.id) || res.venues[0];
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load venues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMyVenues();
  }, []);

  // Synchronize Venue Admin Portal aesthetic with the active venue's storefront theme!
  useEffect(() => {
    if (selectedVenue) {
      applyVenueTheme(resolveVenueThemeId(selectedVenue));
    } else {
      applyVenueTheme('luxe-dark');
    }
  }, [selectedVenue?.id, selectedVenue?.themeConfig?.themeId]);

  const handleCopyText = (text: string, key: string, toast?: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(key);
    if (toast) setStatusMessage(toast);
    setTimeout(() => setCopiedId(null), 2200);
  };

  const activeCurrency = getEffectiveVenueCurrency(selectedVenue);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 v-accent-text font-bold truncate">
            <Sparkles className="w-5 h-5 shrink-0" />
            <span className="truncate">
              {selectedVenue ? `${selectedVenue.name} • Admin` : 'Booking Studio Composer'}
            </span>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono hidden sm:inline">
            {user?.role}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs text-slate-400 hidden md:inline">{user?.email}</span>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Venue
          </button>
          <button
            onClick={logout}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {statusMessage && (
          <div className="mb-6 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMessage}
            </span>
            <button onClick={() => setStatusMessage(null)} className="text-xs underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="mb-6 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {loading ? (
          <div className="text-sm text-slate-400">Loading venues...</div>
        ) : venues.length === 0 ? (
          <div className="p-12 rounded-2xl bg-slate-900 border border-slate-800 text-center max-w-xl mx-auto">
            <Layers className="w-10 h-10 v-accent-text mx-auto mb-3" />
            <h2 className="text-xl font-bold text-white mb-2">
              Compose Your First Booking Storefront
            </h2>
            <p className="text-xs text-slate-400 mb-6">
              Launch a themed appointment website with deposit protection, real-time slots, M-Pesa / Paystack / Direct Transfer, and automated calendar confirmations.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Launch New Venue Storefront
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            {/* Sidebar Venue Registry Cards (Theme Glance + Copy Pitch + Branded Admin Login) */}
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Venue Registry ({venues.length})
              </div>
              {venues.map((v) => {
                const themeDef = getVenueThemeDefinition(resolveVenueThemeId(v));
                const isSelected = selectedVenue?.id === v.id;
                const origin =
                  typeof window !== 'undefined' && window.location.origin.startsWith('http')
                    ? window.location.origin
                    : 'https://haveyourshop.online';

                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedVenue(v)}
                    className={`cursor-pointer p-4 rounded-2xl border transition space-y-3 ${
                      isSelected
                        ? 'bg-slate-900 border-brand-500 ring-1 ring-brand-500/30'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-sm text-white truncate">{v.name}</div>
                      <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                        /v/{v.slug}
                      </div>
                    </div>

                    {/* Theme Glance Pill */}
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: themeDef.swatches[1] }}
                        />
                        <span className="truncate">{themeDef.name}</span>
                      </span>
                      <span className="font-mono text-slate-400 shrink-0">
                        {getEffectiveVenueCurrency(v)}
                      </span>
                    </div>

                    {/* Pitch & Branded Admin Login Quick CTAs */}
                    <div
                      className="flex items-center gap-1.5 pt-2 border-t border-slate-800/80"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            buildVenuePitchMessage(v.name, v.slug, origin),
                            `pitch-${v.id}`,
                            `Copied outreach pitch for "${v.name}"!`
                          )
                        }
                        className="flex-1 py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-semibold text-slate-200 inline-flex items-center justify-center gap-1 transition"
                        title="Copy personalized sales pitch message"
                      >
                        {copiedId === `pitch-${v.id}` ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 v-accent-text" />
                        )}
                        {copiedId === `pitch-${v.id}` ? 'Copied Pitch' : 'Copy Pitch'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            `${origin}/v/${v.slug}/admin`,
                            `login-${v.id}`,
                            `Copied branded admin login link for "${v.name}"!`
                          )
                        }
                        className="py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-semibold text-slate-300 inline-flex items-center justify-center gap-1 transition"
                        title="Copy venue-branded admin login link"
                      >
                        {copiedId === `login-${v.id}` ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <KeyRound className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Venue Studio Panel */}
            {selectedVenue && (
              <div className="lg:col-span-3 space-y-6">
                <div className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-[11px] v-accent-text font-bold uppercase tracking-wider">
                      {(selectedVenue.themeConfig as any)?.businessTypeLabel ||
                        INDUSTRY_PACKS[selectedVenue.industryPack]?.label ||
                        selectedVenue.industryPack}
                    </span>
                    <h1 className="text-2xl font-bold text-white">{selectedVenue.name}</h1>
                    <p className="text-xs text-slate-400">{selectedVenue.tagline}</p>
                  </div>
                  <Link
                    to={`/v/${selectedVenue.slug}`}
                    target="_blank"
                    className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                  >
                    Open Live Storefront <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* Sub-Navigation Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
                  <button
                    onClick={() => setActiveTab('calendar')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      activeTab === 'calendar'
                        ? 'bg-brand-600'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" /> Calendar
                  </button>
                  <button
                    onClick={() => setActiveTab('reviews')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      activeTab === 'reviews'
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-900 text-amber-300 hover:bg-slate-800 border border-amber-500/20'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" /> Payment Queue
                  </button>
                  <button
                    onClick={() => setActiveTab('services')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      activeTab === 'services'
                        ? 'bg-brand-600'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" /> Services ({selectedVenue.services?.length || 0})
                  </button>
                  <button
                    onClick={() => setActiveTab('staff')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      activeTab === 'staff'
                        ? 'bg-brand-600'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" /> Team ({selectedVenue.staffMembers?.length || 0})
                  </button>
                  <button
                    onClick={() => setActiveTab('settings')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      activeTab === 'settings'
                        ? 'bg-brand-600'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" /> Theme, Payments &amp; Studio
                  </button>
                  <button
                    onClick={() => setActiveTab('export')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      activeTab === 'export'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-emerald-300 hover:bg-slate-800 border border-emerald-500/20'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" /> Export &amp; Security
                  </button>
                </div>

                {activeTab === 'export' && (
                  <ExportAndSecurityPanel
                    venueId={selectedVenue.id}
                    venueSlug={selectedVenue.slug}
                  />
                )}

                {activeTab === 'calendar' && (
                  <MerchantCalendarManager
                    venueId={selectedVenue.id}
                    currency={activeCurrency}
                    services={selectedVenue.services || []}
                    staffMembers={selectedVenue.staffMembers || []}
                  />
                )}

                {activeTab === 'reviews' && (
                  <PaymentReviewQueue
                    venueId={selectedVenue.id}
                    currency={activeCurrency}
                    onReviewCompleted={loadMyVenues}
                  />
                )}

                {activeTab === 'services' && (
                  <ServiceCatalogManager
                    venueId={selectedVenue.id}
                    currency={activeCurrency}
                    depositType={selectedVenue.depositType}
                    depositValue={selectedVenue.depositValue}
                    serviceOrder={(selectedVenue.themeConfig as any)?.serviceOrder}
                    staffMembers={selectedVenue.staffMembers || []}
                    availableVenues={venues}
                    onCatalogUpdated={loadMyVenues}
                  />
                )}

                {activeTab === 'staff' && (
                  <StaffRosterManager
                    venueId={selectedVenue.id}
                    services={selectedVenue.services || []}
                    onRosterUpdated={loadMyVenues}
                  />
                )}

                {activeTab === 'settings' && (
                  <VenueSettingsStudio
                    key={selectedVenue.id}
                    venue={selectedVenue}
                    onVenueSaved={(updated) => {
                      setSelectedVenue(updated);
                      setVenues((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
                    }}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4-Step Visual Venue Composer Wizard Modal */}
      {showCreateModal && (
        <VenueComposerWizard
          onClose={() => setShowCreateModal(false)}
          onVenueCreated={(newVenue) => {
            setVenues((prev) => [newVenue, ...prev]);
            setSelectedVenue(newVenue);
            setShowCreateModal(false);
            setStatusMessage(`Launched "${newVenue.name}" (/v/${newVenue.slug})!`);
          }}
        />
      )}
    </div>
  );
};
