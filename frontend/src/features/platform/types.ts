/** The PatoPro platform (patopro.shezoni.com): packages, the business's subscription and payments. */

export type PlanLimits = { users: number | null; branches: number | null; products: number | null; sms_per_month: number | null };

export type Plan = {
  code: string;
  name: string;
  description: string | null;
  price_monthly: number;
  price_yearly: number;
  currency: string;
  trial_days: number;
  recommended: boolean;
  features: string[];
  limits: PlanLimits;
};

export type PlansData = { plans: Plan[]; features: Record<string, string>; limits: Record<string, string>; trial_days: number };

export type SubscriptionState = "trial" | "active" | "grace" | "read_only" | "suspended" | "archived";

export type BusinessInfo = {
  mode: "platform" | "single";
  slug: string | null;
  name: string;
  state: SubscriptionState;
  state_label: string;
  can_write: boolean;
  served_until: string | null;
  days_left: number | null;
  plan: { code: string | null; name: string; features: string[]; limits: PlanLimits };
};

export type PaymentInfo = {
  number: string;
  plan: string | null;
  billing_cycle: "monthly" | "yearly";
  months: number;
  amount: number;
  currency: string;
  gateway: string;
  method: string | null;
  phone: string | null;
  status: "pending" | "completed" | "failed" | "expired";
  failure_reason: string | null;
  paid_at: string | null;
  period_from: string | null;
  period_to: string | null;
  created_at: string | null;
};

export type Gateway = { key: string; label: string; default: boolean; methods: { code: string; label: string }[] };

export type BillingData = {
  business: BusinessInfo;
  billing_cycle: "monthly" | "yearly";
  next_period_starts: string;
  plans: Plan[];
  gateways: Gateway[];
  phone: string | null;
  payments: PaymentInfo[];
};

/** The features shown on a package card, in this order (the rest are counted). */
export const HIGHLIGHTS = ["pos", "stock", "credit", "purchases", "online_shop", "voice", "orders", "online_payments", "transfers", "accounting", "payroll", "ai"];
