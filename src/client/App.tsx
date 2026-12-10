import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StorefrontErrorBoundary } from './components/StorefrontErrorBoundary';
import { AdminShell } from './components/AdminShell';
import { VenueThemeLoader } from './components/VenueThemeLoader';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { StorefrontPage } from './pages/StorefrontPage';
import { CustomerPortalPage } from './pages/CustomerPortalPage';
import { VenueRegistryPage } from './pages/admin/VenueRegistryPage';
import { VenueComposerPage } from './pages/admin/VenueComposerPage';
import { VenuePreviewPage } from './pages/admin/VenuePreviewPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { CmsStudioPage } from './pages/admin/CmsStudioPage';
import { PaymentsPage } from './pages/admin/PaymentsPage';
import { SystemStatusPage } from './pages/admin/SystemStatusPage';
import {
  AdminServicesPage,
  AdminBookingsPage,
  AdminTeamPage,
  AdminDeployPage,
} from './pages/admin/OperationalPages';

const ProtectedAdminRoute: React.FC<{
  allowedRoles?: ('SUPER_ADMIN' | 'MERCHANT' | 'STAFF')[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { user, loading, primaryVenue } = useAuth();

  if (loading) {
    if (primaryVenue?.slug) {
      return <VenueThemeLoader venueSlug={primaryVenue.slug} message="Verifying portal session..." />;
    }
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-xs font-mono">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role as any)) {
    const fallback =
      user.role === 'SUPER_ADMIN'
        ? '/admin/venues'
        : user.role === 'STAFF'
          ? '/admin/bookings'
          : '/admin/dashboard';
    return <Navigate to={fallback} replace />;
  }

  return <AdminShell>{children}</AdminShell>;
};

const RoleHomeRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (user.role === 'SUPER_ADMIN') return <Navigate to="/admin/venues" replace />;
  if (user.role === 'STAFF') return <Navigate to="/admin/bookings" replace />;
  return <Navigate to="/admin/dashboard" replace />;
};

const VenueAdminRedirect: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  return <Navigate to={slug ? `/auth?venue=${slug}` : '/auth'} replace />;
};

export const App: React.FC = () => {
  const standaloneVenueSlug: string | null =
    typeof window !== 'undefined' && (window as any).__HYBO_STANDALONE__?.venueSlug
      ? String((window as any).__HYBO_STANDALONE__.venueSlug).trim()
      : null;

  return (
    <StorefrontErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public / Auth / Storefront Routes */}
            <Route
              path="/"
              element={
                standaloneVenueSlug ? (
                  <Navigate to={`/v/${standaloneVenueSlug}`} replace />
                ) : (
                  <LandingPage />
                )
              }
            />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/v/:slug" element={<StorefrontPage />} />
            <Route path="/v/:slug/admin" element={<VenueAdminRedirect />} />
            <Route path="/lookup" element={<CustomerPortalPage />} />

            {/* Legacy /composer route cleanly redirects by role */}
            <Route path="/composer" element={<RoleHomeRedirect />} />

            {/* SuperAdmin-Only Routes */}
            <Route
              path="/admin/venues"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN']}>
                  <VenueRegistryPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/composer"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN']}>
                  <VenueComposerPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/preview/:slug"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN']}>
                  <VenuePreviewPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/deploy"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN']}>
                  <AdminDeployPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/status"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN']}>
                  <SystemStatusPage />
                </ProtectedAdminRoute>
              }
            />

            {/* SuperAdmin + Venue Admin (MERCHANT) Routes */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN', 'MERCHANT']}>
                  <AdminDashboardPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/cms"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN', 'MERCHANT']}>
                  <CmsStudioPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/services"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN', 'MERCHANT']}>
                  <AdminServicesPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/team"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN', 'MERCHANT']}>
                  <AdminTeamPage />
                </ProtectedAdminRoute>
              }
            />
            <Route
              path="/admin/payments"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN', 'MERCHANT']}>
                  <PaymentsPage />
                </ProtectedAdminRoute>
              }
            />

            {/* SuperAdmin + Venue Admin + Staff Route */}
            <Route
              path="/admin/bookings"
              element={
                <ProtectedAdminRoute allowedRoles={['SUPER_ADMIN', 'MERCHANT', 'STAFF']}>
                  <AdminBookingsPage />
                </ProtectedAdminRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </StorefrontErrorBoundary>
  );
};

export default App;
