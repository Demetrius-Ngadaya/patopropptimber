"use client";

import { Badge } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { BusinessState, ConsoleBusiness } from "@/lib/console";

const stateTone: Record<BusinessState, "green" | "blue" | "saffron" | "red" | "neutral" | "navy"> = {
  trial: "blue",
  active: "green",
  grace: "saffron",
  read_only: "red",
  suspended: "navy",
  archived: "neutral",
};

export const STATES: Array<{ value: BusinessState; label: string }> = [
  { value: "trial", label: "Trial" },
  { value: "active", label: "Active" },
  { value: "grace", label: "Payment overdue" },
  { value: "read_only", label: "Read only" },
  { value: "suspended", label: "Suspended" },
  { value: "archived", label: "Archived" },
];

export function StateBadge({ business }: { business: Pick<ConsoleBusiness, "state" | "state_label" | "setup"> }) {
  const t = useT();
  if (business.setup !== "ready") {
    return <Badge tone={business.setup === "failed" ? "red" : "saffron"}>{business.setup === "failed" ? t("Setup failed") : t("Setting up")}</Badge>;
  }
  return <Badge tone={stateTone[business.state]}>{business.state_label}</Badge>;
}

/** "in 5 days" / "3 days ago" for the end of a period. */
export function DaysLeft({ days }: { days: number | null }) {
  const t = useT();
  if (days === null) return <span className="text-ink-400">—</span>;
  if (days > 0) return <span className={days <= 3 ? "text-saffron-700" : "text-ink-600"}>{t("{n} days left", { n: days })}</span>;
  if (days === 0) return <span className="text-saffron-700">{t("Ends today")}</span>;
  return <span className="text-ember-600">{t("Ended {n} days ago", { n: -days })}</span>;
}

/** Plain words for what happened in the Console's activity log. */
export const ACTIONS: Record<string, string> = {
  login: "Signed in",
  "login.failed": "Failed sign-in",
  "login.code_failed": "Too many wrong codes",
  "admin.create": "Added a Console user",
  "admin.update": "Changed a Console user",
  "admin.password": "Changed a password",
  "business.update": "Changed business details",
  "business.extend": "Gave free days",
  "business.plan": "Changed package",
  "business.suspend": "Suspended",
  "business.resume": "Resumed",
  "business.payment": "Recorded a payment",
  "business.setup": "Retried setup",
  "business.message": "Sent a message",
  "business.features": "Changed features",
  "business.enter": "Opened the business",
  "business.inside": "Made a change inside the business",
  "payment.check": "Checked a payment",
  "plan.create": "Added a package",
  "plan.update": "Changed a package",
  "settings.billing": "Changed payment settings",
  "error.resolve": "Marked an error as solved",
  "error.reopen": "Opened an error again",
};

export function actionLabel(action: string, t: (s: string) => string): string {
  return ACTIONS[action] ? t(ACTIONS[action]) : action;
}
