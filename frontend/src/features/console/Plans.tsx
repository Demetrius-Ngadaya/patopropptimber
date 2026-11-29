"use client";

import { useState } from "react";
import { Pencil, Plus, Star } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Modal, PageHeader, Panel, SkeletonPage, Switch, Textarea } from "@/components/ui";
import { money } from "@/lib/format";
import { fieldErrors, useAction } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { consoleApi, useConsole, type ConsolePlan, type Envelope } from "@/lib/console";
import { useConsoleAdmin } from "./Shell";

type Catalog = { key: string; label: string };
type PlansData = { plans: ConsolePlan[]; features: Catalog[]; limits: Catalog[]; default_trial_days: number };

export function ConsolePlans() {
  const t = useT();
  const admin = useConsoleAdmin();
  const { data, isLoading } = useConsole<Envelope<PlansData>>("plans");
  const [editing, setEditing] = useState<ConsolePlan | "new" | null>(null);
  if (isLoading || !data) return <SkeletonPage label={t("Loading packages…")} />;
  const { plans, features, limits, default_trial_days } = data.data;
  const owner = admin.role === "owner";
  const featureLabel = (key: string) => features.find((f) => f.key === key)?.label ?? key;

  return (
    <>
      <PageHeader title={t("Packages")} description={t("What businesses can buy. Changes show on the pricing page at once; businesses already on a package get the change too.")}
        actions={owner && <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>{t("New package")}</Button>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <Panel key={p.id} title={<span className="flex items-center gap-2">{p.name}{p.is_recommended && <Badge tone="saffron"><Star className="mr-1 size-3" />{t("Most popular")}</Badge>}</span>}
            actions={owner && <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} onClick={() => setEditing(p)}>{t("Edit")}</Button>}>
            <p className="num text-2xl font-semibold text-ink-950">{money(p.price_monthly, p.currency)}<span className="text-sm font-normal text-ink-500"> / {t("month")}</span></p>
            <p className="text-sm text-ink-500">{money(p.price_yearly, p.currency)} / {t("year")} · {t("{n}-day trial", { n: p.trial_days ?? default_trial_days })}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {!p.is_active && <Badge tone="red">{t("Not sold")}</Badge>}
              {!p.is_public && <Badge>{t("Hidden from the pricing page")}</Badge>}
              <Badge tone="blue">{t("{n} businesses", { n: p.businesses_count })}</Badge>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              {limits.map((l) => (
                <div key={l.key} className="contents"><dt className="text-ink-500">{l.label}</dt><dd className="text-right font-medium">{p.limits[l.key] ?? t("No limit")}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-ink-500">
              {p.features.includes("*") ? t("Everything in PatoPro") : p.features.map(featureLabel).join(" · ") || t("Nothing switched on")}
            </p>
          </Panel>
        ))}
      </div>
      {editing && <PlanEditor plan={editing === "new" ? null : editing} features={features} limits={limits} defaultTrial={default_trial_days} onClose={() => setEditing(null)} />}
    </>
  );
}

