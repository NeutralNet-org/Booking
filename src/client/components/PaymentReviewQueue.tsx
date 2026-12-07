import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  MessageCircle,
  Eye,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export interface PaymentReviewItem {
  id: string;
  bookingId: string;
  provider: 'PROOF_OF_PAYMENT' | 'STRIPE';
  paymentMethodLabel: string;
  status: 'PENDING' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'REFUNDED';
  amount: number;
  currency: string;
  proofReceiptUrl?: string | null;
  transactionReference?: string | null;
  senderName?: string | null;
  merchantReviewNotes?: string | null;
  createdAt: string;
  booking: {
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
    service: { name: string };
    staff: { name: string };
  };
}

interface Props {
  venueId: string;
  currency: string;
  onReviewCompleted: () => void;
}

export const PaymentReviewQueue: React.FC<Props> = ({
  venueId,
  currency,
  onReviewCompleted,
}) => {
  const [items, setItems] = useState<PaymentReviewItem[]>([]);
  const [filterStatus, setFilterStatus] = useState<'SUBMITTED' | 'ALL'>('SUBMITTED');
  const [loading, setLoading] = useState(true);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentReviewItem | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ reviewQueue: PaymentReviewItem[] }>(
        `/venues/${venueId}/payment-reviews?status=${filterStatus}`
      );
      setItems(res.reviewQueue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payment review queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
  }, [venueId, filterStatus]);

  const handleApprove = async (item: PaymentReviewItem) => {
    setError(null);
    try {
      const res = await apiFetch<{ whatsappNotificationUrl: string }>(
        `/venues/${venueId}/payment-reviews/${item.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({
            notes: `Verified ${item.paymentMethodLabel} Ref: ${item.transactionReference}`,
          }),
        }
      );
      setFeedback(
        `Approved deposit for ${item.booking.referenceCode} (${item.booking.customerName})! Status is now CONFIRMED.`
      );
      setLastWhatsappUrl(res.whatsappNotificationUrl);
      setSelectedReceipt(null);
      await loadQueue();
      onReviewCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
    }
  };

  const handleReject = async (item: PaymentReviewItem) => {
    setError(null);
    try {
      await apiFetch(`/venues/${venueId}/payment-reviews/${item.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          reason: rejectReason || 'Transfer reference could not be matched in studio account.',
        }),
      });
      setFeedback(
        `Rejected proof for ${item.booking.referenceCode}. Time-slot (${item.booking.date} ${item.booking.startTime}) has been released.`
      );
      setRejectReason('');
      setSelectedReceipt(null);
      await loadQueue();
      onReviewCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed');
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </span>
          <div className="flex items-center gap-3">
            {lastWhatsappUrl && (
              <a
                href={lastWhatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Notify Client via WhatsApp
              </a>
            )}
            <button onClick={() => setFeedback(null)} className="underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Urgent Payment Review Queue & Deposit Reconciliation ({items.length})
            </h3>
            <p className="text-xs text-slate-400">
              Inspect uploaded Revolut, Skrill, Wise & Bank Wire receipts stored in Cloudinary CDN.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setFilterStatus('SUBMITTED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                filterStatus === 'SUBMITTED'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-slate-950 text-slate-400'
              }`}
            >
              Pending Review
            </button>
            <button
              onClick={() => setFilterStatus('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                filterStatus === 'ALL'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-950 text-slate-400'
              }`}
            >
              All Proofs
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            Loading proof-of-payment submissions...
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
            Zero pending payment proofs in the queue. All deposits are reconciled!
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-amber-300 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                      {item.paymentMethodLabel}
                    </span>
                    <span className="text-xs font-bold text-white">
                      Ref: {item.transactionReference || 'N/A'}
                    </span>
                    <span className="text-xs text-slate-400">
                      • Booking {item.booking.referenceCode}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {item.status}
                    </span>
                  </div>

                  <div className="text-xs text-slate-300">
                    Client: <strong>{item.booking.customerName}</strong> (Sender:{' '}
                    {item.senderName || item.booking.customerName}) •{' '}
                    <strong>{item.booking.service?.name}</strong> on {item.booking.date} at{' '}
                    {item.booking.startTime}
                  </div>

                  <div className="text-xs text-emerald-400 font-semibold">
                    Deposit Submitted: {currency} {item.amount.toFixed(2)} (Total Service:{' '}
                    {currency} {item.booking.totalAmount.toFixed(2)})
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      setSelectedReceipt(item);
                      setZoomed(false);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-brand-300 border border-slate-800 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> Inspect Receipt
                  </button>

                  {item.status === 'SUBMITTED' && (
                    <>
                      <button
                        onClick={() => handleApprove(item)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => {
                          setSelectedReceipt(item);
                        }}
                        className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cloudinary Receipt Viewer & Reconciliation Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 my-8 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="text-xs font-semibold text-amber-400">
                  {selectedReceipt.paymentMethodLabel} Proof Verification •{' '}
                  {selectedReceipt.booking.referenceCode}
                </span>
                <h3 className="text-lg font-bold text-white">
                  Transaction Reference: {selectedReceipt.transactionReference}
                </h3>
              </div>
              <button
                onClick={() => setSelectedReceipt(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-950 p-3.5 rounded-xl border border-slate-800">
              <div>
                <span className="text-slate-400 block">Client & Sender</span>
                <span className="text-white font-semibold">
                  {selectedReceipt.booking.customerName} ({selectedReceipt.senderName})
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Expected Deposit Amount</span>
                <span className="text-emerald-400 font-bold">
                  {currency} {selectedReceipt.amount.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Cloudinary Receipt Image with Zoom */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Cloudinary Receipt Image</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setZoomed(!zoomed)}
                    className="text-brand-300 hover:text-brand-200 flex items-center gap-1"
                  >
                    {zoomed ? (
                      <>
                        <ZoomOut className="w-3.5 h-3.5" /> Fit to Window
                      </>
                    ) : (
                      <>
                        <ZoomIn className="w-3.5 h-3.5" /> Zoom 2x
                      </>
                    )}
                  </button>
                  {selectedReceipt.proofReceiptUrl && (
                    <a
                      href={selectedReceipt.proofReceiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-300 hover:text-white flex items-center gap-1"
                    >
                      Open Original <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="max-h-80 overflow-auto rounded-xl bg-slate-950 border border-slate-800 p-2 flex items-center justify-center">
                {selectedReceipt.proofReceiptUrl ? (
                  <img
                    src={selectedReceipt.proofReceiptUrl}
                    alt="Proof of Payment Receipt"
                    className={`rounded-lg transition-transform duration-200 ${
                      zoomed ? 'scale-150 origin-top' : 'max-h-72 object-contain'
                    }`}
                  />
                ) : (
                  <div className="text-xs text-slate-500 py-8">No receipt image attached</div>
                )}
              </div>
            </div>

            {selectedReceipt.status === 'SUBMITTED' && (
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Rejection Reason (only required if rejecting)
                  </label>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g., Screenshot amount does not match required deposit"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleReject(selectedReceipt)}
                    className="px-4 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject & Release Slot
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApprove(selectedReceipt)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve Deposit & Confirm Booking
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
