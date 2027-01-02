import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Database,
  Cloud,
  Mail,
  MessageCircle,
  Sparkles,
  RefreshCw,
  Save,
  Send,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  RotateCcw,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  BookingGatewayId,
  DEFAULT_PAYMENT_GATEWAY_LOGOS,
  PlatformPaymentLogos,
} from '../../../shared/paymentConfig';

interface PlatformDefaults {
  brevo: {
    enabled: boolean;
    emailName: string;
    fromEmail: string;
    apiKey: string;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
    smtpPass: string;
  };
  tawkTo: {
    enabled: boolean;
    propertyId: string;
    widgetId: string;
  };
  paymentLogos?: PlatformPaymentLogos;
  defaultAnnouncement: string;
  updatedAt?: string;
}

export const SystemStatusPage: React.FC = () => {
  const [health, setHealth] = useState<any | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const [defaults, setDefaults] = useState<PlatformDefaults>({
    brevo: {
      enabled: true,
      emailName: 'Have Your Business Online',
      fromEmail: '',
      apiKey: '',
      smtpHost: 'smtp-relay.brevo.com',
      smtpPort: 587,
      smtpUser: '',
      smtpPass: '',
    },
    tawkTo: {
      enabled: false,
      propertyId: '',
      widgetId: 'default',
    },
    paymentLogos: { ...DEFAULT_PAYMENT_GATEWAY_LOGOS },
    defaultAnnouncement: '',
  });
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailTestResult, setEmailTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadAll = async (verifyEmail = false) => {
    setLoadingHealth(true);
    try {
      const [hRes, dRes] = await Promise.all([
        apiFetch<any>(`/health/system${verifyEmail ? '?verifyEmail=1' : ''}`),
        apiFetch<{ defaults: PlatformDefaults }>('/platform/defaults'),
      ]);
      setHealth(hRes);
      if (dRes?.defaults) setDefaults(dRes.defaults);
    } catch {
      // ignore
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    void loadAll(false);
  }, []);

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDefaults(true);
    setSaveFeedback(null);
    try {
      const res = await apiFetch<{ ok: boolean; defaults: PlatformDefaults }>('/platform/defaults', {
        method: 'PUT',
        body: JSON.stringify(defaults),
      });
      if (res.defaults) setDefaults(res.defaults);
      setSaveFeedback({
        ok: true,
        msg: 'Platform Default Brevo Email & Tawk.to Live Chat saved! All venues without custom overrides now inherit these automatically.',
      });
      void loadAll(false);
    } catch (err) {
      setSaveFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Failed to save platform defaults.',
      });
    } finally {
      setSavingDefaults(false);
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
          msg: `Live email delivered to ${res.to} via ${res.provider} (${res.latencyMs}ms)`,
        });
      } else {
        setEmailTestResult({ ok: false, msg: res.errorMessage || 'Test email failed.' });
      }
    } catch (err) {
      setEmailTestResult({ ok: false, msg: err instanceof Error ? err.message : 'Test failed' });
    } finally {
      setTestingEmail(false);
    }
  };

  const toggleReveal = (k: string) => setRevealed((p) => ({ ...p, [k]: !p[k] }));

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-emerald-400" />
            Platform Defaults &amp; System Diagnostics
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Plug &amp; Play global Brevo Email Relay + Tawk.to Live Chat defaults (used automatically whenever a venue hasn't configured its own).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll(true)}
          disabled={loadingHealth}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
          Verify Live Connections
        </button>
      </div>

      {/* Live Health Cards */}
      {health?.diagnostics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-bold uppercase text-[10px]">Neon PostgreSQL</span>
              <Database className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="font-bold text-white">{health.diagnostics.database?.status}</div>
            <div className="text-[11px] font-mono text-slate-400">
              Latency: {health.diagnostics.database?.latencyMs}ms
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-bold uppercase text-[10px]">Cloudinary CDN</span>
              <Cloud className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="font-bold text-white">{health.diagnostics.mediaStorage?.cloudName}</div>
            <div className="text-[11px] font-mono text-emerald-400">
              {health.diagnostics.mediaStorage?.status}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-bold uppercase text-[10px]">Default Email Relay</span>
              <Mail className="w-4 h-4 text-amber-400" />
            </div>
            <div className="font-bold text-white truncate">{health.diagnostics.emailDelivery?.provider}</div>
            <div className="text-[11px] font-mono text-slate-400 truncate">
              {health.diagnostics.emailDelivery?.verification
                ? health.diagnostics.emailDelivery.verification.ok
                  ? `Verified (${health.diagnostics.emailDelivery.verification.latencyMs}ms)`
                  : health.diagnostics.emailDelivery.verification.errorMessage
                : health.diagnostics.emailDelivery?.status}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-bold uppercase text-[10px]">Tawk.to &amp; AI Concierge</span>
              <Sparkles className="w-4 h-4 text-purple-400" />
            </div>
            <div className="font-bold text-white">
              Tawk.to: {health.diagnostics.liveChatDefaults?.enabled ? 'ACTIVE' : 'STANDBY'}
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Gemini AI: {health.diagnostics.aiConcierge?.status}
            </div>
          </div>
        </div>
      )}

      {/* Plug & Play Platform Defaults Form */}
      <form onSubmit={handleSaveDefaults} className="space-y-6 text-xs">
        {saveFeedback && (
          <div
            className={`p-3.5 rounded-xl border flex items-center gap-2 ${
              saveFeedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {saveFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{saveFeedback.msg}</span>
          </div>
        )}

        {/* 1. Plug & Play Brevo Email Relay Defaults */}
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  Platform Default Brevo Email Notifications (Plug &amp; Play)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Acts as the automatic booking confirmation &amp; announcement relay whenever a Venue Admin hasn't configured their own SMTP.
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={defaults.brevo.enabled}
                onChange={(e) =>
                  setDefaults({ ...defaults, brevo: { ...defaults.brevo, enabled: e.target.checked } })
                }
              />
              Enable Platform Brevo Default
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Default Sender / Email Name</label>
              <input
                value={defaults.brevo.emailName}
                onChange={(e) =>
                  setDefaults({ ...defaults, brevo: { ...defaults.brevo, emailName: e.target.value } })
                }
                placeholder="Have Your Business Online"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Verified Brevo Sender Email</label>
              <input
                type="email"
                value={defaults.brevo.fromEmail}
                onChange={(e) =>
                  setDefaults({ ...defaults, brevo: { ...defaults.brevo, fromEmail: e.target.value } })
                }
                placeholder="info.haveyourbusinessonline@gmail.com"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1">
                Brevo HTTPS API Key (Recommended for Render Free Tier — Port 443)
              </label>
              <div className="relative">
                <input
                  type={revealed.brevoApi ? 'text' : 'password'}
                  value={defaults.brevo.apiKey}
                  onChange={(e) =>
                    setDefaults({ ...defaults, brevo: { ...defaults.brevo, apiKey: e.target.value } })
                  }
                  placeholder="xkeysib-..."
                  className="w-full pl-3 pr-9 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                />
                <button
                  type="button"
                  onClick={() => toggleReveal('brevoApi')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                >
                  {revealed.brevoApi ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Brevo SMTP Host (Optional)</label>
              <input
                value={defaults.brevo.smtpHost}
                onChange={(e) =>
                  setDefaults({ ...defaults, brevo: { ...defaults.brevo, smtpHost: e.target.value } })
                }
                placeholder="smtp-relay.brevo.com"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Brevo SMTP Port</label>
              <input
                type="number"
                value={defaults.brevo.smtpPort}
                onChange={(e) =>
                  setDefaults({
                    ...defaults,
                    brevo: { ...defaults.brevo, smtpPort: Number(e.target.value) || 587 },
                  })
                }
                placeholder="587"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Brevo SMTP Login / Username</label>
              <input
                value={defaults.brevo.smtpUser}
                onChange={(e) =>
                  setDefaults({ ...defaults, brevo: { ...defaults.brevo, smtpUser: e.target.value } })
                }
                placeholder="a0b1c2001@smtp-brevo.com"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Brevo SMTP Key / Password</label>
              <div className="relative">
                <input
                  type={revealed.brevoSmtp ? 'text' : 'password'}
                  value={defaults.brevo.smtpPass}
                  onChange={(e) =>
                    setDefaults({ ...defaults, brevo: { ...defaults.brevo, smtpPass: e.target.value } })
                  }
                  placeholder="xsmtpsib-..."
                  className="w-full pl-3 pr-9 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                />
                <button
                  type="button"
                  onClick={() => toggleReveal('brevoSmtp')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                >
                  {revealed.brevoSmtp ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Live Test Email */}
          <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="Send test confirmation email to..."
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

        {/* 2. Plug & Play Tawk.to Default Live Chat + Announcement Fallback */}
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  Platform Default Tawk.to Live Chat &amp; Announcement Fallback
                </h2>
                <p className="text-[11px] text-slate-400">
                  Automatically activates live chat on venue storefronts that haven't plugged in their own Tawk.to widget yet.
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={defaults.tawkTo.enabled}
                onChange={(e) =>
                  setDefaults({ ...defaults, tawkTo: { ...defaults.tawkTo, enabled: e.target.checked } })
                }
              />
              Enable Default Tawk.to Fallback
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Tawk.to Property ID</label>
              <input
                value={defaults.tawkTo.propertyId}
                onChange={(e) =>
                  setDefaults({ ...defaults, tawkTo: { ...defaults.tawkTo, propertyId: e.target.value } })
                }
                placeholder="e.g. 65c8f1234567890abcdef123"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Tawk.to Widget ID</label>
              <input
                value={defaults.tawkTo.widgetId}
                onChange={(e) =>
                  setDefaults({ ...defaults, tawkTo: { ...defaults.tawkTo, widgetId: e.target.value } })
                }
                placeholder="default (or 1h...)"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1">
                Global Fallback Announcement Banner Text (Optional — used only when a venue has no custom banner)
              </label>
              <input
                value={defaults.defaultAnnouncement}
                onChange={(e) => setDefaults({ ...defaults, defaultAnnouncement: e.target.value })}
                placeholder="Instant online booking available • Lock your appointment in 60 seconds"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
              />
            </div>
          </div>
        </div>

        {/* 3. Platform Default Payment Method Logos */}
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  Platform Default Payment Method Logos (Open-Source Images)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Global default logos for PayPal, Stripe, Paystack, M-Pesa, Direct Transfer, and Pay at Venue. Individual venues can override any logo from their Payments tab.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                { id: 'PAYPAL' as BookingGatewayId, label: 'PayPal' },
                { id: 'STRIPE' as BookingGatewayId, label: 'Stripe (Cards)' },
                { id: 'PAYSTACK' as BookingGatewayId, label: 'Paystack' },
                { id: 'MPESA' as BookingGatewayId, label: 'M-Pesa STK' },
                { id: 'PROOF_OF_PAYMENT' as BookingGatewayId, label: 'Direct Transfer / Proof' },
                { id: 'PAY_AT_VENUE' as BookingGatewayId, label: 'Pay at Venue' },
              ]
            ).map((gw) => {
              const currentUrl =
                defaults.paymentLogos?.[gw.id] ?? DEFAULT_PAYMENT_GATEWAY_LOGOS[gw.id] ?? '';
              return (
                <div
                  key={gw.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3"
                >
                  <span className="h-9 w-16 px-1.5 rounded-lg bg-white border border-slate-200/70 inline-flex items-center justify-center shrink-0">
                    {currentUrl ? (
                      <img src={currentUrl} alt={gw.label} className="max-h-6 max-w-full object-contain" />
                    ) : (
                      <CreditCard className="w-4 h-4 text-slate-700" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{gw.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDefaults({
                            ...defaults,
                            paymentLogos: {
                              ...(defaults.paymentLogos || {}),
                              [gw.id]: DEFAULT_PAYMENT_GATEWAY_LOGOS[gw.id] || '',
                            },
                          })
                        }
                        className="text-[10px] text-slate-400 hover:text-emerald-300 inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset
                      </button>
                    </div>
                    <input
                      value={currentUrl}
                      onChange={(e) =>
                        setDefaults({
                          ...defaults,
                          paymentLogos: {
                            ...(defaults.paymentLogos || {}),
                            [gw.id]: e.target.value,
                          },
                        })
                      }
                      placeholder={DEFAULT_PAYMENT_GATEWAY_LOGOS[gw.id] || 'https://...'}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono text-[11px]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingDefaults}
            className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold inline-flex items-center gap-2 shadow-lg"
          >
            <Save className="w-4 h-4" />
            {savingDefaults ? 'Saving Defaults...' : 'Save Platform Defaults'}
          </button>
        </div>
      </form>
    </div>
  );
};
