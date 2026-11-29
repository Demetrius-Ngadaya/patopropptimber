"use client";

import { useState } from "react";
import { Badge, Button, Checkbox, DescriptionList, Field, Input, PageHeader, Panel, Select, SkeletonPage, Switch } from "@/components/ui";
import { fieldErrors, useAction } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { consoleApi, useConsole, type Envelope } from "@/lib/console";
import { useConsoleAdmin } from "./Shell";

type SettingsData = {
  billing: { gateways: Array<{ key: string; label: string; enabled: boolean; configured: boolean }>; default: string; customer_choice: boolean; offered: string[] };
  messages: { sms: boolean; sms_sender: string | null; email: boolean; email_from: string | null };
  platform: { url: string; trial_days: number; grace_days: number; two_step: boolean; provisioning: string };
};

export function ConsoleSettings() {
  const t = useT();
  const admin = useConsoleAdmin();
  const owner = admin.role === "owner";
  const { data, isLoading } = useConsole<Envelope<SettingsData>>("settings");
  const s = data?.data;

  if (isLoading || !s) return <SkeletonPage label={t("Loading settings…")} />;

  const yes = (on: boolean) => (on ? <Badge tone="green">{t("On")}</Badge> : <Badge tone="red">{t("Off")}</Badge>);

  return (
    <>
      <PageHeader title={t("Settings")} description={t("Keys and passwords stay in the server's .env file and are never shown here.")} />

      <BillingPanel billing={s.billing} owner={owner} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={t("SMS and email")}>
          <DescriptionList items={[
            [t("SMS"), <span key="s" className="flex items-center gap-2">{yes(s.messages.sms)}{s.messages.sms_sender && <span className="text-ink-500">{s.messages.sms_sender}</span>}</span>],
            [t("Email"), <span key="e" className="flex items-center gap-2">{yes(s.messages.email)}{s.messages.email_from && <span className="text-ink-500">{s.messages.email_from}</span>}</span>],
          ]} />
          <p className="mt-3 text-xs text-ink-500">{t("Used for sign-up codes, welcome messages, receipts, expiry reminders and Console sign-in codes.")}</p>
        </Panel>
        <Panel title={t("Platform")}>
          <DescriptionList items={[
            [t("Address"), s.platform.url],
            [t("Free trial"), t("{n} days", { n: s.platform.trial_days })],
            [t("Grace after expiry"), t("{n} days", { n: s.platform.grace_days })],
            [t("New databases made by"), s.platform.provisioning],
            [t("Console sign-in code"), yes(s.platform.two_step)],
          ]} />
        </Panel>
      </div>

      <PasswordPanel />
    </>
  );
}

function BillingPanel({ billing, owner }: { billing: SettingsData["billing"]; owner: boolean }) {
  const t = useT();
  const s = { billing };
  const [gateways, setGateways] = useState<string[]>(() => billing.gateways.filter((g) => g.enabled).map((g) => g.key));
  const [main, setMain] = useState(billing.default);
  const [choice, setChoice] = useState(billing.customer_choice);
  const save = useAction(() => consoleApi.put("settings/billing", { gateways, default: main, customer_choice: choice }), { invalidate: [["console"]] });

  return (
      <Panel title={t("How businesses pay for packages")}
        actions={owner && <Button size="sm" loading={save.isPending} onClick={() => save.mutate(undefined)}>{t("Save")}</Button>}>
        <div className="space-y-4">
          <div className="divide-y divide-ink-100 rounded-lg ring-1 ring-ink-100">
            {s.billing.gateways.map((g) => (
              <div key={g.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <Checkbox label={<span className="font-medium">{g.label}</span>} checked={gateways.includes(g.key)} disabled={!owner}
                  onChange={() => setGateways((list) => (list.includes(g.key) ? list.filter((k) => k !== g.key) : [...list, g.key]))} />
                <span className="ml-auto">{g.configured ? <Badge tone="green">{t("Keys in .env")}</Badge> : <Badge tone="red">{t("Keys missing in .env")}</Badge>}</span>
              </div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Main gateway")} hint={t("Used when businesses cannot choose.")}>
              {(p) => <Select {...p} value={main} disabled={!owner} onChange={(e) => setMain(e.target.value)}>{s.billing.gateways.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</Select>}
            </Field>
            <div className="pt-6"><Switch checked={choice} disabled={!owner} onChange={setChoice} label={t("Businesses choose the gateway")} description={t("Off: everyone pays through the main gateway.")} /></div>
          </div>
          <p className="text-sm text-ink-600">
            {s.billing.offered.length ? t("Businesses see now: {list}", { list: s.billing.offered.join(", ") }) : <span className="text-ember-700">{t("Businesses cannot pay now: no offered gateway has its keys in .env.")}</span>}
          </p>
          {!owner && <p className="text-xs text-ink-500">{t("Only a Console owner can change these.")}</p>}
        </div>
      </Panel>
  );
}

function PasswordPanel() {
  const t = useT();
  const [form, setForm] = useState({ current_password: "", password: "", password_confirmation: "" });
  const save = useAction(() => consoleApi.put("me/password", form), { onSuccess: () => setForm({ current_password: "", password: "", password_confirmation: "" }) });
  const errors = fieldErrors(save.error);
  return (
    <Panel title={t("My password")} actions={<Button size="sm" loading={save.isPending} disabled={!form.current_password || !form.password} onClick={() => save.mutate(undefined)}>{t("Change password")}</Button>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("Current password")} error={errors.current_password}>{(p) => <Input {...p} type="password" autoComplete="current-password" value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} />}</Field>
        <Field label={t("New password")} error={errors.password} hint={t("At least 10 characters, letters and numbers.")}>{(p) => <Input {...p} type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />}</Field>
        <Field label={t("New password again")}>{(p) => <Input {...p} type="password" autoComplete="new-password" value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} />}</Field>
      </div>
    </Panel>
  );
}
