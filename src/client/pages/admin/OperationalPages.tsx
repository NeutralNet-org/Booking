import React, { useState } from 'react';
import { Loader2, Calendar, ShieldAlert } from 'lucide-react';
import { useAdminVenues } from '../../hooks/useAdminVenues';
import { AdminVenueHeaderBar } from '../../components/AdminVenueHeaderBar';
import { ServiceCatalogManager } from '../../components/ServiceCatalogManager';
import { MerchantCalendarManager } from '../../components/MerchantCalendarManager';
import { PaymentReviewQueue } from '../../components/PaymentReviewQueue';
import { StaffRosterManager } from '../../components/StaffRosterManager';
import { ExportAndSecurityPanel } from '../../components/ExportAndSecurityPanel';
import { getEffectiveVenueCurrency } from '../../../shared/venueThemes';

export const AdminServicesPage: React.FC = () => {
  const { venues, selectedVenue, selectedVenueId, setSelectedVenueId, loading, reloadVenues } =
    useAdminVenues();

  return (
    <div className="pb-12">
      <AdminVenueHeaderBar
        title="Services & Menu Tiers"
        subtitle="Manage service categories, Cloudinary service photography, pricing, durations, and drag-to-reorder display priority."
        badge={`${selectedVenue?.services?.length || 0} Services`}
        venues={venues}
        selectedVenue={selectedVenue}
        selectedVenueId={selectedVenueId}
        onSelectVenue={setSelectedVenueId}
      />

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin v-accent-text" />
        </div>
      ) : !selectedVenue ? (
        <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No venue available.
        </div>
      ) : (
        <ServiceCatalogManager
          key={selectedVenue.id}
          venueId={selectedVenue.id}
          currency={getEffectiveVenueCurrency(selectedVenue)}
          depositType={selectedVenue.depositType}
          depositValue={selectedVenue.depositValue}
          serviceOrder={selectedVenue.themeConfig?.serviceOrder}
          staffMembers={selectedVenue.staffMembers || []}
          availableVenues={venues}
          onCatalogUpdated={reloadVenues}
        />
      )}
    </div>
  );
};

export const AdminBookingsPage: React.FC = () => {
  const { venues, selectedVenue, selectedVenueId, setSelectedVenueId, loading, reloadVenues } =
    useAdminVenues();
  const [view, setView] = useState<'calendar' | 'queue'>('calendar');

  return (
    <div className="pb-12">
      <AdminVenueHeaderBar
        title="Bookings & Schedule"
        subtitle="Track appointments, log walk-ins, update booking statuses, and approve manual deposit receipts."
        venues={venues}
        selectedVenue={selectedVenue}
        selectedVenueId={selectedVenueId}
        onSelectVenue={setSelectedVenueId}
      />

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin v-accent-text" />
        </div>
      ) : !selectedVenue ? (
        <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No venue available.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                view === 'calendar' ? 'bg-brand-600' : 'bg-slate-900 text-slate-300 border border-slate-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Appointments Calendar
            </button>
            <button
              type="button"
              onClick={() => setView('queue')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                view === 'queue'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-900 text-amber-300 border border-amber-500/25'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Payment Proof Queue
            </button>
          </div>

          {view === 'calendar' ? (
            <MerchantCalendarManager
              key={selectedVenue.id}
              venueId={selectedVenue.id}
              currency={getEffectiveVenueCurrency(selectedVenue)}
              services={selectedVenue.services || []}
              staffMembers={selectedVenue.staffMembers || []}
            />
          ) : (
            <PaymentReviewQueue
              key={selectedVenue.id}
              venueId={selectedVenue.id}
              currency={getEffectiveVenueCurrency(selectedVenue)}
              onReviewCompleted={reloadVenues}
            />
          )}
        </div>
      )}
    </div>
  );
};

export const AdminTeamPage: React.FC = () => {
  const { venues, selectedVenue, selectedVenueId, setSelectedVenueId, loading, reloadVenues } =
    useAdminVenues();

  return (
    <div className="pb-12">
      <AdminVenueHeaderBar
        title="Team & Specialists"
        subtitle="Manage specialist profiles, working hours, break windows, and assigned bookable services."
        badge={`${selectedVenue?.staffMembers?.length || 0} Specialists`}
        venues={venues}
        selectedVenue={selectedVenue}
        selectedVenueId={selectedVenueId}
        onSelectVenue={setSelectedVenueId}
      />

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin v-accent-text" />
        </div>
      ) : !selectedVenue ? (
        <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No venue available.
        </div>
      ) : (
        <StaffRosterManager
          key={selectedVenue.id}
          venueId={selectedVenue.id}
          services={selectedVenue.services || []}
          onRosterUpdated={reloadVenues}
        />
      )}
    </div>
  );
};

export const AdminDeployPage: React.FC = () => {
  const { venues, selectedVenue, selectedVenueId, setSelectedVenueId, loading } = useAdminVenues();

  return (
    <div className="pb-12">
      <AdminVenueHeaderBar
        title="Deploy, Export & Security"
        subtitle="Download standalone venue bundles and inspect immutable audit logs."
        venues={venues}
        selectedVenue={selectedVenue}
        selectedVenueId={selectedVenueId}
        onSelectVenue={setSelectedVenueId}
      />

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin v-accent-text" />
        </div>
      ) : !selectedVenue ? (
        <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No venue available.
        </div>
      ) : (
        <ExportAndSecurityPanel
          key={selectedVenue.id}
          venueId={selectedVenue.id}
          venueSlug={selectedVenue.slug}
        />
      )}
    </div>
  );
};
