import React, { useEffect, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Sparkles, Lock, Mail, User, Phone, ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth, AuthUser } from '../context/AuthContext';
import {
  applyVenueTheme,
  cacheVenueTheme,
  getVenueThemeDefinition,
  resolveVenueThemeId,
} from '../../shared/venueThemes';

interface BrandedVenueInfo {
  id: string;
  name: string;
  slug: string;
  tagline?: string;
  logoUrl?: string;
  industryPack?: string;
  themeConfig?: any;
}

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const venueSlug = searchParams.get('venue');
  const initialMode = searchParams.get('mode') === 'register' && !venueSlug ? 'register' : 'login';

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [brandedVenue, setBrandedVenue] = useState<BrandedVenueInfo | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  // Match venue's exact visual theme on its branded Admin Portal Login (?venue=<slug>)
  useEffect(() => {
    if (!venueSlug) {
      applyVenueTheme('luxe-dark');
      setBrandedVenue(null);
      return;
    }
    apiFetch<{ venue: BrandedVenueInfo }>(`/venues/slug/${venueSlug}`)
      .then((res) => {
        setBrandedVenue(res.venue);
        const resolved = resolveVenueThemeId(res.venue);
        applyVenueTheme(resolved);
        cacheVenueTheme(res.venue.slug, resolved);
      })
      .catch(() => {
        applyVenueTheme('luxe-dark');
      });
  }, [venueSlug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { email, password, fullName, phone, role: 'MERCHANT' };

      const res = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      login(res.token, res.user);
      if (res.user.role === 'SUPER_ADMIN') {
        navigate(brandedVenue ? `/admin/dashboard?venueId=${brandedVenue.id}` : '/admin/venues');
      } else if (res.user.role === 'STAFF') {
        navigate('/admin/bookings');
      } else {
        navigate('/admin/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const activeThemeId = brandedVenue ? resolveVenueThemeId(brandedVenue) : 'luxe-dark';
  const activeThemeDef = getVenueThemeDefinition(activeThemeId);

  return (
    <div
      data-venue-theme={activeThemeId}
      data-theme-mode={activeThemeDef.isLight ? 'light' : 'dark'}
      className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center px-4 py-12"
    >
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          {brandedVenue ? (
            <Link
              to={`/v/${brandedVenue.slug}`}
              className="inline-flex items-center gap-2.5 v-accent-text font-bold text-sm"
            >
              {brandedVenue.logoUrl ? (
                <img
                  src={brandedVenue.logoUrl}
                  alt={brandedVenue.name}
                  className="w-7 h-7 rounded-lg object-cover border border-slate-700"
                />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{brandedVenue.name}</span>
            </Link>
          ) : (
            <Link to="/" className="inline-flex items-center gap-2 v-accent-text font-semibold text-sm">
              <Sparkles className="w-4 h-4" />
              Have Your Business Online™
            </Link>
          )}
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 v-accent-text border border-slate-700 font-semibold">
            {brandedVenue ? 'Venue Admin' : 'Booking Portal'}
          </span>
        </div>

        <h1 className="text-2xl font-bold text-white mb-2">
          {brandedVenue
            ? `${brandedVenue.name} Admin Sign In`
            : mode === 'login'
              ? 'Venue Admin Sign In'
              : 'Create Booking Account'}
        </h1>
        <p className="text-xs text-slate-400 mb-6">
          {mode === 'login'
            ? 'Manage appointments, service menus, staff availability, and deposits.'
            : 'Launch your branded booking storefront with automated deposit protection.'}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Oliver Bennett"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Contact / WhatsApp Phone
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+44 7700 900123"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Work Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="oliver.bennett@example.co.uk"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-brand-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-white transition"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition"
          >
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Merchant Account'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {!brandedVenue && (
          <div className="mt-6 pt-6 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>
              {mode === 'login' ? 'New merchant?' : 'Already have an account?'}
            </span>
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
              }}
              className="v-accent-text hover:underline font-semibold"
            >
              {mode === 'login' ? 'Create Account' : 'Sign In'}
            </button>
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Isolated Venue Portal • Real-Time Bookings &amp; Deposit Protection</span>
        </div>
      </div>
    </div>
  );
};
