"use client";

import { AlertTriangle, Clock, Lock } from "lucide-react";
import Link from "@/components/ui/Link";
import { useApi } from "@/lib/hooks";
import { date } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import type { ApiResponse } from "@/lib/api";
import type { BusinessInfo } from "./types";

/**
 * On the platform: how long the trial or package lasts, and what happens when it ends.
 * Shown in the last week of a period, during grace, and while read-only.
 */
export function SubscriptionBanner() {
  const t = useT();
  const { can } = useAuth();
  const { data } = useApi<ApiResponse<BusinessInfo>>("business");
  const b = data?.data;
  if (!b || b.mode !== "platform") return null;

  const canPay = can(["settings.view"]);
  const pay = canPay && (
    <Link href="/admin/billing" className="shrink-0 rounded-lg bg-white/90 px-3 py-1.5 text-sm font-semibold text-ink-900 hover:bg-white">
      {t("Pay now")}
    </Link>
  );

  if (b.state === "read_only") {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-ember-600 px-4 py-3 text-white">
        <Lock className="size-5 shrink-0" />
        <p className="flex-1 text-sm">{t("Your package has ended. You can view and export your records, but not sell or make changes. Pay to continue — your data is safe.")}</p>
        {pay}
      </div>
    );
  }
  if (b.state === "grace") {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-saffron-300 px-4 py-3 text-ink-900">
        <AlertTriangle className="size-5 shrink-0" />
        <p className="flex-1 text-sm">{t("Your package ended on {date}. Pay soon: in a few days the system becomes view-only.", { date: date(b.served_until) })}</p>
        {pay}
      </div>
    );
  }
  if ((b.state === "trial" || b.state === "active") && b.days_left !== null && b.days_left <= 7) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-ink-900 px-4 py-3 text-white dark:bg-ink-800">
        <Clock className="size-5 shrink-0 text-saffron-300" />
        <p className="flex-1 text-sm">
          {b.state === "trial"
            ? t("Free trial: {days} day(s) left (until {date}).", { days: b.days_left, date: date(b.served_until) })
            : t("Your {plan} package ends in {days} day(s), on {date}.", { plan: b.plan.name, days: b.days_left, date: date(b.served_until) })}
        </p>
        {pay}
      </div>
    );
  }
  return null;
}
