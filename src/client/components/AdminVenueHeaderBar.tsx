import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminVenue } from '../hooks/useAdminVenues';

interface AdminVenueHeaderBarProps {
  title: string;
  subtitle: string;
  badge?: string;
  venues: AdminVenue[];
  selectedVenue: AdminVenue | null;
  selectedVenueId: string;
  onSelectVenue: (id: string) => void;
  extraActions?: React.ReactNode;
}

export const AdminVenueHeaderBar: React.FC<AdminVenueHeaderBarProps> = ({
  title,
  subtitle,
  badge,
  venues,
  selectedVenue,
  selectedVenueId,
  onSelectVenue,
  extraActions,
}) => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{title}</h1>
          {badge && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {badge}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap">
        {isSuperAdmin && venues.length > 0 && (
          <select
            value={selectedVenueId}
            onChange={(e) => onSelectVenue(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
          >
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} (/v/{v.slug})
              </option>
            ))}
          </select>
        )}

        {extraActions}

        {selectedVenue && (
          <Link
            to={`/v/${selectedVenue.slug}`}
            target="_blank"
            className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold inline-flex items-center gap-1.5"
          >
            Live Storefront
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
};
