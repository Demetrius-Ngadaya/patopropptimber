"use client";

import { useState } from "react";
import { AlertOctagon, CalendarPlus, CreditCard, ExternalLink, Eye, LogIn, MessageSquare, Package, Pause, Pencil, Play, RotateCw, Wrench } from "lucide-react";
import Link from "@/components/ui/Link";
import { Badge, Button, ButtonLink, Checkbox, ConfirmDialog, DescriptionList, ErrorState, Field, Input, Modal, PageHeader, Panel, Select, SkeletonPage, Stat, StatusBadge, Textarea } from "@/components/ui";
import { date, dateTime, money } from "@/lib/format";
import { fieldErrors, useAction } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { consoleApi, useConsole, type AuditEntry, type ConsoleBusiness, type ConsolePayment, type ConsolePlan, type Envelope } from "@/lib/console";
import { DaysLeft, StateBadge, actionLabel } from "./shared";
import { useConsoleAdmin } from "./Shell";

type FeatureRow = { key: string; label: string; in_package: boolean; override: "add" | "remove" | null; on: boolean };

type Detail = {
  business: ConsoleBusiness;
  features: FeatureRow[];
  usage: { users: number; branches: number; products: number; sales_30_days: number; sales_total_30_days: number; last_sale_at: string | null } | null;
  limits: Record<string, number | null>;
  payments: ConsolePayment[];
  activity: AuditEntry[];
};

type Dialog = null | "extend" | "plan" | "pay" | "suspend" | "resume" | "message" | "edit" | "enter";

const INVALIDATE = [["console"]];

