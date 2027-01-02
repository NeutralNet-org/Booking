import React, { useState, useEffect } from 'react';
import { CreditCard, Smartphone, Upload, Calendar } from 'lucide-react';
import {
  BookingGatewayId,
  PlatformPaymentLogos,
  VenuePaymentSettings,
  resolveDirectChannelLogo,
  resolvePaymentGatewayBadges,
  resolvePaymentGatewayLogo,
  DirectTransferChannel,
} from '../../shared/paymentConfig';

interface GatewayLogoProps {
  gatewayId: BookingGatewayId;
  paymentSettings?: VenuePaymentSettings | null;
  platformPaymentLogos?: PlatformPaymentLogos | null;
  size?: 'sm' | 'md';
  alt?: string;
}

const GATEWAY_LABELS: Record<BookingGatewayId, string> = {
  PAYSTACK: 'Paystack',
  MPESA: 'M-Pesa',
  STRIPE: 'Stripe',
  PAYPAL: 'PayPal',
  PROOF_OF_PAYMENT: 'Direct Transfer',
  PAY_AT_VENUE: 'Pay at Venue',
};

export const PaymentGatewayLogo: React.FC<GatewayLogoProps> = ({
  gatewayId,
  paymentSettings,
  platformPaymentLogos,
  size = 'sm',
  alt,
}) => {
  const src = resolvePaymentGatewayLogo(gatewayId, paymentSettings, platformPaymentLogos);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const boxClass =
    size === 'md'
      ? 'h-8 px-2.5 rounded-lg bg-white border border-slate-200/70 inline-flex items-center justify-center shrink-0 shadow-sm'
      : 'h-6 px-1.5 rounded-md bg-white border border-slate-200/70 inline-flex items-center justify-center shrink-0 shadow-sm';
  const imgClass = size === 'md' ? 'h-5 max-w-[92px] object-contain' : 'h-3.5 max-w-[60px] object-contain';

  if (!src || failed) {
    const iconClass = size === 'md' ? 'w-4 h-4 text-slate-700' : 'w-3.5 h-3.5 text-slate-700';
    return (
      <span className={boxClass} aria-label={alt || GATEWAY_LABELS[gatewayId]}>
        {gatewayId === 'MPESA' ? (
          <Smartphone className={iconClass} />
        ) : gatewayId === 'PROOF_OF_PAYMENT' ? (
          <Upload className={iconClass} />
        ) : gatewayId === 'PAY_AT_VENUE' ? (
          <Calendar className={iconClass} />
        ) : (
          <CreditCard className={iconClass} />
        )}
      </span>
    );
  }

  return (
    <span className={boxClass}>
      <img
        src={src}
        alt={alt || GATEWAY_LABELS[gatewayId]}
        loading="lazy"
        onError={() => setFailed(true)}
        className={imgClass}
      />
    </span>
  );
};

interface CardBadgesProps {
  gatewayId: BookingGatewayId;
  paymentSettings?: VenuePaymentSettings | null;
  size?: 'xs' | 'sm';
}

export const PaymentCardBadges: React.FC<CardBadgesProps> = ({
  gatewayId,
  paymentSettings,
  size = 'xs',
}) => {
  const badges = resolvePaymentGatewayBadges(gatewayId, paymentSettings);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  if (badges.length === 0) return null;

  const hClass = size === 'sm' ? 'h-5' : 'h-4';

  return (
    <span className="inline-flex items-center gap-1 flex-wrap">
      {badges.map((url, idx) =>
        failedUrls[url] ? null : (
          <img
            key={`${url}-${idx}`}
            src={url}
            alt="Accepted card network"
            loading="lazy"
            onError={() => setFailedUrls((prev) => ({ ...prev, [url]: true }))}
            className={`${hClass} w-auto object-contain rounded-[3px] shadow-sm`}
          />
        )
      )}
    </span>
  );
};

export const DirectChannelLogo: React.FC<{
  channel: Pick<DirectTransferChannel, 'id' | 'name' | 'logoUrl'>;
  size?: 'sm' | 'md';
}> = ({ channel, size = 'sm' }) => {
  const src = resolveDirectChannelLogo(channel);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span className="h-6 w-6 rounded-md bg-white/95 inline-flex items-center justify-center shrink-0">
        <Upload className="w-3.5 h-3.5 text-slate-700" />
      </span>
    );
  }

  return (
    <span
      className={`${
        size === 'md' ? 'h-7 px-2' : 'h-6 px-1.5'
      } rounded-md bg-white border border-slate-200/70 inline-flex items-center justify-center shrink-0 shadow-sm`}
    >
      <img
        src={src}
        alt={channel.name}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${size === 'md' ? 'h-4 max-w-[68px]' : 'h-3.5 max-w-[52px]'} object-contain`}
      />
    </span>
  );
};
