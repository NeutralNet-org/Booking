import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Calendar,
  MapPin,
  Printer,
  Download,
  RefreshCw,
  XCircle,
  CheckCircle2,
  MessageCircle,
  ShieldAlert,
  Sparkles,
  Mail,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface PortalBooking {
  id: string;
  referenceCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  totalAmount: number;
  depositAmount: number;
  depositPaid: number;
  remainingBalance: number;
  venue: {
    id: string;
    name: string;
    slug: string;
    currency: string;
    address?: string | null;
    city?: string | null;
    country: string;
    whatsappPhone: string;
  };
  service: {
    id: string;
    name: string;
    durationMin: number;
    price: number;
  };
  staff: {
    id: string;
    name: string;
    roleTitle: string;
  };
}

interface LookupResponse {
  booking: PortalBooking;
  policy: {
    hoursUntilAppointment: number;
    cancellationWindowHrs: number;
    canModifyOrCancel: boolean;
    cancellationPolicy?: string;
  };
  whatsappLinks: {
    customerInquiryUrl: string;
    merchantConfirmationUrl: string;
  };
  icsDownloadUrl: string;
}

export const CustomerPortalPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [referenceCode, setReferenceCode] = useState(searchParams.get('ref') || '');
  const [contact, setContact] = useState('');
  const [data, setData] = useState<LookupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Self-Service Reschedule state
  const [showReschedule, setShowReschedule] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('10:00');
  const [processingAction, setProcessingAction] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<LookupResponse>('/bookings/lookup', {
        method: 'POST',
        body: JSON.stringify({
          referenceCode: referenceCode.trim().toUpperCase(),
          contact: contact.trim(),
        }),
      });
      setData(res);
      setNewDate(res.booking.date);
      setNewStartTime(res.booking.startTime);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Appointment not found');
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSelfReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setProcessingAction(true);
    setError(null);
    try {
      const res = await apiFetch<{ booking: PortalBooking }>(
        `/bookings/${data.booking.id}/customer-reschedule`,
        {
          method: 'POST',
          body: JSON.stringify({
            contact: contact.trim(),
            date: newDate,
            startTime: newStartTime,
          }),
        }
      );
      setData({
        ...data,
        booking: res.booking,
      });
      setShowReschedule(false);
      setFeedback(`Appointment successfully rescheduled to ${newDate} at ${newStartTime}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reschedule failed');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleSelfCancel = async () => {
    if (!data) return;
    setProcessingAction(true);
    setError(null);
    try {
      const res = await apiFetch<{ booking: PortalBooking }>(
        `/bookings/${data.booking.id}/customer-cancel`,
        {
          method: 'POST',
          body: JSON.stringify({
            contact: contact.trim(),
            reason: 'Cancelled by client via Customer Appointment Portal',
          }),
        }
      );
      setData({
        ...data,
        booking: res.booking,
        policy: { ...data.policy, canModifyOrCancel: false },
      });
      setFeedback('Your appointment has been cancelled and the time-slot has been released.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleSendConfirmationEmail = async () => {
    if (!data) return;
    try {
      await apiFetch(`/bookings/${data.booking.id}/notify`, { method: 'POST' });
      setFeedback(`Confirmation email & .ics invite sent to ${data.booking.customerEmail}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not dispatch confirmation email');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 px-6 py-4 flex items-center justify-between print:hidden">
        <Link to="/" className="flex items-center gap-2 text-brand-400 font-bold text-sm">
          <Sparkles className="w-4 h-4" />
          <span>Have Your Business Online™ • Client Appointment Portal</span>
        </Link>
        <Link to="/" className="text-xs text-slate-400 hover:text-white">
          ← Back to Directory
        </Link>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {/* Lookup Box */}
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 print:hidden">
          <h1 className="text-2xl font-bold text-white mb-1">
            Lookup Your Appointment & Tax Deposit Receipt
          </h1>
          <p className="text-xs text-slate-400 mb-5">
            Enter your unique Booking Reference Code (e.g., <code>BK-2026-XXXXX</code>) and the
            email address or phone number used when booking.
          </p>

          <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="BK-2026-XXXXX"
              className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white uppercase"
            />
            <input
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Email or Mobile Phone"
              className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              {loading ? 'Searching...' : 'Find Appointment'}
            </button>
          </form>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 print:hidden">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs print:hidden">
            {error}
          </div>
        )}

        {/* Appointment Self-Service Card & Printable Tax Deposit Receipt */}
        {data && (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 space-y-6 print:bg-white print:text-black print:border-gray-300">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                  Official Appointment Confirmation & Deposit Receipt
                </span>
                <h2 className="text-2xl font-bold text-white print:text-black mt-1">
                  {data.booking.venue.name}
                </h2>
                <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-brand-400" />
                  {[
                    data.booking.venue.address,
                    data.booking.venue.city,
                    data.booking.venue.country,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>

              <div className="text-right">
                <div className="text-sm font-bold text-white print:text-black">
                  Ref: {data.booking.referenceCode}
                </div>
                <span className="inline-block mt-1 text-xs px-2.5 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30 font-semibold">
                  {data.booking.status}
                </span>
              </div>
            </div>

            {/* Appointment & Specialist Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  Client & Schedule Details
                </div>
                <div className="text-sm font-bold text-white">{data.booking.customerName}</div>
                <div className="text-slate-300">{data.booking.customerEmail}</div>
                <div className="text-slate-300">{data.booking.customerPhone}</div>
                <div className="pt-2 border-t border-slate-800 flex items-center gap-2 text-brand-300 font-semibold">
                  <Calendar className="w-4 h-4" />
                  {data.booking.date} • {data.booking.startTime} – {data.booking.endTime}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  Service & Tax Deposit Breakdown
                </div>
                <div className="text-sm font-bold text-white">{data.booking.service.name}</div>
                <div className="text-slate-400">
                  Specialist: {data.booking.staff.name} ({data.booking.staff.roleTitle})
                </div>
                <div className="pt-2 border-t border-slate-800 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Total Service Amount:</span>
                    <span className="text-white font-semibold">
                      {data.booking.venue.currency} {data.booking.totalAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-400">
                    <span>Deposit Paid:</span>
                    <span className="font-bold">
                      {data.booking.venue.currency} {data.booking.depositPaid.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-300">
                    <span>Remaining Balance Due on Arrival:</span>
                    <span className="font-bold">
                      {data.booking.venue.currency} {data.booking.remainingBalance.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Cancellation Window Banner */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Venue Cancellation Window: <strong>{data.policy.cancellationWindowHrs}h</strong>{' '}
                  prior to appointment ({data.policy.hoursUntilAppointment}h remaining).
                </span>
              </span>
              <span
                className={
                  data.policy.canModifyOrCancel ? 'text-emerald-400 font-semibold' : 'text-rose-400'
                }
              >
                {data.policy.canModifyOrCancel
                  ? 'Self-Service Eligible'
                  : 'Changes Locked / Closed'}
              </span>
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 print:hidden">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={data.icsDownloadUrl}
                  download={`appointment-${data.booking.referenceCode}.ics`}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-brand-400" />
                  Download .ICS Calendar Invite
                </a>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-brand-400" />
                  Print Tax Receipt
                </button>

                <button
                  type="button"
                  onClick={handleSendConfirmationEmail}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-brand-400" />
                  Email Confirmation
                </button>

                <a
                  href={data.whatsappLinks.customerInquiryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Studio
                </a>
              </div>

              {data.policy.canModifyOrCancel && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReschedule(!showReschedule)}
                    className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reschedule
                  </button>
                  <button
                    type="button"
                    disabled={processingAction}
                    onClick={handleSelfCancel}
                    className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Cancel Booking
                  </button>
                </div>
              )}
            </div>

            {showReschedule && (
              <form
                onSubmit={handleSelfReschedule}
                className="p-4 rounded-xl bg-slate-950 border border-brand-500/40 space-y-3 text-xs print:hidden"
              >
                <div className="font-bold text-white">Select New Date & Time Slot</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">New Date</label>
                    <input
                      type="date"
                      required
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">New Start Time (HH:mm)</label>
                    <input
                      type="time"
                      required
                      value={newStartTime}
                      onChange={(e) => setNewStartTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReschedule(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={processingAction}
                    className="px-4 py-1.5 rounded-lg bg-brand-600 text-white font-semibold"
                  >
                    {processingAction ? 'Updating...' : 'Confirm New Slot'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
