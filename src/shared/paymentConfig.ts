export type BookingGatewayId =
  | 'PAYSTACK'
  | 'MPESA'
  | 'STRIPE'
  | 'PAYPAL'
  | 'PROOF_OF_PAYMENT'
  | 'PAY_AT_VENUE';

export interface DirectTransferChannel {
  id: string;
  name: string;
  enabled: boolean;
  accountDetails: string;
  accountName?: string;
  showAccountName?: boolean;
  instructions?: string;
  placeholder?: string;
}

export interface VenuePaymentSettings {
  paystack: {
    enabled: boolean;
    testMode: boolean;
    livePublicKey?: string;
    liveSecretKey?: string;
    testPublicKey?: string;
    testSecretKey?: string;
    isConfigured?: boolean;
    publicKey?: string;
  };
  mpesa: {
    enabled: boolean;
    testMode: boolean;
    provider: 'PAYHERO' | 'DARAJA';
    shortcode?: string;
    payheroApiKey?: string;
    payheroUsername?: string;
    payheroChannelId?: string;
    consumerKey?: string;
    consumerSecret?: string;
    passkey?: string;
    isConfigured?: boolean;
  };
  stripe: {
    enabled: boolean;
    testMode: boolean;
    publishableKey?: string;
    secretKey?: string;
    webhookSecret?: string;
    isConfigured?: boolean;
  };
  paypal: {
    enabled: boolean;
    testMode: boolean;
    clientId?: string;
    secret?: string;
    isConfigured?: boolean;
  };
  proofOfPayment: {
    enabled: boolean;
    channels: DirectTransferChannel[];
  };
  payAtVenue: {
    enabled: boolean;
  };
}

export const DEFAULT_DIRECT_CHANNELS: DirectTransferChannel[] = [
  {
    id: 'venmo',
    name: 'Venmo',
    enabled: false,
    accountDetails: '',
    accountName: '',
    showAccountName: true,
    placeholder: 'e.g. @YourStudioHandle',
    instructions: 'Send exact deposit amount to our Venmo handle and attach your confirmation screenshot.',
  },
  {
    id: 'cashapp',
    name: 'CashApp',
    enabled: false,
    accountDetails: '',
    accountName: '',
    showAccountName: true,
    placeholder: 'e.g. $YourStudioTag',
    instructions: 'Send exact deposit to our $cashtag with your Booking Reference in the note.',
  },
  {
    id: 'zelle',
    name: 'Zelle',
    enabled: false,
    accountDetails: '',
    accountName: '',
    showAccountName: true,
    placeholder: 'e.g. bookings@yourstudio.com',
    instructions: 'Send exact deposit via Zelle and upload your confirmation screenshot.',
  },
  {
    id: 'revolut',
    name: 'Revolut',
    enabled: true,
    accountDetails: '',
    accountName: '',
    showAccountName: true,
    placeholder: 'e.g. @yourrevtag',
    instructions: 'Send deposit via Revolut and attach your transfer confirmation screenshot.',
  },
  {
    id: 'skrill',
    name: 'Skrill',
    enabled: false,
    accountDetails: '',
    accountName: '',
    showAccountName: true,
    placeholder: 'e.g. payments@yourstudio.com',
    instructions: 'Send deposit to our Skrill account and upload your receipt.',
  },
  {
    id: 'mpesa_till',
    name: 'M-Pesa Till / Paybill',
    enabled: false,
    accountDetails: '',
    accountName: '',
    showAccountName: true,
    placeholder: 'e.g. Till: 542019 or Paybill: 400200 Acc: Studio',
    instructions: 'Send deposit to our Till/Paybill and upload the confirmation screenshot.',
  },
  {
    id: 'bank_wire',
    name: 'Bank Transfer / Wire',
    enabled: false,
    accountDetails: '',
    accountName: '',
    showAccountName: true,
    placeholder: 'e.g. Sort Code / IBAN / Account Number',
    instructions: 'Include your Booking Reference in the transfer memo and upload receipt.',
  },
];

