export type YadroBucket = 'earned' | 'purchased' | 'bonus' | 'locked' | 'refundable';

export interface WalletBuckets {
  earned_balance: number;
  purchased_balance: number;
  bonus_balance: number;
  locked_balance: number;
  refundable_balance: number;
}

export interface BucketSpendPlan {
  bonus: number;
  earned: number;
  refundable: number;
  purchased: number;
  total: number;
}

export function classifyYadroBucket(reason: string): YadroBucket {
  if (
    reason === 'welcome_bonus' ||
    reason === 'referral' ||
    reason === 'admin' ||
    reason === 'admin_grant' ||
    reason === 'admin_adjust' ||
    reason === 'combo_bonus'
  ) {
    return 'bonus';
  }
  if (reason === 'payment_credit') return 'purchased';
  if (reason === 'payment_refund') return 'refundable';
  if (reason === 'duel_stake') return 'locked';
  return 'earned';
}

export function computeSpendableTotal(w: WalletBuckets): number {
  return (
    Math.max(0, w.earned_balance) +
    Math.max(0, w.purchased_balance) +
    Math.max(0, w.bonus_balance) +
    Math.max(0, w.refundable_balance)
  );
}

export function computeWalletTotal(w: WalletBuckets): number {
  return computeSpendableTotal(w) + Math.max(0, w.locked_balance);
}

/**
 * Deterministic spend priority matching phase24 apply_wallet_debit_internal():
 * bonus -> earned -> refundable -> purchased. Never touches locked_balance.
 */
export function computeBucketSpendPlan(w: WalletBuckets, amount: number): BucketSpendPlan | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const spendable = computeSpendableTotal(w);
  if (spendable < amount) return null;

  let remaining = Math.floor(amount);
  const bonus = Math.min(Math.max(0, w.bonus_balance), remaining);
  remaining -= bonus;

  const earned = Math.min(Math.max(0, w.earned_balance), remaining);
  remaining -= earned;

  const refundable = Math.min(Math.max(0, w.refundable_balance), remaining);
  remaining -= refundable;

  const purchased = Math.min(Math.max(0, w.purchased_balance), remaining);
  remaining -= purchased;

  if (remaining > 0) return null;
  return { bonus, earned, refundable, purchased, total: bonus + earned + refundable + purchased };
}

export function applyBucketDelta(
  w: WalletBuckets,
  delta: number,
  reason: string
): { next: WalletBuckets; bucket: YadroBucket; spendPlan: BucketSpendPlan | null } {
  const safeDelta = Math.trunc(delta);
  if (safeDelta >= 0) {
    const bucket = classifyYadroBucket(reason);
    const next: WalletBuckets = { ...w };
    if (bucket === 'bonus') next.bonus_balance += safeDelta;
    else if (bucket === 'purchased') next.purchased_balance += safeDelta;
    else if (bucket === 'refundable') next.refundable_balance += safeDelta;
    else if (bucket === 'locked') next.locked_balance += safeDelta;
    else next.earned_balance += safeDelta;
    return { next, bucket, spendPlan: null };
  }

  const absAmount = Math.abs(safeDelta);
  const plan = computeBucketSpendPlan(w, absAmount);
  if (!plan) {
    // Clamp gracefully for legacy demo states without throwing negative buckets
    return {
      next: {
        earned_balance: 0,
        purchased_balance: 0,
        bonus_balance: 0,
        locked_balance: Math.max(0, w.locked_balance),
        refundable_balance: 0
      },
      bucket: 'earned',
      spendPlan: null
    };
  }

  const bucket: YadroBucket =
    plan.bonus >= plan.earned && plan.bonus >= plan.purchased && plan.bonus > 0
      ? 'bonus'
      : plan.purchased > plan.earned
        ? 'purchased'
        : 'earned';

  return {
    next: {
      bonus_balance: w.bonus_balance - plan.bonus,
      earned_balance: w.earned_balance - plan.earned,
      refundable_balance: w.refundable_balance - plan.refundable,
      purchased_balance: w.purchased_balance - plan.purchased,
      locked_balance: Math.max(0, w.locked_balance)
    },
    bucket,
    spendPlan: plan
  };
}

export function computeReconciliation(
  wallets: (WalletBuckets & { balance: number })[],
  ledgerNetSum: number
) {
  let spendable = 0;
  let bucketsSum = 0;
  let locked = 0;
  for (const w of wallets) {
    spendable += Math.max(0, w.balance);
    bucketsSum += computeSpendableTotal(w);
    locked += Math.max(0, w.locked_balance);
  }
  return {
    walletCount: wallets.length,
    spendable,
    locked,
    bucketSumMismatch: spendable - bucketsSum,
    walletLedgerDrift: spendable - ledgerNetSum,
    healthy: spendable === bucketsSum && spendable === ledgerNetSum
  };
}
