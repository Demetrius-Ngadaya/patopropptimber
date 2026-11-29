"use client";

import { AlertTriangle, Clock, CreditCard } from "lucide-react";
import Link from "@/components/ui/Link";
import { EmptyState, PageHeader, Panel, SkeletonPage, Stat, StatusBadge } from "@/components/ui";
import { dateTime, money } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useConsole, type ConsoleBusiness, type ConsolePayment, type Envelope } from "@/lib/console";
import { DaysLeft, StateBadge } from "./shared";

type DashboardData = {
  businesses: { total: number; by_state: Record<string, number>; by_plan: Record<string, number>; new_7_days: number; new_30_days: number };
  money: { this_month: number; last_month: number; all_time: number; monthly_recurring: number; pending: number; currency: string };
  trials_ending: ConsoleBusiness[];
  overdue: ConsoleBusiness[];
  setup_problems: ConsoleBusiness[];
  recent_businesses: ConsoleBusiness[];
  recent_payments: ConsolePayment[];
};

function BusinessRows({ rows, empty }: { rows: ConsoleBusiness[]; empty: string }) {
  const t = useT();
  if (!rows.length) return <p className="px-4 py-6 text-center text-sm text-ink-500">{t(empty)}</p>;
  return (
    <ul className="divide-y divide-ink-100">
      {rows.map((b) => (
        <li key={b.id}>
          <Link href={`/console/businesses/${b.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ink-50">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink-900">{b.name}</p>
              <p className="truncate text-xs text-ink-500">/{b.slug} · {b.plan?.name ?? "—"}</p>
            </div>
            <div className="text-right text-xs">
              <StateBadge business={b} />
              <p className="mt-0.5"><DaysLeft days={b.days_left} /></p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ConsoleDashboard() {
  const t = useT();
  const { data, isLoading } = useConsole<Envelope<DashboardData>>("dashboard");
  const d = data?.data;
  if (isLoading || !d) return <SkeletonPage label={t("Loading the dashboard…")} />;

  const s = d.businesses.by_state;
  return (
    <>
      <PageHeader title={t("Dashboard")} description={t("How the platform is doing today.")} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Businesses")} value={d.businesses.total} sub={t("{n} new this week", { n: d.businesses.new_7_days })} />
        <Stat label={t("Paying now")} value={s.active ?? 0} tone="brand" sub={t("{n} on trial", { n: s.trial ?? 0 })} />
        <Stat label={t("Received this month")} value={money(d.money.this_month, d.money.currency)} tone="brand" sub={t("Last month: {amount}", { amount: money(d.money.last_month, d.money.currency) })} />
        <Stat label={t("Monthly recurring")} value={money(d.money.monthly_recurring, d.money.currency)} sub={t("From businesses paying now")} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Payment overdue")} value={s.grace ?? 0} tone={(s.grace ?? 0) > 0 ? "saffron" : "default"} />
        <Stat label={t("Read only")} value={s.read_only ?? 0} tone={(s.read_only ?? 0) > 0 ? "ember" : "default"} />
        <Stat label={t("Suspended")} value={s.suspended ?? 0} />
        <Stat label={t("Payments waiting")} value={d.money.pending} sub={t("All time: {amount}", { amount: money(d.money.all_time, d.money.currency) })} />
      </div>

      {d.setup_problems.length > 0 && (
        <Panel title={<span className="flex items-center gap-2 text-ember-700"><AlertTriangle className="size-4" />{t("Businesses whose setup did not finish")}</span>} padded={false}>
          <BusinessRows rows={d.setup_problems} empty="" />
        </Panel>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><Clock className="size-4 text-sky-600" />{t("Trials ending within 7 days")}</span>} padded={false}>
          <BusinessRows rows={d.trials_ending} empty="No trial ends this week." />
        </Panel>
        <Panel title={<span className="flex items-center gap-2"><AlertTriangle className="size-4 text-saffron-600" />{t("Payment overdue")}</span>} padded={false}>
          <BusinessRows rows={d.overdue} empty="Nobody is overdue." />
        </Panel>
        <Panel title={t("Newest businesses")} padded={false} actions={<Link href="/console/businesses" className="text-sm font-medium text-brand-700">{t("All businesses")}</Link>}>
          <BusinessRows rows={d.recent_businesses} empty="No businesses yet." />
        </Panel>
        <Panel title={<span className="flex items-center gap-2"><CreditCard className="size-4 text-brand-600" />{t("Latest payments")}</span>} padded={false}
          actions={<Link href="/console/payments" className="text-sm font-medium text-brand-700">{t("All payments")}</Link>}>
          {d.recent_payments.length === 0 ? (
            <EmptyState title={t("No payments yet")} />
          ) : (
            <ul className="divide-y divide-ink-100">
              {d.recent_payments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink-900">{p.business?.name ?? "—"}</p>
                    <p className="truncate text-xs text-ink-500">{p.number} · {p.plan} · {dateTime(p.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p className="num text-sm font-semibold">{money(p.amount, p.currency)}</p>
                    <StatusBadge status={p.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {Object.keys(d.businesses.by_plan).length > 0 && (
        <Panel title={t("Businesses by package")}>
          <div className="flex flex-wrap gap-3">
            {Object.entries(d.businesses.by_plan).map(([plan, n]) => (
              <div key={plan} className="rounded-lg bg-ink-50 px-3 py-2 text-sm"><span className="font-semibold">{n}</span> <span className="text-ink-600">{plan}</span></div>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
