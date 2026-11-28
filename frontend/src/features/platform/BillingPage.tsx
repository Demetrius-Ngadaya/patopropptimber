"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crown, Loader2, Smartphone, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError, type ApiResponse } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { cn, date, money } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { Button, ErrorState, Field, Input, PageHeader, Panel, Select, Spinner } from "@/components/ui";
import { CycleSwitch, PlanCards } from "./PlanCards";
import type { BillingData, PaymentInfo, PlansData } from "./types";

const STATE_STYLE: Record<string, string> = {
  trial: "bg-saffron-100 text-ink-900",
  active: "bg-brand-100 text-brand-800",
  grace: "bg-saffron-300 text-ink-900",
  read_only: "bg-ember-100 text-ember-700",
};

/** "255712345678" → "0712 345 678" */
function localPhone(p: string | null): string {
  if (!p) return "";
  const d = p.replace(/\D/g, "");
  return d.startsWith("255") && d.length === 12 ? `0${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}` : p;
}

export function BillingPage() {
  const t = useT();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const billing = useApi<ApiResponse<BillingData>>("platform/billing");
  const plansMeta = useApi<ApiResponse<PlansData>>("platform/plans");
  const data = billing.data?.data;

  const [plan, setPlan] = useState<string | null>(null);
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [gateway, setGateway] = useState<string>("");
  const [method, setMethod] = useState<string>("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<PaymentInfo | null>(null);

  useEffect(() => {
    if (!data) return;
    setPlan((p) => p ?? data.business.plan.code ?? data.plans.find((x) => x.recommended)?.code ?? null);
    setCycle(data.billing_cycle);
    setGateway((g) => g || (data.gateways.find((x) => x.default) ?? data.gateways[0])?.key || "");
    setPhone((p) => p || localPhone(data.phone));
  }, [data]);

  // After the push: ask every few seconds until the payment is settled (about 3 minutes at most).
  useEffect(() => {
    if (!waiting || waiting.status !== "pending") return;
    let tries = 0;
    const timer = setInterval(async () => {
      tries++;
      try {
        const res = await api.get<ApiResponse<PaymentInfo>>(`platform/billing/payments/${waiting.number}`);
        if (res.data.status !== "pending" || tries > 45) {
          setWaiting(res.data);
          if (res.data.status === "completed") {
            toast.success(t("Payment received. Thank you!"));
            void queryClient.invalidateQueries({ queryKey: ["business"] });
            void queryClient.invalidateQueries({ queryKey: ["platform/billing"] });
          }
        }
      } catch { /* try again next time */ }
    }, 4000);
    return () => clearInterval(timer);
  }, [waiting, queryClient, t]);

  const chosen = useMemo(() => data?.plans.find((p) => p.code === plan), [data, plan]);
  const chosenGateway = data?.gateways.find((g) => g.key === gateway);

  if (billing.isLoading) return <Spinner />;
  if (billing.error || !data) return <ErrorState message={billing.error?.message ?? t("Could not load the package.")} />;

  const b = data.business;
  const amount = chosen ? (cycle === "yearly" ? chosen.price_yearly : chosen.price_monthly) : 0;
  const canPay = can(["settings.update"]);

  const pay = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      const res = await api.post<ApiResponse<PaymentInfo>>("platform/billing/pay", { plan: chosen.code, billing_cycle: cycle, gateway, method: method || null, phone });
      toast.success(res.message ?? t("Check your phone and enter your PIN."));
      setWaiting(res.data);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("Package & payment")} description={t("Your PatoPro package, how long it lasts and paying for it.")} />

      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <Crown className="size-8 text-saffron-500" />
          <div className="flex-1">
            <p className="text-sm text-ink-500">{t("Current package")}</p>
            <p className="text-xl font-bold text-ink-900 dark:text-white">{b.plan.name}</p>
          </div>
          <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", STATE_STYLE[b.state] ?? "bg-ink-100 text-ink-700")}>{b.state_label}</span>
          {b.served_until && (
            <div className="text-right">
              <p className="text-sm text-ink-500">{b.state === "trial" ? t("Free trial until") : t("Paid until")}</p>
              <p className="font-semibold text-ink-900 dark:text-white">{date(b.served_until)}{b.days_left !== null && b.days_left >= 0 && <span className="ml-1 text-sm font-normal text-ink-500">({t("{days} day(s) left", { days: b.days_left })})</span>}</p>
            </div>
          )}
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink-900 dark:text-white">{t("Choose a package")}</h2>
        <CycleSwitch cycle={cycle} onChange={setCycle} />
      </div>
      <PlanCards
        plans={data.plans}
        featureLabels={plansMeta.data?.data.features ?? {}}
        cycle={cycle}
        current={b.plan.code}
        selected={plan}
        onChoose={(p) => setPlan(p.code)}
        action={(p) => (p.code === plan ? t("Chosen") : p.code === b.plan.code ? t("Renew") : t("Choose"))}
        compact
      />

      <Panel title={t("Pay by mobile money")}>
        {waiting ? (
          <PaymentProgress payment={waiting} onDone={() => setWaiting(null)} />
        ) : data.gateways.length === 0 ? (
          <p className="text-sm text-ink-600">{t("Online payment is not available at the moment. Please contact SHEZONI to pay.")}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-4">
              {data.gateways.length > 1 && (
                <Field label={t("Pay with")}>
{(p) => (<>
                  <Select {...p} value={gateway} onChange={(e) => { setGateway(e.target.value); setMethod(""); }}>
                    {data.gateways.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
                  </Select>
</>)}
</Field>
              )}
              <Field label={t("Mobile number to pay from")} hint={t("You get a prompt on this phone to enter your PIN.")}>
{(p) => (<>
                <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0712 345 678" />
</>)}
</Field>
              {chosenGateway && chosenGateway.methods.length > 0 && (
                <Field label={t("Network")} hint={t("Leave as it is to use the network of the number.")}>
{(p) => (<>
                  <Select {...p} value={method} onChange={(e) => setMethod(e.target.value)}>
                    <option value="">{t("From the number")}</option>
                    {chosenGateway.methods.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
                  </Select>
</>)}
</Field>
              )}
            </div>
            <div className="rounded-xl bg-ink-50 p-4 text-sm dark:bg-ink-800">
              <dl className="space-y-2">
                <div className="flex justify-between"><dt className="text-ink-500">{t("Package")}</dt><dd className="font-medium">{chosen?.name ?? "—"}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">{t("Period")}</dt><dd className="font-medium">{cycle === "yearly" ? t("12 months") : t("1 month")}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">{t("Starts")}</dt><dd className="font-medium">{date(data.next_period_starts)}</dd></div>
                <div className="flex justify-between border-t border-ink-200 pt-2 text-base dark:border-ink-700"><dt className="font-semibold">{t("To pay")}</dt><dd className="font-bold">{chosen?.currency ?? "TZS"} {money(amount)}</dd></div>
              </dl>
              <Button className="mt-4 w-full" icon={<Smartphone className="size-4" />} loading={busy} disabled={!chosen || !phone || !canPay} onClick={pay}>
                {t("Pay {amount}", { amount: `${chosen?.currency ?? "TZS"} ${money(amount)}` })}
              </Button>
              {!canPay && <p className="mt-2 text-xs text-ink-500">{t("Only users who may change settings can pay.")}</p>}
            </div>
          </div>
        )}
      </Panel>

      <Panel title={t("Payments")}>
        {data.payments.length === 0 ? (
          <p className="text-sm text-ink-500">{t("No payments yet.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-ink-500">
                <tr><th className="py-2 pr-4">{t("Number")}</th><th className="py-2 pr-4">{t("Date")}</th><th className="py-2 pr-4">{t("Package")}</th><th className="py-2 pr-4">{t("Amount")}</th><th className="py-2 pr-4">{t("Status")}</th><th className="py-2">{t("Period")}</th></tr>
              </thead>
              <tbody>
                {data.payments.map((p) => (
                  <tr key={p.number} className="border-t border-ink-100 dark:border-ink-800">
                    <td className="py-2 pr-4 font-mono">{p.number}</td>
                    <td className="py-2 pr-4">{date(p.paid_at ?? p.created_at)}</td>
                    <td className="py-2 pr-4">{p.plan} · {p.billing_cycle === "yearly" ? t("Yearly") : t("Monthly")}</td>
                    <td className="py-2 pr-4">{p.currency} {money(p.amount)}</td>
                    <td className="py-2 pr-4"><PaymentStatus status={p.status} /></td>
                    <td className="py-2">{p.period_from ? `${date(p.period_from)} – ${date(p.period_to)}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function PaymentStatus({ status }: { status: PaymentInfo["status"] }) {
  const t = useT();
  const label = { pending: t("Waiting"), completed: t("Paid"), failed: t("Not paid"), expired: t("Expired") }[status];
  const style = { pending: "bg-saffron-100 text-ink-900", completed: "bg-brand-100 text-brand-800", failed: "bg-ember-100 text-ember-700", expired: "bg-ink-100 text-ink-600" }[status];
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", style)}>{label}</span>;
}

function PaymentProgress({ payment, onDone }: { payment: PaymentInfo; onDone: () => void }) {
  const t = useT();
  if (payment.status === "pending") {
    return (
      <div className="flex flex-col items-center py-6 text-center">
        <Loader2 className="size-10 animate-spin text-brand-600" />
        <p className="mt-3 text-lg font-semibold">{t("Check your phone")}</p>
        <p className="mt-1 max-w-md text-sm text-ink-600 dark:text-ink-300">{t("Enter your PIN on the prompt to pay {amount}. This page updates by itself.", { amount: `${payment.currency} ${money(payment.amount)}` })}</p>
        <p className="mt-2 font-mono text-xs text-ink-500">{payment.number}</p>
      </div>
    );
  }
  const ok = payment.status === "completed";
  return (
    <div className="flex flex-col items-center py-6 text-center">
      {ok ? <CheckCircle2 className="size-12 text-brand-600" /> : <XCircle className="size-12 text-ember-600" />}
      <p className="mt-3 text-lg font-semibold">{ok ? t("Payment received") : t("The payment did not go through")}</p>
      <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">
        {ok ? t("Your package is paid until {date}.", { date: date(payment.period_to) }) : (payment.failure_reason ?? t("Please try again."))}
      </p>
      <Button variant="secondary" className="mt-4" onClick={onDone}>{ok ? t("Done") : t("Try again")}</Button>
    </div>
  );
}
