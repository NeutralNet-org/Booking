import React, { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { AdminNavbar } from './AdminNavbar';
import {
  applyVenueTheme,
  cacheVenueTheme,
  getVenueThemeDefinition,
  resolveVenueThemeId,
} from '../../shared/venueThemes';

interface AdminShellProps {
  children: React.ReactNode;
}

/**
 * Isolated Administration Layout Shell:
 * - SUPER_ADMIN ALWAYS stays locked to clean Luxe Obsidian ('luxe-dark') — never mutates when browsing/configuring venues.
 * - Venue Admins (MERCHANT) & Staff automatically adopt ONLY their own venue's theme palette.
 */
export const AdminShell: React.FC<AdminShellProps> = ({ children }) => {
  const { user, primaryVenue } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const activeThemeId = !isSuperAdmin && primaryVenue ? resolveVenueThemeId(primaryVenue) : 'luxe-dark';
  const themeDef = getVenueThemeDefinition(activeThemeId);

  useEffect(() => {
    if (isSuperAdmin) {
      applyVenueTheme('luxe-dark');
    } else if (primaryVenue) {
      applyVenueTheme(activeThemeId);
      cacheVenueTheme(primaryVenue.slug, activeThemeId);
    } else {
      applyVenueTheme('luxe-dark');
    }
  }, [isSuperAdmin, primaryVenue?.id, primaryVenue?.slug, activeThemeId]);

  return (
    <div
      data-venue-theme={activeThemeId}
      data-theme-mode={themeDef.isLight ? 'light' : 'dark'}
      className="min-h-screen flex flex-col bg-slate-950 text-slate-100"
    >
      <AdminNavbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
};
