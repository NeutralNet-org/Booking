import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  Calendar,
  Users,
  CreditCard,
  Clock,
  ArrowUpRight,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useAdminVenues } from '../../hooks/useAdminVenues';
import { formatVenueCurrency, getEffectiveVenueCurrency } from '../../../shared/venueThemes';

interface VenueAnalytics {
  metrics: {
    totalBookingValue: number;
    depositsCollected: number;
    balanceDueOnArrival: number;
    totalBookings: number;
    uniqueCustomers: number;
    averageBookingValue: number;
  };
  velocity: {
    today: number;
    week: number;
    month: number;
  };
  statusDistribution: {
    CONFIRMED: number;
    PAYMENT_REVIEW: number;
    PENDING_PAYMENT: number;
    COMPLETED: number;
    CANCELLED: number;
    NO_SHOW: number;
  };
  dailyTrends: { date: string; bookingsCount: number; revenue: number }[];
  upcomingToday: {
    id: string;
    referenceCode: string;
    customerName: string;
    date: string;
    startTime: string;
    status: string;
    service?: { name: string };
    staff?: { name: string };
  }[];
}

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const { venues, selectedVenue, selectedVenueId, setSelectedVenueId, loading: venuesLoading } =
    useAdminVenues();

  const [analytics, setAnalytics] = useState<VenueAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [trendMode, setTrendMode] = useState<'chart' | 'table'>('chart');

  useEffect(() => {
    if (!selectedVenueId) return;
    setLoadingAnalytics(true);
    apiFetch<VenueAnalytics>(`/venues/${selectedVenueId}/analytics`)
      .then((res) => setAnalytics(res))
      .catch(() => setAnalytics(null))
      .finally(() => setLoadingAnalytics(false));
  }, [selectedVenueId]);

  const currency = getEffectiveVenueCurrency(selectedVenue);

  const handleExportCsv = () => {
    if (!analytics || !selectedVenue) return;
    const rows = [
      ['Date', 'Bookings Count', `Revenue (${currency})`],
      ...analytics.dailyTrends.map((d) => [d.date, String(d.bookingsCount), String(d.revenue)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `booking-analytics-${selectedVenue.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxRev = Math.max(1, ...(analytics?.dailyTrends.map((d) => d.revenue) || [1]));

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Venue Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Booking Command Center
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              Live Telemetry
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time deposit settlements, appointment velocity, and upcoming venue schedule.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {isSuperAdmin && venues.length > 0 && (
            <select
              value={selectedVenueId}
              onChange={(e) => setSelectedVenueId(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
            >
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} (/v/{v.slug})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!analytics}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          {selectedVenue && (
            <Link
              to={`/v/${selectedVenue.slug}`}
              target="_blank"
              className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold inline-flex items-center gap-1.5"
            >
              Live Storefront
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {venuesLoading || loadingAnalytics ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin v-accent-text" />
          <span className="text-xs font-mono">Loading booking analytics...</span>
        </div>
      ) : !selectedVenue || !analytics ? (
        <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-slate-500 mx-auto" />
          <p className="text-xs text-slate-400">No venue selected yet.</p>
          {isSuperAdmin && (
            <Link
              to="/admin/composer"
              className="inline-flex px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
            >
              Compose First Venue
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* 4 Primary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-slate-400 text-[11px] font-mono uppercase">
                <span>Deposits Collected</span>
                <CreditCard className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-black text-white">
                {formatVenueCurrency(analytics.metrics.depositsCollected, currency)}
              </div>
              <span className="text-[11px] text-emerald-400 block">
                Gross Value: {formatVenueCurrency(analytics.metrics.totalBookingValue, currency)}
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-slate-400 text-[11px] font-mono uppercase">
                <span>Balance Due at Venue</span>
                <TrendingUp className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-2xl font-black text-white">
                {formatVenueCurrency(analytics.metrics.balanceDueOnArrival, currency)}
              </div>
              <span className="text-[11px] text-slate-400 block">
                Avg Booking: {formatVenueCurrency(analytics.metrics.averageBookingValue, currency)}
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-slate-400 text-[11px] font-mono uppercase">
                <span>Total Bookings</span>
                <Calendar className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-black text-white">{analytics.metrics.totalBookings}</div>
              <span className="text-[11px] text-amber-400 block">
                {analytics.statusDistribution.PAYMENT_REVIEW} awaiting proof review
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-slate-400 text-[11px] font-mono uppercase">
                <span>Unique Clients</span>
                <Users className="w-4 h-4 text-purple-400" />
              </div>
              <div className="text-2xl font-black text-white">{analytics.metrics.uniqueCustomers}</div>
              <span className="text-[11px] text-emerald-400 block">
                {analytics.statusDistribution.CONFIRMED} confirmed upcoming
              </span>
            </div>
          </div>

          {/* Velocity Banner */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
            <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4 v-accent-text" />
              Booking Settlement Velocity
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="border-b sm:border-b-0 sm:border-r border-slate-800 pb-3 sm:pb-0 sm:pr-4">
                <span className="text-[11px] font-mono uppercase text-slate-400">Today</span>
                <p className="text-xl font-extrabold text-emerald-400 font-mono mt-1">
                  {formatVenueCurrency(analytics.velocity.today, currency)}
                </p>
              </div>
              <div className="border-b sm:border-b-0 sm:border-r border-slate-800 pb-3 sm:pb-0 sm:pr-4">
                <span className="text-[11px] font-mono uppercase text-slate-400">Last 7 Days</span>
                <p className="text-xl font-extrabold text-cyan-400 font-mono mt-1">
                  {formatVenueCurrency(analytics.velocity.week, currency)}
                </p>
              </div>
              <div>
                <span className="text-[11px] font-mono uppercase text-slate-400">Last 30 Days</span>
                <p className="text-xl font-extrabold text-white font-mono mt-1">
                  {formatVenueCurrency(analytics.velocity.month, currency)}
                </p>
              </div>
            </div>
          </div>

          {/* 7-Day Trend + Upcoming Appointments */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">7-Day Booking Trajectory</h3>
                  <p className="text-[11px] text-slate-400">Daily booking revenue &amp; volume</p>
                </div>
                <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setTrendMode('chart')}
                    className={`px-2.5 py-1 rounded-md ${
                      trendMode === 'chart' ? 'bg-brand-600' : 'text-slate-400'
                    }`}
                  >
                    Chart
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrendMode('table')}
                    className={`px-2.5 py-1 rounded-md ${
                      trendMode === 'table' ? 'bg-brand-600' : 'text-slate-400'
                    }`}
                  >
                    Table
                  </button>
                </div>
              </div>

              {trendMode === 'chart' ? (
                <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
                  {analytics.dailyTrends.map((d) => {
                    const pct = Math.max(8, Math.round((d.revenue / maxRev) * 100));
                    return (
                      <div key={d.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[10px] font-mono text-slate-400">{d.bookingsCount}</span>
                        <div className="w-full bg-slate-950 rounded-t-lg overflow-hidden h-28 flex items-end">
                          <div
                            className="w-full v-accent-bg rounded-t-lg transition-all"
                            style={{ height: `${pct}%` }}
                            title={`${d.date}: ${d.bookingsCount} bookings — ${formatVenueCurrency(d.revenue, currency)}`}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">{d.date.slice(5)}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2">Date</th>
                        <th className="py-2">Bookings</th>
                        <th className="py-2 text-right">Volume</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {analytics.dailyTrends.map((d) => (
                        <tr key={d.date}>
                          <td className="py-2 font-mono text-slate-300">{d.date}</td>
                          <td className="py-2 text-white">{d.bookingsCount}</td>
                          <td className="py-2 text-right font-mono text-emerald-400">
                            {formatVenueCurrency(d.revenue, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Upcoming Appointments</h3>
                <Link to="/admin/bookings" className="text-xs v-accent-text hover:underline font-semibold">
                  Open Calendar →
                </Link>
              </div>
              {analytics.upcomingToday.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No upcoming appointments scheduled yet.</p>
              ) : (
                <div className="space-y-2">
                  {analytics.upcomingToday.map((b) => (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{b.customerName}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {b.service?.name} • {b.date} at {b.startTime}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
