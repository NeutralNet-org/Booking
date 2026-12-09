import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { IndustryPackKey } from '../../shared/industryPacks';

export interface AdminVenue {
  id: string;
  name: string;
  slug: string;
  tagline?: string;
  description?: string;
  industryPack: IndustryPackKey;
  currency: 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD';
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
  cancellationWindowHrs: number;
  cancellationPolicy?: string;
  whatsappPhone: string;
  contactEmail?: string;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  address?: string | null;
  city?: string | null;
  country: string;
  timezone?: string;
  themeConfig?: Record<string, any>;
  paymentInstructions?: Record<string, any>;
  isPublished?: boolean;
  categories?: { id: string; name: string; description?: string; sortOrder: number }[];
  services: {
    id: string;
    name: string;
    description?: string;
    price: number;
    durationMin: number;
    imageUrl?: string | null;
    categoryId?: string | null;
  }[];
  staffMembers: { id: string; name: string; roleTitle: string; avatarUrl?: string | null }[];
  _count?: {
    bookings?: number;
    services?: number;
    categories?: number;
    staffMembers?: number;
  };
}

export function useAdminVenues() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlVenueId = searchParams.get('venueId');

  const [venues, setVenues] = useState<AdminVenue[]>([]);
  const [selectedVenueId, setSelectedVenueIdState] = useState<string>(
    () => urlVenueId || localStorage.getItem('bwc_selected_venue_id') || ''
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadVenues = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ venues: AdminVenue[] }>('/venues/my-venues');
      setVenues(res.venues);
      if (res.venues.length > 0) {
        setSelectedVenueIdState((prev) => {
          if (urlVenueId && res.venues.some((v) => v.id === urlVenueId)) {
            localStorage.setItem('bwc_selected_venue_id', urlVenueId);
            return urlVenueId;
          }
          if (prev && res.venues.some((v) => v.id === prev)) {
            return prev;
          }
          const firstId = res.venues[0].id;
          localStorage.setItem('bwc_selected_venue_id', firstId);
          return firstId;
        });
      } else {
        setSelectedVenueIdState('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load venues');
    } finally {
      setLoading(false);
    }
  }, [urlVenueId]);

  useEffect(() => {
    void loadVenues();
  }, [loadVenues]);

  const setSelectedVenueId = (id: string) => {
    setSelectedVenueIdState(id);
    localStorage.setItem('bwc_selected_venue_id', id);
    if (searchParams.has('venueId')) {
      const next = new URLSearchParams(searchParams);
      next.set('venueId', id);
      setSearchParams(next, { replace: true });
    }
  };

  const selectedVenue = venues.find((v) => v.id === selectedVenueId) || venues[0] || null;

  const updateVenueInList = (updated: AdminVenue) => {
    setVenues((prev) => prev.map((v) => (v.id === updated.id ? { ...v, ...updated } : v)));
  };

  return {
    venues,
    selectedVenue,
    selectedVenueId: selectedVenue?.id || '',
    setSelectedVenueId,
    loading,
    error,
    reloadVenues: loadVenues,
    updateVenueInList,
  };
}
