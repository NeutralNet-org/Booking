import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  UserPlus,
  Columns,
  List,
  Grid,
  DollarSign,
  Image as ImageIcon,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export interface CalendarBooking {
  id: string;
  referenceCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  intakeNotes?: string | null;
  referenceImageUrl?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  status:
    | 'PENDING_PAYMENT'
    | 'PAYMENT_REVIEW'
    | 'CONFIRMED'
    | 'COMPLETED'
    | 'CANCELLED'
    | 'RESCHEDULED'
    | 'NO_SHOW';
  totalAmount: number;
  depositAmount: number;
  depositPaid: number;
  remainingBalance: number;
  service: { id: string; name: string; durationMin: number; price: number };
  staff: { id: string; name: string; roleTitle: string; avatarUrl?: string | null };
}

interface CalendarMetrics {
  totalBookings: number;
  confirmedCount: number;
  paymentReviewCount: number;
  completedCount: number;
  noShowCount: number;
  totalDepositsCollected: number;
  totalBalanceDueOnArrival: number;
}

interface Props {
  venueId: string;
  currency: string;
  services: { id: string; name: string; price: number; durationMin: number }[];
  staffMembers: { id: string; name: string; roleTitle: string }[];
}

export const MerchantCalendarManager: React.FC<Props> = ({
  venueId,
  currency,
  services,
  staffMembers,
}) => {
  const [viewMode, setViewMode] = useState<'DAY' | 'WEEK' | 'MONTH' | 'STAFF_COLUMNS'>('WEEK');
  const [focusDate, setFocusDate] = useState<string>(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [bookings, setBookings] = useState<CalendarBooking[]>([]);
  const [metrics, setMetrics] = useState<CalendarMetrics>({
    totalBookings: 0,
    confirmedCount: 0,
    paymentReviewCount: 0,
    completedCount: 0,
    noShowCount: 0,
    totalDepositsCollected: 0,
    totalBalanceDueOnArrival: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspoPreview, setInspoPreview] = useState<{ url: string; title: string } | null>(null);

  // Reschedule Modal State
  const [reschedulingBooking, setReschedulingBooking] = useState<CalendarBooking | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('10:00');
  const [newStaffId, setNewStaffId] = useState('');

  // Walk-In Modal State
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInServiceId, setWalkInServiceId] = useState(services[0]?.id || '');
  const [walkInStaffId, setWalkInStaffId] = useState(staffMembers[0]?.id || '');
  const [walkInDate, setWalkInDate] = useState(focusDate);
  const [walkInStartTime, setWalkInStartTime] = useState('11:00');
  const [walkInCustomerName, setWalkInCustomerName] = useState('');
  const [walkInCustomerPhone, setWalkInCustomerPhone] = useState('+12125550199');
  const [walkInDepositCollected, setWalkInDepositCollected] = useState(true);

  const loadBookings = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ bookings: CalendarBooking[]; metrics: CalendarMetrics }>(
        `/venues/${venueId}/bookings`
      );
      setBookings(res.bookings);
      setMetrics(res.metrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar bookings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBookings();
  }, [venueId]);

  const handleStatusChange = async (
    bookingId: string,
    status: CalendarBooking['status'],
    label: string
  ) => {
    try {
      await apiFetch(`/venues/${venueId}/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(`Booking updated to ${label}.`);
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingBooking) return;
    setError(null);
    try {
      await apiFetch(`/venues/${venueId}/bookings/${reschedulingBooking.id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          date: newDate,
          startTime: newStartTime,
          staffId: newStaffId || reschedulingBooking.staff.id,
        }),
      });
      setFeedback(
        `Rescheduled ${reschedulingBooking.referenceCode} to ${newDate} at ${newStartTime}.`
      );
      setReschedulingBooking(null);
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule appointment');
    }
  };

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch(`/venues/${venueId}/bookings/walk-in`, {
        method: 'POST',
        body: JSON.stringify({
          serviceId: walkInServiceId || services[0]?.id,
          staffId: walkInStaffId || staffMembers[0]?.id,
          date: walkInDate,
          startTime: walkInStartTime,
          customerName: walkInCustomerName,
          customerPhone: walkInCustomerPhone,
          depositCollectedInPerson: walkInDepositCollected,
        }),
      });
      setShowWalkInModal(false);
      setWalkInCustomerName('');
      setFeedback('Manual walk-in appointment added to schedule.');
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create walk-in booking');
    }
  };

  // Filter bookings based on active viewMode
  const visibleBookings = bookings.filter((b) => {
    if (viewMode === 'DAY') {
      return b.date === focusDate;
    }
    if (viewMode === 'MONTH') {
      return b.date.slice(0, 7) === focusDate.slice(0, 7);
    }
    return true;
  });

  const statusBadgeColor = (status: CalendarBooking['status']) => {
    switch (status) {
      case 'CONFIRMED':
      case 'RESCHEDULED':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      case 'PAYMENT_REVIEW':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'COMPLETED':
        return 'bg-brand-500/15 text-brand-300 border-brand-500/30';
      case 'NO_SHOW':
      case 'CANCELLED':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </span>
          <button onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-xs text-slate-400">Confirmed / Active</div>
          <div className="text-2xl font-bold text-white mt-1">{metrics.confirmedCount}</div>
        </div>
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-xs text-slate-400">Awaiting Proof Review</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">
            {metrics.paymentReviewCount}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-xs text-slate-400">Deposits Collected</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {currency} {metrics.totalDepositsCollected.toFixed(2)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-xs text-slate-400">Balance Due on Arrival</div>
          <div className="text-2xl font-bold text-brand-300 mt-1">
            {currency} {metrics.totalBalanceDueOnArrival.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Calendar Controls Bar */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setViewMode('DAY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              viewMode === 'DAY' ? 'bg-brand-600 text-white' : 'bg-slate-950 text-slate-400'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" /> Day View
          </button>
          <button
            onClick={() => setViewMode('WEEK')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              viewMode === 'WEEK' ? 'bg-brand-600 text-white' : 'bg-slate-950 text-slate-400'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Week / All Agenda
          </button>
          <button
            onClick={() => setViewMode('MONTH')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              viewMode === 'MONTH' ? 'bg-brand-600 text-white' : 'bg-slate-950 text-slate-400'
            }`}
          >
            <Grid className="w-3.5 h-3.5" /> Month View
          </button>
          <button
            onClick={() => setViewMode('STAFF_COLUMNS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              viewMode === 'STAFF_COLUMNS'
                ? 'bg-brand-600 text-white'
                : 'bg-slate-950 text-slate-400'
            }`}
          >
            <Columns className="w-3.5 h-3.5" /> Staff Column View
          </button>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="date"
            value={focusDate}
            onChange={(e) => setFocusDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <button
            onClick={() => setShowWalkInModal(true)}
            className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add Walk-In
          </button>
        </div>
      </div>

      {/* Calendar Body */}
      {loading ? (
        <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          Loading schedule...
        </div>
      ) : viewMode === 'STAFF_COLUMNS' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {staffMembers.map((st) => {
            const staffBookings = bookings.filter((b) => b.staff?.id === st.id);
            return (
              <div
                key={st.id}
                className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
              >
                <div className="pb-3 border-b border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-white">{st.name}</div>
                    <div className="text-xs text-brand-400">{st.roleTitle}</div>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
                    {staffBookings.length} appts
                  </span>
                </div>

                {staffBookings.length === 0 ? (
                  <div className="text-xs text-slate-500 py-4 text-center">
                    No appointments assigned
                  </div>
                ) : (
                  <div className="space-y-3">
                    {staffBookings.map((bk) => (
                      <div
                        key={bk.id}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white">
                            {bk.date} • {bk.startTime}–{bk.endTime}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${statusBadgeColor(
                              bk.status
                            )}`}
                          >
                            {bk.status}
                          </span>
                        </div>
                        <div className="text-slate-300 font-medium">
                          {bk.customerName} ({bk.referenceCode})
                        </div>
                        <div className="text-slate-400">{bk.service?.name}</div>
                        {bk.referenceImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setInspoPreview({
                                url: bk.referenceImageUrl!,
                                title: `${bk.customerName} (${bk.referenceCode})`,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-brand-300 hover:text-brand-200 underline"
                          >
                            <ImageIcon className="w-3 h-3" /> View Client Inspo
                          </button>
                        )}
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-900">
                          <span className="text-emerald-400">
                            Deposit Paid: {currency} {bk.depositPaid.toFixed(2)}
                          </span>
                          <span className="text-amber-300">
                            Balance: {currency} {bk.remainingBalance.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          {visibleBookings.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No appointments found for the selected filter.
            </div>
          ) : (
            visibleBookings.map((bk) => (
              <div
                key={bk.id}
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-brand-400">{bk.referenceCode}</span>
                    <span className="text-sm font-bold text-white">{bk.customerName}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${statusBadgeColor(
                        bk.status
                      )}`}
                    >
                      {bk.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 flex flex-wrap items-center gap-4">
                    <span className="flex items-center gap-1">
                      <CalendarIcon className="w-3.5 h-3.5 text-brand-400" />
                      {bk.date} ({bk.startTime} – {bk.endTime})
                    </span>
                    <span>
                      Service: <strong>{bk.service?.name}</strong> with{' '}
                      <strong>{bk.staff?.name}</strong>
                    </span>
                  </div>
                  <div className="text-xs flex flex-wrap items-center gap-4 text-slate-400">
                    <span className="text-emerald-400 font-medium flex items-center gap-1">
                      <DollarSign className="w-3.5 h-3.5" />
                      Deposit Paid: {currency} {bk.depositPaid.toFixed(2)} /{' '}
                      {bk.depositAmount.toFixed(2)}
                    </span>
                    <span className="text-amber-300 font-medium">
                      Remaining Balance Due: {currency} {bk.remainingBalance.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {bk.referenceImageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setInspoPreview({
                          url: bk.referenceImageUrl!,
                          title: `${bk.customerName} (${bk.referenceCode})`,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-brand-600/20 hover:bg-brand-600/30 text-brand-300 border border-brand-500/30 text-xs flex items-center gap-1"
                    >
                      <ImageIcon className="w-3 h-3" /> View Inspo
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setReschedulingBooking(bk);
                      setNewDate(bk.date);
                      setNewStartTime(bk.startTime);
                      setNewStaffId(bk.staff?.id || '');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 text-xs flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> Reschedule
                  </button>
                  <button
                    onClick={() => handleStatusChange(bk.id, 'COMPLETED', 'COMPLETED')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3 h-3" /> Complete
                  </button>
                  <button
                    onClick={() => handleStatusChange(bk.id, 'NO_SHOW', 'NO_SHOW')}
                    className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs flex items-center gap-1"
                  >
                    <XCircle className="w-3 h-3" /> No-Show
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Reschedule Modal */}
      {reschedulingBooking && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-white mb-4">
              Reschedule {reschedulingBooking.referenceCode} ({reschedulingBooking.customerName})
            </h3>
            <form onSubmit={handleRescheduleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">New Date</label>
                <input
                  type="date"
                  required
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">New Start Time (HH:mm)</label>
                <input
                  type="time"
                  required
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Specialist</label>
                <select
                  value={newStaffId}
                  onChange={(e) => setNewStaffId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                >
                  {staffMembers.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.roleTitle})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReschedulingBooking(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-brand-600 text-white font-semibold"
                >
                  Confirm Reschedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Walk-In Modal */}
      {showWalkInModal && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-400" />
              Add Manual Walk-In Appointment
            </h3>
            <form onSubmit={handleCreateWalkIn} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Client Full Name *</label>
                <input
                  type="text"
                  required
                  value={walkInCustomerName}
                  onChange={(e) => setWalkInCustomerName(e.target.value)}
                  placeholder="Walk-in Client"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Client Phone</label>
                <input
                  type="text"
                  value={walkInCustomerPhone}
                  onChange={(e) => setWalkInCustomerPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Service</label>
                <select
                  value={walkInServiceId}
                  onChange={(e) => setWalkInServiceId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({currency} {s.price})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Specialist</label>
                <select
                  value={walkInStaffId}
                  onChange={(e) => setWalkInStaffId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                >
                  {staffMembers.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Date</label>
                  <input
                    type="date"
                    value={walkInDate}
                    onChange={(e) => setWalkInDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={walkInStartTime}
                    onChange={(e) => setWalkInStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={walkInDepositCollected}
                  onChange={(e) => setWalkInDepositCollected(e.target.checked)}
                />
                <span>Deposit collected at front desk</span>
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowWalkInModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-brand-600 text-white font-semibold"
                >
                  Add to Calendar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {inspoPreview && (
        <div
          className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setInspoPreview(null)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-brand-400" />
                Client Inspo — {inspoPreview.title}
              </div>
              <button
                type="button"
                onClick={() => setInspoPreview(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-2 flex items-center justify-center max-h-[70vh] overflow-auto">
              <img
                src={inspoPreview.url}
                alt={inspoPreview.title}
                className="max-h-[64vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
