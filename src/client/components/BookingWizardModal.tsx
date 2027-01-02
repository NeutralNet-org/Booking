import React, { useState, useEffect, useMemo } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  CardElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';
import {
  Calendar,
  Clock,
  FileText,
  CreditCard,
  Upload,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
  MessageCircle,
  Lock,
  Smartphone,
  Copy,
  Check,
  X,
  Download,
} from 'lucide-react';
import { API_BASE, apiFetch } from '../lib/api';
import { calculateServiceDeposit } from '../../shared/depositEngine';
import { BookableSlot } from '../../shared/slotMath';
import { formatVenueCurrency, InspoUploadMode } from '../../shared/venueThemes';
import {
  BookingGatewayId,
  PlatformPaymentLogos,
  extractVenuePaymentSettings,
  getAvailableVenueGateways,
  normalizeKenyanMpesaPhone,
} from '../../shared/paymentConfig';
import { PaymentGatewayLogo, PaymentCardBadges, DirectChannelLogo } from './PaymentMethodVisual';

export interface WizardService {
  id: string;
  name: string;
  description?: string;
  durationMin: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  price: number;
  depositOverride?: number | null;
  requiresIntake: boolean;
  intakePrompt?: string | null;
  requiresArtUpload: boolean;
}

export interface WizardStaff {
  id: string;
  name: string;
  roleTitle: string;
  bio?: string | null;
  avatarUrl?: string | null;
}

export interface CreatedBookingResponse {
  id: string;
  referenceCode: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  totalAmount: number;
  depositAmount: number;
  depositPaid: number;
  remainingBalance: number;
  customerName: string;
  customerEmail: string;
  service: { name: string; durationMin: number };
  staff: { name: string; roleTitle: string };
}

interface StripeCardCheckoutSubFormProps {
  booking: CreatedBookingResponse;
  currency: string;
  onSettled: (updatedBooking: CreatedBookingResponse) => void;
}

const StripeCardCheckoutSubForm: React.FC<StripeCardCheckoutSubFormProps> = ({
  booking,
  currency,
  onSettled,
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);
  const [loadingIntent, setLoadingIntent] = useState<boolean>(false);
  const [processingCard, setProcessingCard] = useState<boolean>(false);
  const [cardError, setCardError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingIntent(true);
    setCardError(null);
    apiFetch<{ clientSecret: string; paymentIntentId: string }>(
      `/bookings/${booking.id}/stripe-intent`,
      { method: 'POST' }
    )
      .then((res) => {
        setClientSecret(res.clientSecret);
        setPaymentIntentId(res.paymentIntentId);
      })
      .catch((err) => {
        setCardError(
          err instanceof Error ? err.message : 'Could not initialize Stripe PaymentIntent'
        );
      })
      .finally(() => setLoadingIntent(false));
  }, [booking.id]);

  const handlePayWithStripe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || !clientSecret || !paymentIntentId) return;
    setProcessingCard(true);
    setCardError(null);

    try {
      const cardElement = elements.getElement(CardElement);
      if (!cardElement) throw new Error('Stripe CardElement not mounted.');

      const result = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: cardElement,
          billing_details: {
            name: booking.customerName,
            email: booking.customerEmail,
          },
        },
      });

      if (result.error) throw new Error(result.error.message || 'Card payment declined.');

      if (result.paymentIntent?.status === 'succeeded') {
        const confirmRes = await apiFetch<{ booking: CreatedBookingResponse }>(
          `/bookings/${booking.id}/confirm-stripe`,
          {
            method: 'POST',
            body: JSON.stringify({ paymentIntentId }),
          }
        );
        onSettled(confirmRes.booking);
      }
    } catch (err) {
      setCardError(err instanceof Error ? err.message : 'Stripe payment failed');
    } finally {
      setProcessingCard(false);
    }
  };

  return (
    <form
      onSubmit={handlePayWithStripe}
      className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4"
    >
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-white flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-emerald-400" />
          Stripe Card Deposit Checkout
        </span>
        <span className="text-emerald-400 font-bold font-mono">
          {formatVenueCurrency(booking.depositAmount, currency)}
        </span>
      </div>

      {cardError && (
        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {cardError}
        </div>
      )}

      {loadingIntent ? (
        <div className="text-xs text-slate-400 py-3">Initializing secure Stripe session...</div>
      ) : (
        <>
          <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800">
            <CardElement
              options={{
                style: {
                  base: {
                    fontSize: '14px',
                    color: '#f8fafc',
                    '::placeholder': { color: '#64748b' },
                  },
                  invalid: { color: '#fb7185' },
                },
              }}
            />
          </div>
          <button
            type="submit"
            disabled={!stripe || !clientSecret || processingCard}
            className="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-xs font-bold flex items-center justify-center gap-2 transition"
          >
            <CreditCard className="w-4 h-4" />
            {processingCard
              ? 'Processing Deposit...'
              : `Pay ${formatVenueCurrency(booking.depositAmount, currency)} Deposit`}
          </button>
        </>
      )}
    </form>
  );
};