function PlanEditor({ plan, features, limits, defaultTrial, onClose }: { plan: ConsolePlan | null; features: Catalog[]; limits: Catalog[]; defaultTrial: number; onClose: () => void }) {
  const t = useT();
  const [form, setForm] = useState(() => ({
    code: plan?.code ?? "",
    name: plan?.name ?? "",
    description: plan?.description ?? "",
    price_monthly: String(plan?.price_monthly ?? ""),
    price_yearly: String(plan?.price_yearly ?? ""),
    trial_days: plan?.trial_days === null || plan?.trial_days === undefined ? "" : String(plan.trial_days),
    features: plan?.features ?? [],
    limits: Object.fromEntries(limits.map((l) => [l.key, plan?.limits[l.key] === null || plan?.limits[l.key] === undefined ? "" : String(plan.limits[l.key])])) as Record<string, string>,
    is_active: plan?.is_active ?? true,
    is_public: plan?.is_public ?? true,
    is_recommended: plan?.is_recommended ?? false,
    sort_order: String(plan?.sort_order ?? 0),
  }));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const everything = form.features.includes("*");
  const toggle = (key: string) => set("features", form.features.includes(key) ? form.features.filter((f) => f !== key) : [...form.features.filter((f) => f !== "*"), key]);

  const body = () => ({
    ...(plan ? {} : { code: form.code }),
    name: form.name,
    description: form.description || null,
    price_monthly: Number(form.price_monthly || 0),
    price_yearly: Number(form.price_yearly || 0),
    trial_days: form.trial_days === "" ? null : Number(form.trial_days),
    features: form.features,
    limits: Object.fromEntries(Object.entries(form.limits).map(([k, v]) => [k, v === "" ? null : Number(v)])),
    is_active: form.is_active,
    is_public: form.is_public,
    is_recommended: form.is_recommended,
    sort_order: Number(form.sort_order || 0),
  });
  const save = useAction(() => (plan ? consoleApi.put(`plans/${plan.id}`, body()) : consoleApi.post("plans", body())), { invalidate: [["console"]], onSuccess: onClose });
  const errors = fieldErrors(save.error);

  return (
    <Modal open onClose={onClose} size="lg" title={plan ? t("Edit {name}", { name: plan.name }) : t("New package")}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={save.isPending} onClick={() => save.mutate(undefined)}>{t("Save")}</Button></>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {!plan && <Field label={t("Code")} error={errors.code} hint={t("Small letters, e.g. biashara-plus. Cannot change later.")} required>{(p) => <Input {...p} value={form.code} onChange={(e) => set("code", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />}</Field>}
          <Field label={t("Name")} error={errors.name} required>{(p) => <Input {...p} value={form.name} onChange={(e) => set("name", e.target.value)} />}</Field>
          <Field label={t("Price per month (TZS)")} error={errors.price_monthly} required>{(p) => <Input type="number" {...p} value={form.price_monthly} onChange={(e) => set("price_monthly", e.target.value)} />}</Field>
          <Field label={t("Price per year (TZS)")} error={errors.price_yearly} required hint={form.price_monthly ? t("12 months would be {amount}", { amount: money(Number(form.price_monthly) * 12, "TZS") }) : undefined}>{(p) => <Input type="number" {...p} value={form.price_yearly} onChange={(e) => set("price_yearly", e.target.value)} />}</Field>
          <Field label={t("Free trial days")} error={errors.trial_days} hint={t("Empty: the platform default ({n} days)", { n: defaultTrial })}>{(p) => <Input type="number" {...p} value={form.trial_days} onChange={(e) => set("trial_days", e.target.value)} />}</Field>
          <Field label={t("Order on the pricing page")} error={errors.sort_order}>{(p) => <Input type="number" {...p} value={form.sort_order} onChange={(e) => set("sort_order", e.target.value)} />}</Field>
        </div>
        <Field label={t("Short description")} error={errors.description}>{(p) => <Textarea {...p} rows={2} maxLength={500} value={form.description} onChange={(e) => set("description", e.target.value)} />}</Field>

        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-700">{t("Limits (empty = no limit)")}</p>
          <div className="grid gap-3 sm:grid-cols-4">
            {limits.map((l) => (
              <Field key={l.key} label={l.label} error={errors[`limits.${l.key}`]}>{(p) => <Input type="number" {...p} value={form.limits[l.key]} onChange={(e) => set("limits", { ...form.limits, [l.key]: e.target.value })} placeholder={t("No limit")} />}</Field>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-700">{t("What is included")}</p>
          <Checkbox label={<strong>{t("Everything in PatoPro (now and new features later)")}</strong>} checked={everything} onChange={() => set("features", everything ? [] : ["*"])} />
          {!everything && (
            <div className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => <Checkbox key={f.key} label={f.label} checked={form.features.includes(f.key)} onChange={() => toggle(f.key)} />)}
            </div>
          )}
          {errors.features && <p className="mt-1 text-[12.5px] text-ember-600">{errors.features}</p>}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Switch checked={form.is_active} onChange={(v) => set("is_active", v)} label={t("On sale")} description={t("Off: no new sign-ups or renewals on it.")} />
          <Switch checked={form.is_public} onChange={(v) => set("is_public", v)} label={t("On the pricing page")} description={t("Off: only you can put a business on it.")} />
          <Switch checked={form.is_recommended} onChange={(v) => set("is_recommended", v)} label={t("Most popular")} description={t("Only one package has this.")} />
        </div>
      </div>
    </Modal>
  );
}
