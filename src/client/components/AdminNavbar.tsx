import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Layers,
  Building2,
  Layout,
  Briefcase,
  Calendar,
  Users,
  CreditCard,
  Server,
  ShieldCheck,
  UserCheck,
  KeyRound,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ChangePasswordModal } from './ChangePasswordModal';

export const AdminNavbar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, primaryVenue, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isStaff = user?.role === 'STAFF';

  const allNavLinks = [
    { label: 'Compose Venue', path: '/admin/composer', icon: Sparkles, roles: ['SUPER_ADMIN'] },
    { label: 'Dashboard', path: '/admin/dashboard', icon: Layers, roles: ['SUPER_ADMIN', 'MERCHANT'] },
    { label: 'Venue Registry', path: '/admin/venues', icon: Building2, roles: ['SUPER_ADMIN'] },
    { label: 'CMS Studio', path: '/admin/cms', icon: Layout, roles: ['SUPER_ADMIN', 'MERCHANT'] },
    { label: 'Services', path: '/admin/services', icon: Briefcase, roles: ['SUPER_ADMIN', 'MERCHANT'] },
    { label: 'Bookings', path: '/admin/bookings', icon: Calendar, roles: ['SUPER_ADMIN', 'MERCHANT', 'STAFF'] },
    { label: 'Team', path: '/admin/team', icon: Users, roles: ['SUPER_ADMIN', 'MERCHANT'] },
    { label: 'Payments', path: '/admin/payments', icon: CreditCard, roles: ['SUPER_ADMIN', 'MERCHANT'] },
    { label: 'Deploy', path: '/admin/deploy', icon: Server, roles: ['SUPER_ADMIN'] },
    { label: 'Status', path: '/admin/status', icon: ShieldCheck, roles: ['SUPER_ADMIN'] },
  ];

  const visibleLinks = allNavLinks.filter((l) => user && l.roles.includes(user.role));

  const handleLogout = () => {
    const venueSlug = !isSuperAdmin && primaryVenue?.slug ? primaryVenue.slug : null;
    logout();
    if (venueSlug) {
      navigate(`/auth?venue=${venueSlug}`);
    } else {
      navigate('/');
    }
  };

  // SuperAdmin ALWAYS displays Platform Identity (NEVER a venue name or logo!).
  // Venue Admin / Staff ALWAYS displays THEIR venue's logo and name!
  const brandName = !isSuperAdmin && primaryVenue?.name ? primaryVenue.name : 'Have Your Business';
  const brandSubtitle = isSuperAdmin
    ? 'Booking Administration Console'
    : isStaff
      ? 'Specialist Schedule Portal'
      : 'Venue Administration Portal';
  const brandBadge = isSuperAdmin ? 'ADMIN' : isStaff ? 'STAFF' : 'Venue Admin';
  const brandLink = isSuperAdmin ? '/admin/venues' : isStaff ? '/admin/bookings' : '/admin/dashboard';
  const venueLogo = !isSuperAdmin ? primaryVenue?.logoUrl : null;

  const mobileQuickBarLinks = visibleLinks.filter((l) =>
    isSuperAdmin
      ? ['/admin/venues', '/admin/composer', '/admin/bookings', '/admin/payments'].includes(l.path)
      : ['/admin/dashboard', '/admin/bookings', '/admin/services', '/admin/payments'].includes(l.path)
  );

  return (
    <>
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand Identity */}
          <Link to={brandLink} className="flex items-center gap-3 group min-w-0">
            {venueLogo ? (
              <img
                src={venueLogo}
                alt={brandName}
                className="h-10 max-w-[120px] object-contain rounded-lg border border-slate-800 shrink-0"
              />
            ) : (
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-lg shrink-0 ${
                  isSuperAdmin
                    ? 'bg-gradient-to-tr from-emerald-600 to-cyan-500 text-slate-950'
                    : 'v-accent-bg'
                }`}
              >
                <Sparkles className="w-4 h-4 stroke-[2.5]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm sm:text-base tracking-tight text-white truncate">
                  {brandName}
                </span>
                <span className="bg-emerald-500/15 text-emerald-400 text-[10px] font-bold px-1.5 py-0.5 rounded border border-emerald-500/30 shrink-0">
                  {brandBadge}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium truncate">{brandSubtitle}</p>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1 overflow-x-auto">
            {visibleLinks.map((link) => {
              const Icon = link.icon;
              const isActive = location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-slate-800 v-accent-text font-semibold border border-slate-700/70'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right User Actions + Mobile Hamburger */}
          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <>
                <div className="hidden xl:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-200 max-w-[120px] truncate">
                    {user.fullName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(true)}
                  title="Change Account Password"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign Out"
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/15 border border-slate-800 hover:border-rose-500/30 text-xs text-slate-300 hover:text-rose-300 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {/* Mobile / Tablet Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Essential 4-Tab Quick Access Bar */}
        {user && mobileQuickBarLinks.length > 0 && (
          <div className="lg:hidden border-t border-slate-800/70 bg-slate-950/95 px-2 py-1.5">
            <div className="grid grid-cols-4 gap-1">
              {mobileQuickBarLinks.map((link) => {
                const Icon = link.icon;
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[10px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="truncate max-w-full">{link.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Mobile Hamburger Full Drawer */}
        {mobileMenuOpen && user && (
          <div className="lg:hidden border-t border-slate-800 bg-slate-950/98 px-4 py-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-white block truncate">{user.fullName}</span>
                  <span className="text-[10px] text-slate-400 block truncate">{user.email}</span>
                </div>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                {user.role}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {visibleLinks.map((link) => {
                const Icon = link.icon;
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border transition ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                        : 'bg-slate-900/70 text-slate-300 border-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{link.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowPasswordModal(true);
                }}
                className="py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                Change Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
                className="py-2 px-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </div>
        )}
      </header>

      <ChangePasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </>
  );
};
