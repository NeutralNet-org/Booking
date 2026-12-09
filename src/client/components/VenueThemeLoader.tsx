import React from 'react';
import {
  getCachedVenueTheme,
  getVenueThemeDefinition,
  VenueThemeId,
} from '../../shared/venueThemes';

interface VenueThemeLoaderProps {
  venueSlug?: string;
  themeId?: VenueThemeId;
  message?: string;
}

/**
 * Venue-scoped loading spinner matching the venue's active theme palette
 * (e.g. rose-pink for Soft Pink Ivory / Rose Blush, 24K gold for Royal Gold, bronze for Champagne Ivory).
 * Used ONLY on Venue Storefronts & Venue Admin portals — never leaks into SuperAdmin.
 */
export const VenueThemeLoader: React.FC<VenueThemeLoaderProps> = ({
  venueSlug,
  themeId,
  message = 'Loading booking experience...',
}) => {
  const effectiveId = themeId || getCachedVenueTheme(venueSlug);
  const theme = getVenueThemeDefinition(effectiveId);
  const [bg, primary, accent] = theme.swatches;

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center space-y-4 px-4 transition-colors"
      style={{
        backgroundColor: bg,
        color: theme.isLight ? '#231a14' : '#f8fafc',
      }}
    >
      <div className="relative w-12 h-12 flex items-center justify-center">
        <div
          className="absolute inset-0 rounded-full border-4 opacity-25"
          style={{ borderColor: primary }}
        />
        <div
          className="w-12 h-12 rounded-full border-4 border-transparent animate-spin"
          style={{
            borderTopColor: primary,
            borderRightColor: accent,
          }}
        />
        <div
          className="absolute w-2.5 h-2.5 rounded-full animate-pulse"
          style={{ backgroundColor: primary }}
        />
      </div>

      <p
        className="text-xs font-mono tracking-wide opacity-80"
        style={{ color: theme.isLight ? '#6e5c4f' : '#94a3b8' }}
      >
        {message}
      </p>
    </div>
  );
};