export function extractVenuePaymentSettings(rawPaymentInstructions?: any): VenuePaymentSettings {
  const raw = rawPaymentInstructions && typeof rawPaymentInstructions === 'object' ? rawPaymentInstructions : {};
  const ps = raw.paymentSettings && typeof raw.paymentSettings === 'object' ? raw.paymentSettings : {};

  // Migrate legacy flat Revolut/Skrill/Wise fields into clean DirectTransferChannel entries
  const savedChannels: DirectTransferChannel[] | null = Array.isArray(ps.proofOfPayment?.channels)
    ? ps.proofOfPayment.channels
    : null;

  const channels: DirectTransferChannel[] = DEFAULT_DIRECT_CHANNELS.map((def) => {
    if (savedChannels) {
      const found = savedChannels.find((c) => c.id === def.id);
      if (found) {
        return { ...def, ...found };
      }
      return def;
    }
    if (def.id === 'revolut' && typeof raw.revolutTag === 'string' && raw.revolutTag.trim()) {
      return { ...def, enabled: true, accountDetails: raw.revolutTag.trim() };
    }
    if (def.id === 'skrill' && typeof raw.skrillEmail === 'string' && raw.skrillEmail.trim()) {
      return { ...def, enabled: true, accountDetails: raw.skrillEmail.trim() };
    }
    if (def.id === 'bank_wire' && typeof raw.wiseAccount === 'string' && raw.wiseAccount.trim()) {
      return { ...def, enabled: true, accountDetails: raw.wiseAccount.trim() };
    }
    return def;
  });

  // Also keep any merchant-created custom channels
  if (savedChannels) {
    for (const custom of savedChannels) {
      if (!channels.some((c) => c.id === custom.id)) {
        channels.push(custom);
      }
    }
  }

  return {
    paystack: {
      enabled: ps.paystack?.enabled ?? false,
      testMode: ps.paystack?.testMode !== false,
      livePublicKey: ps.paystack?.livePublicKey || '',
      liveSecretKey: ps.paystack?.liveSecretKey || '',
      testPublicKey: ps.paystack?.testPublicKey || '',
      testSecretKey: ps.paystack?.testSecretKey || '',
      publicKey: ps.paystack?.publicKey || '',
      isConfigured: ps.paystack?.isConfigured,
    },
    mpesa: {
      enabled: ps.mpesa?.enabled ?? false,
      testMode: ps.mpesa?.testMode !== false,
      provider: ps.mpesa?.provider === 'DARAJA' ? 'DARAJA' : 'PAYHERO',
      shortcode: ps.mpesa?.shortcode || '',
      payheroApiKey: ps.mpesa?.payheroApiKey || '',
      payheroUsername: ps.mpesa?.payheroUsername || '',
      payheroChannelId: ps.mpesa?.payheroChannelId || '',
      consumerKey: ps.mpesa?.consumerKey || '',
      consumerSecret: ps.mpesa?.consumerSecret || '',
      passkey: ps.mpesa?.passkey || '',
      isConfigured: ps.mpesa?.isConfigured,
    },
    stripe: {
      enabled: ps.stripe?.enabled !== false,
      testMode: ps.stripe?.testMode !== false,
      publishableKey: ps.stripe?.publishableKey || '',
      secretKey: ps.stripe?.secretKey || '',
      webhookSecret: ps.stripe?.webhookSecret || '',
      isConfigured: ps.stripe?.isConfigured,
    },
    paypal: {
      enabled: ps.paypal?.enabled ?? false,
      testMode: ps.paypal?.testMode !== false,
      clientId: ps.paypal?.clientId || '',
      secret: ps.paypal?.secret || '',
      isConfigured: ps.paypal?.isConfigured,
    },
    proofOfPayment: {
      enabled: ps.proofOfPayment?.enabled !== false,
      channels,
    },
    payAtVenue: {
      enabled: Boolean(ps.payAtVenue?.enabled),
    },
  };
}

export function getAvailableVenueGateways(
  paymentInstructions?: any,
  depositAmount?: number,
  allowedPaymentGateways?: string[] | null
): BookingGatewayId[] {
  const settings = extractVenuePaymentSettings(paymentInstructions);
  const gateways: BookingGatewayId[] = [];
  const isAllowed = (id: BookingGatewayId) =>
    !Array.isArray(allowedPaymentGateways) ||
    allowedPaymentGateways.length === 0 ||
    allowedPaymentGateways.includes(id);

  if (depositAmount !== undefined && depositAmount <= 0) {
    return ['PAY_AT_VENUE'];
  }

  if (settings.paystack.enabled && isAllowed('PAYSTACK')) gateways.push('PAYSTACK');
  if (settings.mpesa.enabled && isAllowed('MPESA')) gateways.push('MPESA');
  if (settings.stripe.enabled && isAllowed('STRIPE')) gateways.push('STRIPE');
  if (settings.paypal.enabled && isAllowed('PAYPAL')) gateways.push('PAYPAL');
  if (settings.proofOfPayment.enabled && isAllowed('PROOF_OF_PAYMENT')) gateways.push('PROOF_OF_PAYMENT');
  if (settings.payAtVenue.enabled && isAllowed('PAY_AT_VENUE')) gateways.push('PAY_AT_VENUE');

  return gateways.length > 0 ? gateways : ['PROOF_OF_PAYMENT'];
}