export function ConsoleBusinessDetail({ id }: { id: string }) {
  const t = useT();
  const { data, isLoading, error, refetch } = useConsole<Envelope<Detail>>(`businesses/${id}`);
  const plans = useConsole<Envelope<{ plans: ConsolePlan[] }>>("plans").data?.data.plans ?? [];
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);

  const setup = useAction(() => consoleApi.post<Envelope<ConsoleBusiness>>(`businesses/${id}/setup`), { invalidate: INVALIDATE });
  const resume = useAction(() => consoleApi.post(`businesses/${id}/resume`), { invalidate: INVALIDATE, onSuccess: close });
  const suspend = useAction((reason: string) => consoleApi.post(`businesses/${id}/suspend`, { reason }), { invalidate: INVALIDATE, onSuccess: close });

  if (error) return <ErrorState message={error.message} onRetry={() => refetch()} />;
  if (isLoading || !data) return <SkeletonPage label={t("Loading the business…")} />;
  const { business: b, usage, limits, payments, activity, features } = data.data;
  const limit = (key: string) => (limits[key] === null || limits[key] === undefined ? t("no limit") : String(limits[key]));

  return (
    <>
      <PageHeader
        title={b.name}
        description={<span className="flex flex-wrap items-center gap-2"><StateBadge business={b} /><a href={b.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">{b.url.replace(/^https?:\/\//, "")}<ExternalLink className="size-3.5" /></a></span>}
        back={<Link href="/console/businesses" className="text-sm text-ink-500 hover:text-ink-800">← {t("Businesses")}</Link>}
        actions={
          <div className="flex flex-wrap gap-2">
            {b.setup === "ready" && <Button size="sm" variant="saffron" icon={<LogIn className="size-4" />} onClick={() => setDialog("enter")}>{t("Open business")}</Button>}
            <Button size="sm" icon={<CreditCard className="size-4" />} onClick={() => setDialog("pay")}>{t("Record payment")}</Button>
            <Button size="sm" variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => setDialog("extend")}>{t("Give free days")}</Button>
            <ButtonLink size="sm" variant="secondary" icon={<AlertOctagon className="size-4" />} href={`/console/errors?business=${b.id}`}>{t("Errors")}</ButtonLink>
            <Button size="sm" variant="secondary" icon={<Package className="size-4" />} onClick={() => setDialog("plan")}>{t("Change package")}</Button>
            <Button size="sm" variant="secondary" icon={<MessageSquare className="size-4" />} onClick={() => setDialog("message")}>{t("Message owner")}</Button>
            {b.suspended_at
              ? <Button size="sm" variant="secondary" icon={<Play className="size-4" />} onClick={() => setDialog("resume")}>{t("Resume")}</Button>
              : <Button size="sm" variant="danger" icon={<Pause className="size-4" />} onClick={() => setDialog("suspend")}>{t("Suspend")}</Button>}
          </div>
        }
      />

      {b.setup !== "ready" && (
        <div className="rounded-xl bg-ember-50 p-4 text-sm text-ember-800 ring-1 ring-ember-100">
          <p className="font-semibold">{b.setup === "failed" ? t("Setup failed") : t("Setup has not finished")} · {t("{n} tries", { n: b.setup_attempts })}</p>
          {b.setup_error && <p className="mt-1 break-words font-mono text-xs">{b.setup_error}</p>}
          <Button size="sm" className="mt-3" icon={<RotateCw className="size-4" />} loading={setup.isPending} onClick={() => setup.mutate(undefined)}>{t("Try the setup again")}</Button>
        </div>
      )}
      {b.suspended_at && (
        <div className="rounded-xl bg-night-800 p-4 text-sm text-white">
          {t("Suspended on {date}", { date: dateTime(b.suspended_at) })}{b.suspended_reason ? ` · ${b.suspended_reason}` : ""}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Package")} value={b.plan?.name ?? "—"} sub={b.billing_cycle === "yearly" ? t("Yearly") : t("Monthly")} />
        <Stat label={t("Runs until")} value={date(b.served_until)} sub={<DaysLeft days={b.days_left} />} />
        <Stat label={t("Sales, last 30 days")} value={usage ? usage.sales_30_days : "—"} sub={usage ? money(usage.sales_total_30_days, "TZS") : undefined} />
        <Stat label={t("Last sale")} value={usage?.last_sale_at ? date(usage.last_sale_at) : "—"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={t("Details")} actions={<Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} onClick={() => setDialog("edit")}>{t("Edit")}</Button>}>
          <DescriptionList items={[
            [t("Owner"), b.owner_name ?? "—"],
            [t("Phone"), b.phone ?? "—"],
            [t("Email"), b.email ?? "—"],
            [t("Address"), `/${b.slug}`],
            [t("Joined"), dateTime(b.created_at)],
            [t("Trial ends"), date(b.trial_ends_at)],
            [t("Paid until"), date(b.paid_until)],
            [t("Came from"), b.source === "signup" ? t("Online sign-up") : t("Added on the server")],
          ]} />
        </Panel>
        <Panel title={t("Use against the package")}>
          {usage ? (
            <DescriptionList items={[
              [t("Staff users"), `${usage.users} / ${limit("users")}`],
              [t("Branches"), `${usage.branches} / ${limit("branches")}`],
              [t("Products"), `${usage.products} / ${limit("products")}`],
              [t("SMS per month"), limit("sms_per_month")],
            ]} />
          ) : <p className="text-sm text-ink-500">{t("Shown once the business is set up.")}</p>}
        </Panel>
      </div>

      <FeaturesPanel key={JSON.stringify(features)} businessId={b.id} features={features} />

      <Panel title={t("Payments")} padded={false}>
        {payments.length === 0 ? <p className="px-4 py-6 text-center text-sm text-ink-500">{t("No payments yet.")}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>
                <th className="px-4 py-2">{t("Number")}</th><th className="px-4 py-2">{t("Package")}</th><th className="px-4 py-2 text-right">{t("Amount")}</th>
                <th className="px-4 py-2">{t("How")}</th><th className="px-4 py-2">{t("Status")}</th><th className="px-4 py-2">{t("Period")}</th><th className="px-4 py-2">{t("Date")}</th>
              </tr></thead>
              <tbody className="divide-y divide-ink-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2 font-mono text-xs">{p.number}</td>
                    <td className="px-4 py-2">{p.plan} {p.billing_cycle === "yearly" ? `(${t("yearly")})` : ""}</td>
                    <td className="num px-4 py-2 text-right">{money(p.amount, p.currency)}</td>
                    <td className="px-4 py-2">{p.gateway === "manual" ? t("By hand") : p.gateway}{p.method ? ` · ${p.method}` : ""}{p.note ? <p className="text-xs text-ink-500">{p.note}</p> : null}</td>
                    <td className="px-4 py-2"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-2 text-xs">{p.period_from ? `${date(p.period_from)} – ${date(p.period_to)}` : "—"}</td>
                    <td className="px-4 py-2 text-xs">{dateTime(p.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title={t("Console activity for this business")} padded={false}>
        {activity.length === 0 ? <p className="px-4 py-6 text-center text-sm text-ink-500">{t("Nothing yet.")}</p> : (
          <ul className="divide-y divide-ink-100 text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 px-4 py-2">
                <span className="font-medium text-ink-900">{actionLabel(a.action, t)}</span>
                <span className="text-ink-500">{a.admin ?? t("Server")}</span>
                {a.details && "note" in a.details && <span className="text-ink-600">“{String(a.details.note)}”</span>}
                {a.details && "reason" in a.details && <span className="text-ink-600">“{String(a.details.reason)}”</span>}
                {a.details && "mode" in a.details && <Badge tone={a.details.mode === "fix" ? "saffron" : "blue"}>{a.details.mode === "fix" ? t("View and fix") : t("View only")}</Badge>}
                {a.details && "path" in a.details && <span className="font-mono text-xs text-ink-600">{String(a.details.method)} {String(a.details.path)}</span>}
                <span className="ml-auto text-xs text-ink-400">{dateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {dialog === "extend" && <ExtendDialog open onClose={close} business={b} />}
      {dialog === "plan" && <PlanDialog open onClose={close} business={b} plans={plans} />}
      {dialog === "pay" && <PayDialog open onClose={close} business={b} plans={plans} />}
      {dialog === "message" && <MessageDialog open onClose={close} business={b} />}
      {dialog === "edit" && <EditDialog open onClose={close} business={b} />}
      {dialog === "enter" && <EnterDialog open onClose={close} business={b} />}
      <ConfirmDialog open={dialog === "suspend"} onClose={close} title={t("Suspend {name}?", { name: b.name })}
        message={t("Nobody at this business can sign in or sell until you resume it. Their records are kept.")}
        confirmLabel={t("Suspend")} requireReason loading={suspend.isPending} onConfirm={(reason) => suspend.mutate(reason)} />
      <ConfirmDialog open={dialog === "resume"} onClose={close} title={t("Resume {name}?", { name: b.name })} tone="primary"
        message={t("The business opens again with its package and dates as they are.")}
        confirmLabel={t("Resume")} loading={resume.isPending} onConfirm={() => resume.mutate(undefined)} />
    </>
  );
}

type DialogProps = { open: boolean; onClose: () => void; business: ConsoleBusiness };

function ExtendDialog({ open, onClose, business }: DialogProps) {
  const t = useT();
  const [days, setDays] = useState("7");
  const [note, setNote] = useState("");
  const save = useAction(() => consoleApi.post(`businesses/${business.id}/extend`, { days: Number(days), note }), { invalidate: INVALIDATE, onSuccess: onClose });
  const errors = fieldErrors(save.error);
  return (
    <Modal open={open} onClose={onClose} title={t("Give free days")} description={business.paid_until ? t("Added to the paid period.") : t("Added to the trial.")}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={save.isPending} disabled={!Number(days) || note.trim().length < 3} onClick={() => save.mutate(undefined)}>{t("Give {n} days", { n: Number(days) || 0 })}</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[3, 7, 14, 30].map((n) => <Button key={n} size="sm" variant={Number(days) === n ? "primary" : "secondary"} onClick={() => setDays(String(n))}>{t("{n} days", { n })}</Button>)}
        </div>
        <Field label={t("Days")} error={errors.days}>{(p) => <Input type="number" {...p} value={days} onChange={(e) => setDays(e.target.value)} />}</Field>
        <Field label={t("Why (kept in the activity log)")} error={errors.note} required>{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("e.g. Asked for more time to try it")} />}</Field>
      </div>
    </Modal>
  );
}

function PlanDialog({ open, onClose, business, plans }: DialogProps & { plans: ConsolePlan[] }) {
  const t = useT();
  const [planId, setPlanId] = useState(String(business.plan?.id ?? ""));
  const [cycle, setCycle] = useState(business.billing_cycle);
  const save = useAction(() => consoleApi.post(`businesses/${business.id}/plan`, { plan_id: Number(planId), billing_cycle: cycle }), { invalidate: INVALIDATE, onSuccess: onClose });
  return (
    <Modal open={open} onClose={onClose} title={t("Change package")} description={t("Changes what the business can use now. The dates stay the same and nothing is charged.")}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={save.isPending} disabled={!planId} onClick={() => save.mutate(undefined)}>{t("Save")}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Package")}>{(p) => <Select {...p} value={planId} onChange={(e) => setPlanId(e.target.value)}>{plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.name}{pl.is_active ? "" : ` (${t("not sold")})`}</option>)}</Select>}</Field>
        <Field label={t("Billing")}>{(p) => <Select {...p} value={cycle} onChange={(e) => setCycle(e.target.value as "monthly" | "yearly")}><option value="monthly">{t("Monthly")}</option><option value="yearly">{t("Yearly")}</option></Select>}</Field>
      </div>
    </Modal>
  );
}

function PayDialog({ open, onClose, business, plans }: DialogProps & { plans: ConsolePlan[] }) {
  const t = useT();
  const [planId, setPlanId] = useState(String(business.plan?.id ?? ""));
  const [cycle, setCycle] = useState<"monthly" | "yearly">(business.billing_cycle);
  const [amount, setAmount] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const plan = plans.find((p) => String(p.id) === planId);
  const price = plan ? (cycle === "yearly" ? plan.price_yearly : plan.price_monthly) : 0;
  const value = amount ?? String(price);
  const save = useAction(() => consoleApi.post(`businesses/${business.id}/payments`, { plan_id: Number(planId), billing_cycle: cycle, amount: Number(value), note }), {
    invalidate: INVALIDATE,
    onSuccess: () => { setAmount(null); setNote(""); onClose(); },
  });
  const errors = fieldErrors(save.error);
  return (
    <Modal open={open} onClose={onClose} title={t("Record a payment")} description={t("For cash, bank or other payments made outside AzamPay. The package is extended at once and the owner gets an SMS receipt.")}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={save.isPending} disabled={!planId || note.trim().length < 3} onClick={() => save.mutate(undefined)}>{t("Record payment")}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Package")}>{(p) => <Select {...p} value={planId} onChange={(e) => { setPlanId(e.target.value); setAmount(null); }}>{plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.name}</option>)}</Select>}</Field>
        <Field label={t("Period")}>{(p) => <Select {...p} value={cycle} onChange={(e) => { setCycle(e.target.value as "monthly" | "yearly"); setAmount(null); }}><option value="monthly">{t("1 month")}</option><option value="yearly">{t("1 year")}</option></Select>}</Field>
        <Field label={t("Amount received (TZS)")} error={errors.amount} hint={t("Package price: {amount}", { amount: money(price, "TZS") })}>{(p) => <Input type="number" {...p} value={value} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label={t("Reference")} error={errors.note} required hint={t("Bank or receipt reference")}>{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} placeholder="CRDB 123456" />}</Field>
      </div>
    </Modal>
  );
}

function MessageDialog({ open, onClose, business }: DialogProps) {
  const t = useT();
  const [message, setMessage] = useState("");
  const send = useAction(() => consoleApi.post(`businesses/${business.id}/message`, { message }), { invalidate: INVALIDATE, onSuccess: () => { setMessage(""); onClose(); } });
  return (
    <Modal open={open} onClose={onClose} title={t("Message the owner")} description={t("Goes by SMS to {phone}, and by email when there is one.", { phone: business.phone ?? "—" })}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={send.isPending} disabled={message.trim().length < 3} onClick={() => send.mutate(undefined)}>{t("Send")}</Button></>}>
      <Field label={t("Message")} hint={t("{n} of 300 characters", { n: message.length })}>{(p) => <Textarea {...p} rows={4} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} />}</Field>
    </Modal>
  );
}

function EditDialog({ open, onClose, business }: DialogProps) {
  const t = useT();
  const [form, setForm] = useState({ name: business.name, owner_name: business.owner_name ?? "", phone: business.phone ?? "", email: business.email ?? "" });
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const save = useAction(() => consoleApi.patch(`businesses/${business.id}`, { ...form, email: form.email || null, owner_name: form.owner_name || null, phone: form.phone || null }), { invalidate: INVALIDATE, onSuccess: onClose });
  const errors = fieldErrors(save.error);
  return (
    <Modal open={open} onClose={onClose} title={t("Edit details")} description={t("The sign-in of the business's own users does not change.")}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={save.isPending} onClick={() => save.mutate(undefined)}>{t("Save")}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Business name")} error={errors.name}>{(p) => <Input {...p} value={form.name} onChange={(e) => set("name", e.target.value)} />}</Field>
        <Field label={t("Owner")} error={errors.owner_name}>{(p) => <Input {...p} value={form.owner_name} onChange={(e) => set("owner_name", e.target.value)} />}</Field>
        <Field label={t("Phone")} error={errors.phone}>{(p) => <Input {...p} value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" />}</Field>
        <Field label={t("Email")} error={errors.email}>{(p) => <Input {...p} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />}</Field>
      </div>
    </Modal>
  );
}

/** Switch features on or off for this business only, on top of its package. */
function FeaturesPanel({ businessId, features }: { businessId: number; features: FeatureRow[] }) {
  const t = useT();
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(features.map((f) => [f.key, f.on])));
  const changed = features.some((f) => on[f.key] !== f.on);
  const add = features.filter((f) => !f.in_package && on[f.key]).map((f) => f.key);
  const remove = features.filter((f) => f.in_package && !on[f.key]).map((f) => f.key);
  const save = useAction(() => consoleApi.post(`businesses/${businessId}/features`, { add, remove }), { invalidate: INVALIDATE });
  const reset = () => setOn(Object.fromEntries(features.map((f) => [f.key, f.in_package])));

  return (
    <Panel title={t("Features for this business")}
      actions={
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={reset} disabled={add.length === 0 && remove.length === 0 && !changed}>{t("Back to the package")}</Button>
          <Button size="sm" loading={save.isPending} disabled={!changed} onClick={() => save.mutate(undefined)}>{t("Save")}</Button>
        </div>
      }>
      <p className="mb-3 text-sm text-ink-600">{t("Switch a feature on or off for this business only. The package stays the same for everyone else.")}</p>
      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => {
          const extra = !f.in_package && on[f.key];
          const taken = f.in_package && !on[f.key];
          return (
            <div key={f.key} className="flex items-center gap-2">
              <Checkbox label={f.label} checked={Boolean(on[f.key])} onChange={() => setOn((o) => ({ ...o, [f.key]: !o[f.key] }))} />
              {extra && <Badge tone="green">{t("added")}</Badge>}
              {taken && <Badge tone="red">{t("removed")}</Badge>}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/** Open the business as SHEZONI support: hidden from the business, recorded in the Console. */
function EnterDialog({ open, onClose, business }: DialogProps) {
  const t = useT();
  const admin = useConsoleAdmin();
  const [mode, setMode] = useState<"view" | "fix">("view");
  const [reason, setReason] = useState("");
  const go = useAction(() => consoleApi.post<Envelope<{ url: string }>>(`businesses/${business.id}/enter`, { mode, reason }), {
    onSuccess: (res) => window.location.assign(res.data.url),
  });
  const errors = fieldErrors(go.error);
  const choice = (value: "view" | "fix", icon: React.ReactNode, title: string, text: string, disabled = false) => (
    <button type="button" disabled={disabled} onClick={() => setMode(value)}
      className={`flex items-start gap-3 rounded-xl p-3 text-left ring-1 ${mode === value ? "bg-brand-50 ring-brand-500" : "ring-ink-200 hover:bg-ink-50"} disabled:cursor-not-allowed disabled:opacity-50`}>
      <span className="mt-0.5 text-brand-700">{icon}</span>
      <span><span className="block font-medium text-ink-900">{title}</span><span className="block text-sm text-ink-600">{text}</span></span>
    </button>
  );
  return (
    <Modal open={open} onClose={onClose} title={t("Open {name}", { name: business.name })}
      description={t("You see the business as its people do. They do not see your visit in their activity log or user list; it is recorded in the Console's activity log.")}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={go.isPending} disabled={reason.trim().length < 3} icon={<LogIn className="size-4" />} onClick={() => go.mutate(undefined)}>{t("Open business")}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {choice("view", <Eye className="size-5" />, t("View only"), t("Look around; nothing can be changed."))}
          {choice("fix", <Wrench className="size-5" />, t("View and fix"), admin.role === "owner" ? t("Changes are allowed and each one is recorded in the Console.") : t("Only a Console owner can make changes."), admin.role !== "owner")}
        </div>
        <Field label={t("Why are you opening it? (kept in the activity log)")} error={errors.reason} required>
          {(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("e.g. The owner says the stock report is wrong")} />}
        </Field>
        <p className="text-xs text-ink-500">{t("The visit ends by itself after 2 hours, or when you press Leave at the top of the business's screen.")}</p>
      </div>
    </Modal>
  );
}