interface Props {
  venueId: string;
  venueSlug?: string;
  venueName: string;
  currency: string;
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
  whatsappPhone: string;
  showWhatsApp?: boolean;
  showHealthDisclaimer?: boolean;
  inspoUploadMode?: InspoUploadMode;
  inspoUploadLabel?: string;
  providerLabel?: string;
  paymentInstructions?: Record<string, any>;
  platformPaymentLogos?: PlatformPaymentLogos | null;
  allowedPaymentGateways?: string[];
  services: WizardService[];
  staffMembers: WizardStaff[];
  initialServiceId?: string;
  initialStaffId?: string;
  onClose: () => void;
}

function getTomorrowDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const BookingWizardModal: React.FC<Props> = ({
  venueId,
  venueSlug,
  venueName,
  currency,
  depositType,
  depositValue,
  whatsappPhone,
  showWhatsApp = true,
  showHealthDisclaimer = true,
  inspoUploadMode = 'service',
  inspoUploadLabel = 'Upload Inspo / Reference Photo',
  providerLabel = 'Specialist',
  paymentInstructions,
  platformPaymentLogos,
  allowedPaymentGateways,
  services,
  staffMembers,
  initialServiceId,
  initialStaffId,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Service & Provider
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    initialServiceId || services[0]?.id || ''
  );
  const [selectedStaffId, setSelectedStaffId] = useState<string>(initialStaffId || 'ANY');

  // Step 2: Date & Real-Time Slot
  const [selectedDate, setSelectedDate] = useState<string>(getTomorrowDateString());
  const [availableSlots, setAvailableSlots] = useState<BookableSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [selectedSlot, setSelectedSlot] = useState<BookableSlot | null>(null);

  // Step 3: Customer Details & Intake Questionnaire (UK/Neutral defaults)
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [intakeNotes, setIntakeNotes] = useState('');
  const [healthDisclaimer, setHealthDisclaimer] = useState(true);
  const [referenceImageBase64, setReferenceImageBase64] = useState<string | null>(null);

  // Step 4: Created Booking & Decoupled Multi-Gateway Payment
  const [createdBooking, setCreatedBooking] = useState<CreatedBookingResponse | null>(null);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [processingGateway, setProcessingGateway] = useState(false);

  const paymentSettings = useMemo(
    () => extractVenuePaymentSettings(paymentInstructions),
    [paymentInstructions]
  );

  const selectedService = services.find((s) => s.id === selectedServiceId) || services[0];
  const showInspoUpload =
    inspoUploadMode === 'always' ||
    inspoUploadMode === 'required' ||
    (inspoUploadMode === 'service' && Boolean(selectedService?.requiresArtUpload));
  const isInspoRequired = inspoUploadMode === 'required';
  const serviceDeposit = selectedService
    ? calculateServiceDeposit(
        selectedService.price,
        { depositType, depositValue },
        selectedService.depositOverride
      )
    : { fullPrice: 0, depositAmount: 0, balanceDueOnArrival: 0, effectiveRule: '' };

  const availableGateways = useMemo(
    () =>
      getAvailableVenueGateways(
        paymentInstructions,
        createdBooking?.depositAmount ?? serviceDeposit.depositAmount,
        allowedPaymentGateways
      ),
    [paymentInstructions, createdBooking?.depositAmount, serviceDeposit.depositAmount, allowedPaymentGateways]
  );

  const [paymentMode, setPaymentMode] = useState<BookingGatewayId>(availableGateways[0] || 'PROOF_OF_PAYMENT');

  useEffect(() => {
    if (availableGateways.length > 0 && !availableGateways.includes(paymentMode)) {
      setPaymentMode(availableGateways[0]);
    }
  }, [availableGateways, paymentMode]);

  // Dynamic per-venue Stripe instance (NEVER hardcoded to a single platform key)
  const stripePromise = useMemo(() => {
    const pk = paymentSettings.stripe.publishableKey?.trim() || import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '';
    return pk ? loadStripe(pk) : null;
  }, [paymentSettings.stripe.publishableKey]);

  // Clean Click-to-Reveal Proof of Payment State
  const activeDirectChannels = useMemo(
    () =>
      (paymentSettings.proofOfPayment.channels || []).filter(
        (c) => c.enabled && c.accountDetails && c.accountDetails.trim().length > 0
      ),
    [paymentSettings.proofOfPayment.channels]
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const selectedDirectChannel =
    activeDirectChannels.find((c) => c.id === selectedChannelId) || null;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [transactionReference, setTransactionReference] = useState('');
  const [receiptBase64, setReceiptBase64] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  // M-Pesa STK Push state
  const [mpesaPhone, setMpesaPhone] = useState('');

  const [error, setError] = useState<string | null>(null);

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  useEffect(() => {
    if (step !== 2 || !selectedServiceId || !selectedDate) return;
    setLoadingSlots(true);
    setError(null);
    setSelectedSlot(null);

    apiFetch<{ slots: BookableSlot[] }>(
      `/venues/${venueId}/availability?serviceId=${selectedServiceId}&date=${selectedDate}&staffId=${selectedStaffId}`
    )
      .then((res) => {
        setAvailableSlots(res.slots || []);
        if (res.slots && res.slots.length > 0) {
          setSelectedSlot(res.slots[0]);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Could not load time slots');
        setAvailableSlots([]);
      })
      .finally(() => setLoadingSlots(false));
  }, [step, venueId, selectedServiceId, selectedDate, selectedStaffId]);

  const handleFileToBase64 = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleProceedToPaymentStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !selectedService) return;
    if (showInspoUpload && isInspoRequired && !referenceImageBase64) {
      setError(`Please upload your "${inspoUploadLabel}" image before continuing.`);
      return;
    }
    setSubmittingBooking(true);
    setError(null);

    try {
      const res = await apiFetch<{ booking: CreatedBookingResponse }>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          venueId,
          serviceId: selectedService.id,
          staffId: selectedStaffId,
          date: selectedDate,
          startTime: selectedSlot.startTime,
          customerName,
          customerEmail,
          customerPhone,
          intakeNotes: intakeNotes || null,
          healthDisclaimer: showHealthDisclaimer ? healthDisclaimer : true,
          referenceImageBase64,
        }),
      });
      setCreatedBooking(res.booking);
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create booking');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handlePaystackCheckout = async () => {
    if (!createdBooking) return;
    setProcessingGateway(true);
    setError(null);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const callbackUrl = venueSlug
        ? `${origin}/v/${venueSlug}?paystack_ref=${createdBooking.referenceCode}`
        : undefined;

      const initRes = await apiFetch<{
        mode: 'PAYSTACK_REDIRECT' | 'SIMULATED';
        authorizationUrl?: string;
        reference: string;
      }>(`/bookings/${createdBooking.id}/paystack/initialize`, {
        method: 'POST',
        body: JSON.stringify({ callbackUrl }),
      });

      if (initRes.mode === 'PAYSTACK_REDIRECT' && initRes.authorizationUrl) {
        window.location.href = initRes.authorizationUrl;
        return;
      }

      // Built-in sandbox confirmation if venue hasn't added Paystack secret keys yet
      const confirmRes = await apiFetch<{ booking: CreatedBookingResponse }>(
        `/bookings/${createdBooking.id}/confirm-instant`,
        {
          method: 'POST',
          body: JSON.stringify({
            provider: 'PAYSTACK',
            reference: `PSTK-SIM-${Date.now().toString().slice(-6)}`,
          }),
        }
      );
      setCreatedBooking(confirmRes.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Paystack checkout failed');
    } finally {
      setProcessingGateway(false);
    }
  };

  const handleMpesaStkPush = async () => {
    if (!createdBooking) return;
    const phoneCheck = normalizeKenyanMpesaPhone(mpesaPhone || customerPhone);
    if (!phoneCheck.isValid) {
      setError(phoneCheck.error || 'Enter a valid Kenyan M-Pesa number (07XX or +2547XX).');
      return;
    }
    setProcessingGateway(true);
    setError(null);
    try {
      const res = await apiFetch<{ booking: CreatedBookingResponse }>(
        `/bookings/${createdBooking.id}/mpesa-stk`,
        {
          method: 'POST',
          body: JSON.stringify({ phone: phoneCheck.normalized }),
        }
      );
      setCreatedBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'M-Pesa STK Push failed');
    } finally {
      setProcessingGateway(false);
    }
  };

  const handleInstantConfirm = async (provider: 'PAYPAL' | 'PAY_AT_VENUE' | 'STRIPE_SIM') => {
    if (!createdBooking) return;
    setProcessingGateway(true);
    setError(null);
    try {
      const res = await apiFetch<{ booking: CreatedBookingResponse }>(
        `/bookings/${createdBooking.id}/confirm-instant`,
        {
          method: 'POST',
          body: JSON.stringify({ provider }),
        }
      );
      setCreatedBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm booking');
    } finally {
      setProcessingGateway(false);
    }
  };

  const handleSubmitProofOfPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdBooking) return;
    if (!receiptBase64) {
      setError('Please upload a screenshot of your payment receipt.');
      return;
    }
    if (transactionReference.trim().length < 4) {
      setError('Please enter your unique Transaction ID / Payment Reference (at least 4 characters).');
      return;
    }
    setUploadingProof(true);
    setError(null);
    try {
      const res = await apiFetch<{ booking: CreatedBookingResponse }>(
        `/bookings/${createdBooking.id}/proof-of-payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            transactionReference: transactionReference.trim(),
            senderName: customerName || 'Client Transfer',
            paymentMethodLabel: selectedDirectChannel?.name || 'DIRECT_TRANSFER',
            receiptBase64,
          }),
        }
      );
      setCreatedBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proof of payment submission failed');
    } finally {
      setUploadingProof(false);
    }
  };

  const isBookingFinalized =
    createdBooking &&
    (createdBooking.status === 'CONFIRMED' || createdBooking.status === 'PAYMENT_REVIEW');

  const cleanWaPhone = (whatsappPhone || '').replace(/[^0-9]/g, '');
  const waConfirmUrl = createdBooking
    ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(
        `Hi ${venueName}! I just booked ${createdBooking.service.name} on ${createdBooking.date} at ${createdBooking.startTime} (Ref: ${createdBooking.referenceCode}).`
      )}`
    : '#';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] uppercase tracking-wider v-accent-text font-bold block">
              {venueName} • Step {step} of 4
            </span>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {step === 1 && `Choose Service & ${providerLabel}`}
              {step === 2 && 'Pick Date & Time Slot'}
              {step === 3 && 'Your Contact & Appointment Details'}
              {step === 4 && (isBookingFinalized ? 'Booking Received!' : 'Complete Deposit / Confirm')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[78vh] overflow-y-auto space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {/* STEP 1: Service & Provider */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 block">Select Service</label>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {services.map((srv) => {
                    const active = srv.id === selectedServiceId;
                    const dep = calculateServiceDeposit(
                      srv.price,
                      { depositType, depositValue },
                      srv.depositOverride
                    );
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => setSelectedServiceId(srv.id)}
                        className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-3 ${
                          active
                            ? 'bg-slate-950 border-brand-500 ring-1 ring-brand-500/30'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{srv.name}</div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {srv.durationMin}m
                            </span>
                            {dep.depositAmount > 0 && (
                              <span className="text-emerald-400">
                                Deposit: {formatVenueCurrency(dep.depositAmount, currency)}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-sm font-mono font-bold text-white shrink-0">
                          {formatVenueCurrency(srv.price, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 block">
                  Preferred {providerLabel}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedStaffId('ANY')}
                    className={`p-2.5 rounded-xl border text-left text-xs transition ${
                      selectedStaffId === 'ANY'
                        ? 'bg-slate-950 border-brand-500 text-white font-bold'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300'
                    }`}
                  >
                    Any Available {providerLabel}
                  </button>
                  {staffMembers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStaffId(st.id)}
                      className={`p-2.5 rounded-xl border text-left text-xs transition ${
                        selectedStaffId === st.id
                          ? 'bg-slate-950 border-brand-500 text-white font-bold'
                          : 'bg-slate-950/60 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="truncate font-semibold">{st.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">{st.roleTitle}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={!selectedServiceId}
                className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                Choose Date &amp; Time <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* STEP 2: Date & Real-Time Slots */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Appointment Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-2">
                  Available Time Slots
                </label>
                {loadingSlots ? (
                  <div className="text-xs text-slate-400 py-6 text-center">
                    Checking real-time availability...
                  </div>
                ) : availableSlots.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 text-center">
                    No open slots on {selectedDate}. Try selecting another date.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
                    {availableSlots.map((slot) => {
                      const active = selectedSlot?.startTime === slot.startTime;
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-mono font-bold transition ${
                            active
                              ? 'bg-brand-600 border-brand-500 shadow-sm'
                              : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-brand-500/50'
                          }`}
                        >
                          {slot.startTime}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button
                  type="button"
                  disabled={!selectedSlot}
                  onClick={() => setStep(3)}
                  className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-40 font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  Continue to Details <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Client Details & Optional Intake */}
          {step === 3 && (
            <form onSubmit={handleProceedToPaymentStep} className="space-y-4">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="font-bold text-white block">{selectedService?.name}</span>
                  <span className="text-slate-400">
                    {selectedDate} at {selectedSlot?.startTime}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold v-accent-text block">
                    {serviceDeposit.depositAmount > 0
                      ? `Deposit: ${formatVenueCurrency(serviceDeposit.depositAmount, currency)}`
                      : 'No upfront deposit'}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Total: {formatVenueCurrency(serviceDeposit.fullPrice, currency)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Oliver Bennett"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="oliver.bennett@example.co.uk"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+44 7700 900123"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>

              {(selectedService?.requiresIntake || intakeNotes) && (
                <div>
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-1">
                    <FileText className="w-3.5 h-3.5 v-accent-text" />
                    Appointment Notes / Intake
                  </label>
                  <textarea
                    rows={2}
                    value={intakeNotes}
                    onChange={(e) => setIntakeNotes(e.target.value)}
                    placeholder={
                      selectedService?.intakePrompt || 'Any preferences, requests, or notes for your appointment...'
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
              )}

              {showInspoUpload && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>
                      {inspoUploadLabel}{' '}
                      <span className={isInspoRequired ? 'text-rose-400' : 'text-slate-400 font-normal'}>
                        ({isInspoRequired ? 'Required' : 'Optional'})
                      </span>
                    </span>
                    {referenceImageBase64 && (
                      <button
                        type="button"
                        onClick={() => setReferenceImageBase64(null)}
                        className="text-[11px] text-rose-400 hover:text-rose-300 flex items-center gap-1"
                      >
                        <X className="w-3 h-3" /> Remove
                      </button>
                    )}
                  </label>

                  {referenceImageBase64 ? (
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
                      <img
                        src={referenceImageBase64}
                        alt="Uploaded inspo preview"
                        className="w-16 h-16 rounded-lg object-cover border border-slate-700 shrink-0"
                      />
                      <div className="text-xs text-slate-300">
                        <div className="font-semibold text-emerald-400">Inspo image attached</div>
                        <div className="text-[11px] text-slate-400">
                          Will be shared directly with your {providerLabel.toLowerCase()}.
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-brand-500 text-xs text-slate-300 cursor-pointer transition">
                      <Upload className="w-4 h-4 v-accent-text" />
                      <span>Click to upload inspo image (PNG, JPG, WebP)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileToBase64(e, setReferenceImageBase64)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}

              {showHealthDisclaimer && (
                <label className="flex items-start gap-2 text-[11px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={healthDisclaimer}
                    onChange={(e) => setHealthDisclaimer(e.target.checked)}
                    required
                    className="mt-0.5 rounded border-slate-700 bg-slate-950"
                  />
                  <span>
                    I confirm my booking details are accurate and acknowledge the venue&apos;s cancellation &amp; deposit terms.
                  </span>
                </label>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button
                  type="submit"
                  disabled={submittingBooking}
                  className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  {submittingBooking ? 'Reserving Slot...' : 'Continue to Payment'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 4: Decoupled Multi-Gateway Payment OR Final Confirmation */}
          {step === 4 && createdBooking && !isBookingFinalized && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-400 block">
                    Ref: <strong className="text-white font-mono">{createdBooking.referenceCode}</strong>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {createdBooking.date} • {createdBooking.startTime}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-slate-400 block">Due Today</span>
                  <span className="text-base font-mono font-extrabold text-emerald-400">
                    {formatVenueCurrency(createdBooking.depositAmount, currency)}
                  </span>
                </div>
              </div>

              {/* Gateway Selector Cards with Open-Source Logos */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {availableGateways.includes('PAYSTACK') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMode('PAYSTACK')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex flex-col gap-1.5 transition ${
                      paymentMode === 'PAYSTACK'
                        ? 'bg-brand-600/20 border-brand-500 ring-1 ring-brand-500/40 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <PaymentGatewayLogo
                        gatewayId="PAYSTACK"
                        paymentSettings={paymentSettings}
                        platformPaymentLogos={platformPaymentLogos}
                        size="sm"
                      />
                    </div>
                    <span className="truncate">Paystack</span>
                    <PaymentCardBadges gatewayId="PAYSTACK" paymentSettings={paymentSettings} size="xs" />
                  </button>
                )}
                {availableGateways.includes('MPESA') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMode('MPESA')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex flex-col gap-1.5 transition ${
                      paymentMode === 'MPESA'
                        ? 'bg-brand-600/20 border-brand-500 ring-1 ring-brand-500/40 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <PaymentGatewayLogo
                      gatewayId="MPESA"
                      paymentSettings={paymentSettings}
                      platformPaymentLogos={platformPaymentLogos}
                      size="sm"
                    />
                    <span className="truncate">M-Pesa STK</span>
                    <span className="text-[10px] font-normal text-slate-400">Kenya Mobile Money</span>
                  </button>
                )}
                {availableGateways.includes('STRIPE') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMode('STRIPE')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex flex-col gap-1.5 transition ${
                      paymentMode === 'STRIPE'
                        ? 'bg-brand-600/20 border-brand-500 ring-1 ring-brand-500/40 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <PaymentGatewayLogo
                      gatewayId="STRIPE"
                      paymentSettings={paymentSettings}
                      platformPaymentLogos={platformPaymentLogos}
                      size="sm"
                    />
                    <span className="truncate">Stripe Card</span>
                    <PaymentCardBadges gatewayId="STRIPE" paymentSettings={paymentSettings} size="xs" />
                  </button>
                )}
                {availableGateways.includes('PAYPAL') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMode('PAYPAL')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex flex-col gap-1.5 transition ${
                      paymentMode === 'PAYPAL'
                        ? 'bg-brand-600/20 border-brand-500 ring-1 ring-brand-500/40 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <PaymentGatewayLogo
                      gatewayId="PAYPAL"
                      paymentSettings={paymentSettings}
                      platformPaymentLogos={platformPaymentLogos}
                      size="sm"
                    />
                    <span className="truncate">PayPal</span>
                    <span className="text-[10px] font-normal text-slate-400">Fast &amp; Global</span>
                  </button>
                )}
                {availableGateways.includes('PROOF_OF_PAYMENT') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMode('PROOF_OF_PAYMENT')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex flex-col gap-1.5 transition ${
                      paymentMode === 'PROOF_OF_PAYMENT'
                        ? 'bg-brand-600/20 border-brand-500 ring-1 ring-brand-500/40 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <PaymentGatewayLogo
                      gatewayId="PROOF_OF_PAYMENT"
                      paymentSettings={paymentSettings}
                      platformPaymentLogos={platformPaymentLogos}
                      size="sm"
                    />
                    <span className="truncate">Direct Transfer</span>
                    <span className="text-[10px] font-normal text-slate-400">Upload Receipt</span>
                  </button>
                )}
                {availableGateways.includes('PAY_AT_VENUE') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMode('PAY_AT_VENUE')}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold flex flex-col gap-1.5 transition ${
                      paymentMode === 'PAY_AT_VENUE'
                        ? 'bg-brand-600/20 border-brand-500 ring-1 ring-brand-500/40 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <PaymentGatewayLogo
                      gatewayId="PAY_AT_VENUE"
                      paymentSettings={paymentSettings}
                      platformPaymentLogos={platformPaymentLogos}
                      size="sm"
                    />
                    <span className="truncate">Pay at Venue</span>
                    <span className="text-[10px] font-normal text-slate-400">Pay on Arrival</span>
                  </button>
                )}
              </div>

              {/* PAYSTACK PANEL */}
              {paymentMode === 'PAYSTACK' && (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <PaymentGatewayLogo
                        gatewayId="PAYSTACK"
                        paymentSettings={paymentSettings}
                        platformPaymentLogos={platformPaymentLogos}
                        size="md"
                      />
                      <p className="font-bold text-white">
                        Paystack Deposit ({formatVenueCurrency(createdBooking.depositAmount, currency)})
                      </p>
                    </div>
                    <PaymentCardBadges gatewayId="PAYSTACK" paymentSettings={paymentSettings} size="sm" />
                  </div>
                  <p className="text-slate-400 text-[11px]">
                    {paymentSettings.paystack.isConfigured
                      ? 'You will be redirected to Paystack to pay by Visa, Mastercard, Verve, Apple Pay, or Bank Transfer.'
                      : 'Click below to complete Paystack deposit confirmation.'}
                  </p>
                  <button
                    type="button"
                    disabled={processingGateway}
                    onClick={handlePaystackCheckout}
                    className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 font-bold text-xs transition disabled:opacity-50"
                  >
                    {processingGateway
                      ? 'Connecting to Paystack...'
                      : `Pay ${formatVenueCurrency(createdBooking.depositAmount, currency)} with Paystack`}
                  </button>
                </div>
              )}

              {/* MPESA STK PUSH PANEL */}
              {paymentMode === 'MPESA' && (() => {
                const check = normalizeKenyanMpesaPhone(mpesaPhone || customerPhone);
                return (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                    <div className="flex items-center gap-2">
                      <PaymentGatewayLogo
                        gatewayId="MPESA"
                        paymentSettings={paymentSettings}
                        platformPaymentLogos={platformPaymentLogos}
                        size="md"
                      />
                      <span className="font-bold text-white">M-Pesa Express STK Push</span>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-white block mb-1">
                        M-Pesa Handset Number (Kenya)
                      </label>
                      <input
                        type="tel"
                        value={mpesaPhone || customerPhone}
                        onChange={(e) => setMpesaPhone(e.target.value)}
                        placeholder="e.g. 0712 345 678 or +254712345678"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
                      />
                      {(mpesaPhone || customerPhone) && (
                        <span
                          className={`text-[11px] font-mono block mt-1 ${
                            check.isValid ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {check.isValid ? `✓ Ready for STK Push: ${check.display}` : check.error}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={processingGateway}
                      onClick={handleMpesaStkPush}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition disabled:opacity-50"
                    >
                      {processingGateway
                        ? 'Sending STK Push...'
                        : `Send M-Pesa Prompt (${formatVenueCurrency(createdBooking.depositAmount, currency)})`}
                    </button>
                  </div>
                );
              })()}

              {/* STRIPE PANEL */}
              {paymentMode === 'STRIPE' && (
                stripePromise && paymentSettings.stripe.isConfigured ? (
                  <Elements stripe={stripePromise}>
                    <StripeCardCheckoutSubForm
                      booking={createdBooking}
                      currency={currency}
                      onSettled={(updated) => setCreatedBooking(updated)}
                    />
                  </Elements>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <PaymentGatewayLogo
                          gatewayId="STRIPE"
                          paymentSettings={paymentSettings}
                          platformPaymentLogos={platformPaymentLogos}
                          size="md"
                        />
                        <p className="font-bold text-white">Card Checkout (Sandbox Preview)</p>
                      </div>
                      <PaymentCardBadges gatewayId="STRIPE" paymentSettings={paymentSettings} size="sm" />
                    </div>
                    <p className="text-slate-400 text-[11px]">
                      Configure live Stripe keys in Venue Admin → Payment Settings for live card charges.
                    </p>
                    <button
                      type="button"
                      disabled={processingGateway}
                      onClick={() => handleInstantConfirm('STRIPE_SIM')}
                      className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 font-bold text-xs transition disabled:opacity-50"
                    >
                      {processingGateway
                        ? 'Authorizing...'
                        : `Authorize ${formatVenueCurrency(createdBooking.depositAmount, currency)} Card Deposit`}
                    </button>
                  </div>
                )
              )}

              {/* PAYPAL PANEL */}
              {paymentMode === 'PAYPAL' && (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <PaymentGatewayLogo
                      gatewayId="PAYPAL"
                      paymentSettings={paymentSettings}
                      platformPaymentLogos={platformPaymentLogos}
                      size="md"
                    />
                    <div>
                      <p className="font-bold text-white">PayPal International Deposit</p>
                      <p className="text-[11px] text-slate-400">Protected instant checkout with PayPal balance or linked cards.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={processingGateway}
                    onClick={() => handleInstantConfirm('PAYPAL')}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition disabled:opacity-50"
                  >
                    {processingGateway
                      ? 'Confirming PayPal...'
                      : `Pay ${formatVenueCurrency(createdBooking.depositAmount, currency)} with PayPal`}
                  </button>
                </div>
              )}

              {/* CLEAN CLICK-TO-REVEAL PROOF OF PAYMENT PANEL */}
              {paymentMode === 'PROOF_OF_PAYMENT' && (
                <form
                  onSubmit={handleSubmitProofOfPayment}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4"
                >
                  <div className="space-y-2.5">
                    <span className="text-xs font-bold text-white block">
                      Pay directly to account and upload proof of payment
                    </span>

                    {activeDirectChannels.length > 0 ? (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                            Choose Payment Mode
                          </label>
                          <select
                            value={selectedChannelId || ''}
                            onChange={(e) => setSelectedChannelId(e.target.value || null)}
                            className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:border-brand-500"
                          >
                            <option value="">-- Select payment channel to view account details --</option>
                            {activeDirectChannels.map((ch) => (
                              <option key={ch.id} value={ch.id}>
                                {ch.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {selectedDirectChannel ? (
                          <div className="p-3.5 rounded-xl bg-slate-900 border border-brand-500/40 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                              <div className="flex items-center gap-2.5">
                                <DirectChannelLogo channel={selectedDirectChannel} size="md" />
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                    Amount to Send ({selectedDirectChannel.name})
                                  </span>
                                  <span className="text-base font-mono font-extrabold text-emerald-400">
                                    {formatVenueCurrency(createdBooking.depositAmount, currency)}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    String(createdBooking.depositAmount),
                                    `amt-${selectedDirectChannel.id}`
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1"
                              >
                                {copiedKey === `amt-${selectedDirectChannel.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                                )}
                                {copiedKey === `amt-${selectedDirectChannel.id}` ? 'Copied!' : 'Copy Amount'}
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                  Payment Details
                                </span>
                                <span className="text-sm font-mono font-bold text-white block truncate select-all">
                                  {selectedDirectChannel.accountDetails}
                                </span>
                                {selectedDirectChannel.showAccountName && selectedDirectChannel.accountName && (
                                  <span className="text-[11px] text-slate-400 block">
                                    Name: <strong className="text-slate-200">{selectedDirectChannel.accountName}</strong>
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    selectedDirectChannel.accountDetails,
                                    `det-${selectedDirectChannel.id}`
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 shrink-0"
                              >
                                {copiedKey === `det-${selectedDirectChannel.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                                )}
                                {copiedKey === `det-${selectedDirectChannel.id}` ? 'Copied!' : 'Copy Details'}
                              </button>
                            </div>

                            {selectedDirectChannel.instructions && (
                              <p className="text-[11px] text-slate-300 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2">
                                {selectedDirectChannel.instructions}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400">
                            Select a payment option above to view account details &amp; exact deposit amount.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-slate-400 italic">
                        Direct transfer details have not been configured yet.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      Upload Proof of Payment Screenshot * (JPEG, PNG, WebP)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      required
                      onChange={(e) => handleFileToBase64(e, setReceiptBase64)}
                      className="w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      Transaction ID / Payment Reference * <span className="text-[10px] text-slate-400 font-normal">(Duplicate codes are automatically blocked)</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={4}
                      value={transactionReference}
                      onChange={(e) => setTransactionReference(e.target.value)}
                      placeholder="e.g. QJK82L9M1P or Bank Transfer Ref"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={uploadingProof}
                    className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 font-bold text-xs transition disabled:opacity-50"
                  >
                    {uploadingProof ? 'Submitting Receipt...' : 'Submit Proof & Request Confirmation'}
                  </button>
                </form>
              )}

              {/* PAY AT VENUE ($0 DEPOSIT) PANEL */}
              {paymentMode === 'PAY_AT_VENUE' && (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                  <p className="font-bold text-white">Reserve Now — Pay at Venue</p>
                  <p className="text-slate-400 text-[11px]">
                    No upfront payment required. You&apos;ll pay{' '}
                    <strong className="text-white">
                      {formatVenueCurrency(createdBooking.totalAmount, currency)}
                    </strong>{' '}
                    at your appointment.
                  </p>
                  <button
                    type="button"
                    disabled={processingGateway}
                    onClick={() => handleInstantConfirm('PAY_AT_VENUE')}
                    className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 font-bold text-xs transition disabled:opacity-50"
                  >
                    {processingGateway ? 'Confirming Slot...' : 'Confirm Appointment'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* FINAL CONFIRMATION STATE */}
          {step === 4 && createdBooking && isBookingFinalized && (
            <div className="text-center space-y-4 py-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-white">
                  {createdBooking.status === 'CONFIRMED'
                    ? 'Appointment Confirmed!'
                    : 'Proof Submitted for Review!'}
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  Booking Reference:{' '}
                  <strong className="text-emerald-400 font-mono">{createdBooking.referenceCode}</strong>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-left text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Service:</span>
                  <span className="text-white font-semibold">{createdBooking.service.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{providerLabel}:</span>
                  <span className="text-white">{createdBooking.staff.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Date &amp; Time:</span>
                  <span className="text-white font-mono">
                    {createdBooking.date} • {createdBooking.startTime}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-800">
                  <span className="text-slate-400">Balance Due at Venue:</span>
                  <span className="text-amber-400 font-mono font-bold">
                    {formatVenueCurrency(createdBooking.remainingBalance, currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <a
                  href={`${API_BASE}/bookings/${createdBooking.id}/ics`}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Add to Calendar (.ics)
                </a>
                {showWhatsApp && (
                  <a
                    href={waConfirmUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Message Venue
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
