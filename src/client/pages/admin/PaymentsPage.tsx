import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Save,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Trash2,
  RotateCcw,
  Image as ImageIcon,
} from 'lucide-react';
import { apiFetch, getAbsoluteApiUrl } from '../../lib/api';
import { useAdminVenues, AdminVenue } from '../../hooks/useAdminVenues';
import { AdminVenueHeaderBar } from '../../components/AdminVenueHeaderBar';
import { PaymentReviewQueue } from '../../components/PaymentReviewQueue';
import { PaymentGatewayLogo, PaymentCardBadges, DirectChannelLogo } from '../../components/PaymentMethodVisual';
import {
  BookingGatewayId,
  DEFAULT_CARD_NETWORK_BADGES,
  DEFAULT_DIRECT_CHANNEL_LOGOS,
  DEFAULT_PAYMENT_GATEWAY_BADGES,
  DEFAULT_PAYMENT_GATEWAY_LOGOS,
  OPEN_SOURCE_PAYMENT_LOGO_PRESETS,
  VenuePaymentSettings,
  extractVenuePaymentSettings,
} from '../../../shared/paymentConfig';
import {
  extractVenueExperienceConfig,
  getEffectiveVenueCurrency,
} from '../../../shared/venueThemes';

export const PaymentsPage: React.FC = () => {
  const { venues, selectedVenue, selectedVenueId, setSelectedVenueId, loading, reloadVenues, updateVenueInList } =
    useAdminVenues();

  const [paySettings, setPaySettings] = useState<VenuePaymentSettings | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (!selectedVenue) return;
    setPaySettings(extractVenuePaymentSettings(selectedVenue.paymentInstructions));
    setFeedback(null);
  }, [selectedVenue?.id]);

  const toggleReveal = (k: string) => setRevealed((p) => ({ ...p, [k]: !p[k] }));
  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVenue || !paySettings) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ venue: AdminVenue }>(`/venues/${selectedVenue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          paymentInstructions: {
            ...(selectedVenue.paymentInstructions || {}),
            paymentSettings: paySettings,
          },
        }),
      });
      updateVenueInList(res.venue);
      setFeedback({ ok: true, msg: 'Decoupled payment gateways & live/test credentials saved!' });
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const exp = extractVenueExperienceConfig(selectedVenue);
  const allowed = exp.allowedPaymentGateways;
  const isAllowed = (id: string) => allowed.includes(id);
  const origin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://www.haveyourbusiness.online';

  return (
    <div className="space-y-8 pb-12">
      <AdminVenueHeaderBar
        title="Payment Gateways & Settlements"
        subtitle="Configure isolated per-venue Paystack (Live/Test toggle), M-Pesa STK Push, Stripe, PayPal, and Direct Transfer handles."
        badge="Decoupled Payments"
        venues={venues}
        selectedVenue={selectedVenue}
        selectedVenueId={selectedVenueId}
        onSelectVenue={setSelectedVenueId}
      />

      {loading || !selectedVenue || !paySettings ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin v-accent-text" />
        </div>
      ) : (
        <>
          <form onSubmit={handleSave} className="space-y-6 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 text-slate-400">
                <CreditCard className="w-4 h-4 v-accent-text" />
                <span>
                  Permitted for this venue:{' '}
                  <strong className="text-white">{allowed.join(', ')}</strong>
                </span>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold inline-flex items-center gap-1.5 shadow-lg"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Payment Settings'}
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

            {/* 1. PAYSTACK DUAL LIVE / TEST DECOUPLED MODE */}
            {isAllowed('PAYSTACK') && (
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">Paystack Cards &amp; Mobile Money</h3>
                    <p className="text-[11px] text-slate-400">
                      Store both Live and Test keys side-by-side and switch modes anytime without losing credentials.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setPaySettings({
                          ...paySettings,
                          paystack: { ...paySettings.paystack, testMode: !paySettings.paystack.testMode },
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg font-bold border transition ${
                        paySettings.paystack.testMode
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      }`}
                    >
                      {paySettings.paystack.testMode ? 'Mode: SANDBOX TEST (Click for Live)' : 'Mode: LIVE PRODUCTION (Click for Test)'}
                    </button>
                    <label className="flex items-center gap-1.5 font-bold text-white">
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
                      Enabled
                    </label>
                  </div>
                </div>

                {paySettings.paystack.enabled && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div
                        className={`p-4 rounded-xl border space-y-2.5 ${
                          !paySettings.paystack.testMode
                            ? 'bg-emerald-500/5 border-emerald-500/40'
                            : 'bg-slate-950 border-slate-800 opacity-80'
                        }`}
                      >
                        <span className="font-bold text-white block">
                          Live Production Keys {!paySettings.paystack.testMode && '• ACTIVE'}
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
                            type={revealed.psLive ? 'text' : 'password'}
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
                            onClick={() => toggleReveal('psLive')}
                            className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                          >
                            {revealed.psLive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div
                        className={`p-4 rounded-xl border space-y-2.5 ${
                          paySettings.paystack.testMode
                            ? 'bg-amber-500/5 border-amber-500/40'
                            : 'bg-slate-950 border-slate-800 opacity-80'
                        }`}
                      >
                        <span className="font-bold text-white block">
                          Sandbox / Test Keys {paySettings.paystack.testMode && '• ACTIVE'}
                        </span>
                        <input
                          value={paySettings.paystack.testPublicKey || ''}
                          onChange={(e) =>
                            setPaySettings({
                              ...paySettings,
                              paystack: { ...paySettings.paystack, testPublicKey: e.target.value },
                            })
                          }
                          placeholder="pk_test_..."
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                        />
                        <div className="relative">
                          <input
                            type={revealed.psTest ? 'text' : 'password'}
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
                            onClick={() => toggleReveal('psTest')}
                            className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                          >
                            {revealed.psTest ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase font-bold text-emerald-400 block">
                            Paystack Callback URL
                          </span>
                          <code className="text-[11px] text-slate-300 font-mono truncate block">
                            {origin}/v/{selectedVenue.slug}
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(`${origin}/v/${selectedVenue.slug}`, 'cb')}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white shrink-0 inline-flex items-center gap-1"
                        >
                          {copiedKey === 'cb' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          Copy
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
                          onClick={() => handleCopy(getAbsoluteApiUrl('/webhooks/paystack'), 'wh')}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white shrink-0 inline-flex items-center gap-1"
                        >
                          {copiedKey === 'wh' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          Copy
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. M-PESA STK PUSH */}
            {isAllowed('MPESA') && (
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">M-Pesa STK Push (PayHero / Safaricom Daraja)</h3>
                    <p className="text-[11px] text-slate-400">Direct phone prompt for Kenya &amp; East Africa bookings.</p>
                  </div>
                  <label className="flex items-center gap-1.5 font-bold text-white">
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
                    Enabled
                  </label>
                </div>

                {paySettings.mpesa.enabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={paySettings.mpesa.provider}
                      onChange={(e) =>
                        setPaySettings({
                          ...paySettings,
                          mpesa: { ...paySettings.mpesa, provider: e.target.value as 'PAYHERO' | 'DARAJA' },
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="PAYHERO">PayHero Kenya</option>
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
                      placeholder={paySettings.mpesa.provider === 'PAYHERO' ? 'PayHero Channel ID' : 'Shortcode'}
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                    />
                    <div className="relative">
                      <input
                        type={revealed.mpesa ? 'text' : 'password'}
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
                        placeholder="Auth Token / Secret"
                        className="w-full pl-3 pr-9 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => toggleReveal('mpesa')}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                      >
                        {revealed.mpesa ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. STRIPE, PAYPAL & PAY AT VENUE */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {isAllowed('STRIPE') && (
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">Stripe Global Cards</span>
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
                        className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                      />
                      <div className="relative">
                        <input
                          type={revealed.stripe ? 'text' : 'password'}
                          value={paySettings.stripe.secretKey || ''}
                          onChange={(e) =>
                            setPaySettings({
                              ...paySettings,
                              stripe: { ...paySettings.stripe, secretKey: e.target.value },
                            })
                          }
                          placeholder="sk_live_... or sk_test_..."
                          className="w-full pl-2.5 pr-8 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => toggleReveal('stripe')}
                          className="absolute right-2 top-2 text-slate-400 hover:text-white"
                        >
                          {revealed.stripe ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isAllowed('PAYPAL') && (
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
                        className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                      />
                      <div className="relative">
                        <input
                          type={revealed.paypal ? 'text' : 'password'}
                          value={paySettings.paypal.secret || ''}
                          onChange={(e) =>
                            setPaySettings({
                              ...paySettings,
                              paypal: { ...paySettings.paypal, secret: e.target.value },
                            })
                          }
                          placeholder="PayPal Secret"
                          className="w-full pl-2.5 pr-8 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => toggleReveal('paypal')}
                          className="absolute right-2 top-2 text-slate-400 hover:text-white"
                        >
                          {revealed.paypal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isAllowed('PAY_AT_VENUE') && (
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">Pay at Venue ($0 Upfront)</span>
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
                    Allows customers to lock their slot immediately and settle the full fee on arrival.
                  </p>
                </div>
              )}
            </div>

            {/* 4.5 CONFIGURABLE STOREFRONT PAYMENT LOGOS & CARD BADGES */}
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 v-accent-text" />
                    Storefront Payment Method Logos &amp; Card Images
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Customize the open-source logos shown to customers on your storefront and booking checkout. Leave blank to inherit Platform Defaults / open-source logos.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(
                  [
                    { id: 'PAYSTACK' as BookingGatewayId, title: 'Paystack', key: 'paystack' as const, supportsCards: true },
                    { id: 'STRIPE' as BookingGatewayId, title: 'Stripe Cards', key: 'stripe' as const, supportsCards: true },
                    { id: 'PAYPAL' as BookingGatewayId, title: 'PayPal', key: 'paypal' as const, supportsCards: false },
                    { id: 'MPESA' as BookingGatewayId, title: 'M-Pesa STK', key: 'mpesa' as const, supportsCards: false },
                    { id: 'PROOF_OF_PAYMENT' as BookingGatewayId, title: 'Direct Transfer / Proof', key: 'proofOfPayment' as const, supportsCards: false },
                    { id: 'PAY_AT_VENUE' as BookingGatewayId, title: 'Pay at Venue', key: 'payAtVenue' as const, supportsCards: false },
                  ]
                ).map((item) => {
                  const currentLogo = paySettings[item.key].logoUrl || '';
                  const currentBadges =
                    item.supportsCards
                      ? (paySettings[item.key] as { cardBadges?: string[] }).cardBadges ??
                        DEFAULT_PAYMENT_GATEWAY_BADGES[item.id] ??
                        []
                      : [];
                  const updateLogo = (url: string) =>
                    setPaySettings({
                      ...paySettings,
                      [item.key]: { ...paySettings[item.key], logoUrl: url },
                    });
                  const toggleCardBadge = (badgeUrl: string) => {
                    if (!item.supportsCards) return;
                    const nextBadges = currentBadges.includes(badgeUrl)
                      ? currentBadges.filter((u) => u !== badgeUrl)
                      : [...currentBadges, badgeUrl];
                    setPaySettings({
                      ...paySettings,
                      [item.key]: { ...paySettings[item.key], cardBadges: nextBadges },
                    });
                  };

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <PaymentGatewayLogo
                            gatewayId={item.id}
                            paymentSettings={paySettings}
                            size="md"
                            alt={item.title}
                          />
                          <div className="min-w-0">
                            <span className="font-bold text-white block truncate">{item.title}</span>
                            {item.supportsCards && (
                              <PaymentCardBadges gatewayId={item.id} paymentSettings={paySettings} size="xs" />
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateLogo(DEFAULT_PAYMENT_GATEWAY_LOGOS[item.id] || '')}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                          title="Reset to default open-source logo"
                        >
                          <RotateCcw className="w-3 h-3" /> Default
                        </button>
                      </div>

                      <input
                        value={currentLogo}
                        onChange={(e) => updateLogo(e.target.value)}
                        placeholder={DEFAULT_PAYMENT_GATEWAY_LOGOS[item.id] || 'https://... (custom logo URL)'}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono text-[11px]"
                      />

                      <div className="flex flex-wrap gap-1">
                        {OPEN_SOURCE_PAYMENT_LOGO_PRESETS.filter(
                          (p) => !p.gateway || p.gateway === item.id || item.id === 'PROOF_OF_PAYMENT'
                        )
                          .slice(0, 6)
                          .map((preset) => (
                            <button
                              key={`${item.id}-${preset.label}`}
                              type="button"
                              onClick={() => updateLogo(preset.url)}
                              className={`px-1.5 py-0.5 rounded border text-[10px] transition ${
                                currentLogo === preset.url
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                      </div>

                      {item.supportsCards && (
                        <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                          <span className="text-[10px] text-slate-400 font-semibold block">
                            Card Network Badges Displayed:
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(DEFAULT_CARD_NETWORK_BADGES).map(([code, badge]) => {
                              const checked = currentBadges.includes(badge.url);
                              return (
                                <label
                                  key={code}
                                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] cursor-pointer ${
                                    checked
                                      ? 'bg-slate-900 border-emerald-500/40 text-white'
                                      : 'bg-slate-950 border-slate-800 text-slate-500'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleCardBadge(badge.url)}
                                  />
                                  <img src={badge.url} alt={badge.label} className="h-3.5 w-auto rounded-[2px]" />
                                  <span>{badge.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. DIRECT TRANSFER / PROOF OF PAYMENT CHANNELS */}
            {isAllowed('PROOF_OF_PAYMENT') && (
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Direct Transfer &amp; Proof of Payment Channels (Click-to-Reveal)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Only enabled channels with account details appear cleanly in checkout.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setPaySettings({
                          ...paySettings,
                          proofOfPayment: {
                            ...paySettings.proofOfPayment,
                            channels: [
                              ...paySettings.proofOfPayment.channels,
                              {
                                id: `custom-${Date.now()}`,
                                name: 'Custom Transfer',
                                enabled: true,
                                accountDetails: '',
                                instructions: 'Include your booking reference in the transfer note.',
                              },
                            ],
                          },
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Channel
                    </button>
                    <label className="flex items-center gap-1.5 font-bold text-white">
                      <input
                        type="checkbox"
                        checked={paySettings.proofOfPayment.enabled}
                        onChange={(e) =>
                          setPaySettings({
                            ...paySettings,
                            proofOfPayment: { ...paySettings.proofOfPayment, enabled: e.target.checked },
                          })
                        }
                      />
                      Enabled
                    </label>
                  </div>
                </div>

                {paySettings.proofOfPayment.enabled && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {paySettings.proofOfPayment.channels.map((ch, idx) => (
                      <div key={ch.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 font-bold text-white">
                            <input
                              type="checkbox"
                              checked={ch.enabled}
                              onChange={(e) =>
                                setPaySettings({
                                  ...paySettings,
                                  proofOfPayment: {
                                    ...paySettings.proofOfPayment,
                                    channels: paySettings.proofOfPayment.channels.map((c, i) =>
                                      i === idx ? { ...c, enabled: e.target.checked } : c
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
                                    channels: paySettings.proofOfPayment.channels.map((c, i) =>
                                      i === idx ? { ...c, name: e.target.value } : c
                                    ),
                                  },
                                })
                              }
                              className="bg-transparent text-white font-bold focus:outline-none"
                            />
                          </label>
                          {ch.id.startsWith('custom-') && (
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
                              className="text-rose-400 hover:text-rose-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <DirectChannelLogo channel={ch} size="sm" />
                          <input
                            value={ch.logoUrl || ''}
                            onChange={(e) =>
                              setPaySettings({
                                ...paySettings,
                                proofOfPayment: {
                                  ...paySettings.proofOfPayment,
                                  channels: paySettings.proofOfPayment.channels.map((c, i) =>
                                    i === idx ? { ...c, logoUrl: e.target.value } : c
                                  ),
                                },
                              })
                            }
                            placeholder={DEFAULT_DIRECT_CHANNEL_LOGOS[ch.id] || 'Optional logo URL (https://...)'}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 font-mono text-[11px]"
                          />
                        </div>
                        <input
                          value={ch.accountDetails}
                          onChange={(e) =>
                            setPaySettings({
                              ...paySettings,
                              proofOfPayment: {
                                ...paySettings.proofOfPayment,
                                channels: paySettings.proofOfPayment.channels.map((c, i) =>
                                  i === idx ? { ...c, accountDetails: e.target.value } : c
                                ),
                              },
                            })
                          }
                          placeholder="Till / Paybill / Handle / IBAN"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Pending Proof of Payment Review Queue */}
          <div className="pt-4 border-t border-slate-800">
            <h2 className="text-base font-bold text-white mb-4">Manual Proof-of-Payment Review Queue</h2>
            <PaymentReviewQueue
              venueId={selectedVenue.id}
              currency={getEffectiveVenueCurrency(selectedVenue)}
              onReviewCompleted={reloadVenues}
            />
          </div>
        </>
      )}
    </div>
  );
};
