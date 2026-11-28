"use client";

import { Check, Sparkles } from "lucide-react";
import { cn, money } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { HIGHLIGHTS, type Plan } from "./types";

type Props = {
  plans: Plan[];
  featureLabels: Record<string, string>;
  cycle: "monthly" | "yearly";
  /** The package the business is on (billing page). */
  current?: string | null;
  selected?: string | null;
  onChoose: (plan: Plan) => void;
  action: (plan: Plan) => string;
  compact?: boolean;
};

/** The five packages side by side; the recommended one stands out as "Most popular". */
export function PlanCards({ plans, featureLabels, cycle, current, selected, onChoose, action, compact }: Props) {
  const t = useT();
  const users = (n: number | null) => (n === null ? t("Unlimited users") : n === 1 ? t("1 user") : t("{n} users", { n: n.toLocaleString() }));
  const branches = (n: number | null) => (n === null ? t("Unlimited branches") : n === 1 ? t("1 branch") : t("{n} branches", { n: n.toLocaleString() }));
  const products = (n: number | null) => (n === null ? t("Unlimited products") : t("{n} products", { n: n.toLocaleString() }));

  return (
    <div className={cn("grid gap-4", compact ? "sm:grid-cols-2 xl:grid-cols-5" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5")}>
      {plans.map((plan) => {
        const price = cycle === "yearly" ? plan.price_yearly : plan.price_monthly;
        const everything = plan.features.length >= Object.keys(featureLabels).length;
        const shown = HIGHLIGHTS.filter((f) => plan.features.includes(f));
        const isSelected = selected === plan.code;
        return (
          <div
            key={plan.code}
            className={cn(
              "relative flex flex-col rounded-2xl border bg-white p-5 shadow-sm transition dark:bg-ink-900",
              plan.recommended ? "border-brand-500 ring-2 ring-brand-500/30 lg:-mt-2 lg:mb-2" : "border-ink-100 dark:border-ink-700",
              isSelected && "ring-2 ring-saffron-300",
            )}
          >
            {plan.recommended && (
              <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white shadow">
                <Sparkles className="size-3.5" /> {t("Most popular")}
              </span>
            )}
            <h3 className="text-lg font-bold text-ink-900 dark:text-white">{plan.name}</h3>
            {current === plan.code && <span className="mt-1 w-fit rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{t("Your package")}</span>}
            {!compact && plan.description && <p className="mt-1 min-h-10 text-sm text-ink-600 dark:text-ink-300">{plan.description}</p>}
            <div className="mt-4">
              <span className="text-3xl font-extrabold tracking-tight text-ink-900 dark:text-white">{money(price)}</span>
              <span className="block text-sm text-ink-600 dark:text-ink-300">{plan.currency} / {cycle === "yearly" ? t("year") : t("month")}</span>
              {cycle === "yearly" && <p className="text-xs font-medium text-brand-700">{t("2 months free")}</p>}
            </div>

            <ul className="mt-4 space-y-1.5 text-sm text-ink-700 dark:text-ink-200">
              <li className="font-medium">{users(plan.limits.users)} · {branches(plan.limits.branches)}</li>
              <li>{products(plan.limits.products)} · {t("{n} SMS / month", { n: plan.limits.sms_per_month === null ? "∞" : plan.limits.sms_per_month.toLocaleString() })}</li>
              {(everything ? [t("Everything in PatoPro")] : shown.map((f) => featureLabels[f] ?? f)).slice(0, compact ? 4 : 7).map((label) => (
                <li key={label} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {label}</li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => onChoose(plan)}
              className={cn(
                "mt-5 w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition",
                plan.recommended || isSelected ? "bg-brand-600 text-white hover:bg-brand-700" : "border border-ink-200 text-ink-800 hover:bg-ink-50 dark:border-ink-600 dark:text-ink-100 dark:hover:bg-ink-800",
              )}
            >
              {action(plan)}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function CycleSwitch({ cycle, onChange }: { cycle: "monthly" | "yearly"; onChange: (c: "monthly" | "yearly") => void }) {
  const t = useT();
  return (
    <div className="inline-flex rounded-full border border-ink-200 bg-white p-1 text-sm dark:border-ink-700 dark:bg-ink-900">
      {(["monthly", "yearly"] as const).map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} className={cn("rounded-full px-4 py-1.5 font-medium", cycle === c ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "text-ink-600 dark:text-ink-300")}>
          {c === "monthly" ? t("Monthly") : t("Yearly · 2 months free")}
        </button>
      ))}
    </div>
  );
}
