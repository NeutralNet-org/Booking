export interface DepositRuleConfig {
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
}

export interface ServiceDepositBreakdown {
  fullPrice: number;
  depositAmount: number;
  balanceDueOnArrival: number;
  effectiveRule: 'SERVICE_OVERRIDE' | 'VENUE_PERCENTAGE' | 'VENUE_FIXED';
}

/**
 * Granular Deposit Rule Engine:
 * - Supports per-service deposit override
 * - Supports Venue percentage deposit calculation (e.g., 25% of $200 = $50)
 * - Supports Venue fixed fee deposit calculation (e.g., flat $15 on a $40 haircut, capped at fullPrice)
 */
export function calculateServiceDeposit(
  fullPrice: number,
  venueRule: DepositRuleConfig,
  serviceDepositOverride?: number | null
): ServiceDepositBreakdown {
  const cleanPrice = Math.max(0, Math.round(fullPrice * 100) / 100);

  let rawDeposit = 0;
  let effectiveRule: ServiceDepositBreakdown['effectiveRule'] = 'VENUE_PERCENTAGE';

  if (serviceDepositOverride !== undefined && serviceDepositOverride !== null && serviceDepositOverride > 0) {
    rawDeposit = serviceDepositOverride;
    effectiveRule = 'SERVICE_OVERRIDE';
  } else if (venueRule.depositType === 'FIXED') {
    rawDeposit = venueRule.depositValue;
    effectiveRule = 'VENUE_FIXED';
  } else {
    rawDeposit = (cleanPrice * venueRule.depositValue) / 100;
    effectiveRule = 'VENUE_PERCENTAGE';
  }

  const depositAmount = Math.min(cleanPrice, Math.max(0, Math.round(rawDeposit * 100) / 100));
  const balanceDueOnArrival = Math.max(0, Math.round((cleanPrice - depositAmount) * 100) / 100);

  return {
    fullPrice: cleanPrice,
    depositAmount,
    balanceDueOnArrival,
    effectiveRule,
  };
}