export function resolveActiveVenuePaystackSecret(paymentInstructions?: any): {
  secretKey: string;
  publicKey: string;
  isLive: boolean;
} {
  const ps = extractVenuePaymentSettings(paymentInstructions).paystack;
  const isLive = ps.testMode === false;
  if (isLive) {
    return {
      secretKey: (ps.liveSecretKey || '').trim(),
      publicKey: (ps.livePublicKey || '').trim(),
      isLive: true,
    };
  }
  return {
    secretKey: (ps.testSecretKey || '').trim(),
    publicKey: (ps.testPublicKey || '').trim(),
    isLive: false,
  };
}

export function normalizeKenyanMpesaPhone(rawInput: string): {
  isValid: boolean;
  normalized: string;
  display: string;
  error?: string;
} {
  const digits = (rawInput || '').replace(/\D/g, '');
  if (!digits) {
    return { isValid: false, normalized: '', display: '', error: 'Enter a Kenyan M-Pesa number (e.g. 0712345678).' };
  }
  let msisdn = '';
  if (digits.startsWith('254') && digits.length === 12) {
    msisdn = digits;
  } else if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    msisdn = `254${digits.slice(1)}`;
  } else if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    msisdn = `254${digits}`;
  } else {
    return {
      isValid: false,
      normalized: '',
      display: rawInput,
      error: 'Invalid Kenyan M-Pesa number. Use 07XX, 01XX, or +2547XX format.',
    };
  }
  return {
    isValid: true,
    normalized: msisdn,
    display: `+${msisdn}`,
  };
}

/**
 * Strip all private gateway secret keys & SMTP passwords before sending Venue JSON to public visitors
 */
export function sanitizeVenueForPublic<T extends { paymentInstructions?: any; themeConfig?: any }>(venue: T): T {
  if (!venue) return venue;
  const sanitized = { ...venue } as any;

  if (sanitized.themeConfig && typeof sanitized.themeConfig === 'object') {
    const tc = { ...sanitized.themeConfig };
    // Never leak auto-provisioned Venue Admin credentials to public visitors!
    delete tc.initialAdminCredentials;
    if (tc.emailSettings && typeof tc.emailSettings === 'object') {
      tc.emailSettings = {
        enabled: Boolean(tc.emailSettings.enabled),
        fromName: tc.emailSettings.fromName || undefined,
      };
    }
    sanitized.themeConfig = tc;
  }

  if (sanitized.paymentInstructions && typeof sanitized.paymentInstructions === 'object') {
    const pi = { ...sanitized.paymentInstructions };
    const ps = extractVenuePaymentSettings(pi);
    const activePs = resolveActiveVenuePaystackSecret(pi);

    pi.paymentSettings = {
      paystack: {
        enabled: ps.paystack.enabled,
        testMode: ps.paystack.testMode,
        publicKey: activePs.publicKey,
        isConfigured: Boolean(activePs.secretKey),
      },
      mpesa: {
        enabled: ps.mpesa.enabled,
        testMode: ps.mpesa.testMode,
        provider: ps.mpesa.provider,
        shortcode: ps.mpesa.shortcode || '',
        isConfigured: Boolean(
          (ps.mpesa.payheroApiKey && ps.mpesa.payheroApiKey.trim()) ||
            (ps.mpesa.consumerSecret && ps.mpesa.consumerSecret.trim())
        ),
      },
      stripe: {
        enabled: ps.stripe.enabled,
        testMode: ps.stripe.testMode,
        publishableKey: ps.stripe.publishableKey || '',
        isConfigured: Boolean(ps.stripe.secretKey && ps.stripe.secretKey.trim()),
      },
      paypal: {
        enabled: ps.paypal.enabled,
        testMode: ps.paypal.testMode,
        clientId: ps.paypal.clientId || '',
        isConfigured: Boolean(ps.paypal.secret && ps.paypal.secret.trim()),
      },
      proofOfPayment: ps.proofOfPayment,
      payAtVenue: ps.payAtVenue,
    };
    sanitized.paymentInstructions = pi;
  }

  return sanitized as T;
}
