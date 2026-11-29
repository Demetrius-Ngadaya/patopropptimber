"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, MessageSquareText, PartyPopper, Store } from "lucide-react";
import { api, ApiError, type ApiResponse } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { cn, date, money } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { Button, Checkbox, Field, Input, Select } from "@/components/ui";
import { PlatformFooter, PlatformHeader } from "./Landing";
import { CycleSwitch } from "./PlanCards";
import type { PlansData } from "./types";

type SignupStatus = {
  id: string;
  phone: string;
  email?: string | null;
  sent_via?: ("sms" | "email")[];
  verified: boolean;
  expires_at: string;
  resend_after: number;
  codes_left: number;
  status: "waiting_for_code" | "preparing" | "ready";
  business: { slug: string; name: string; url: string; login_url: string; trial_ends_at: string | null } | null;
  debug_code?: string;
};

/** Where the code went: SMS, email or both. */
function codeSentText(s: SignupStatus, t: ReturnType<typeof useT>): string {
  const via = s.sent_via ?? ["sms"];
  if (via.includes("sms") && via.includes("email") && s.email) {
    return t("A 6-digit code was sent by SMS to {phone} and by email to {email}. It expires in 10 minutes.", { phone: s.phone, email: s.email });
  }
  if (via.includes("email") && s.email) {
    return t("The SMS service is not available right now, so a 6-digit code was sent by email to {email}. It expires in 10 minutes.", { email: s.email });
  }
  return t("A 6-digit code was sent by SMS to {phone}. It expires in 10 minutes.", { phone: s.phone });
}

type AddressCheck = { slug: string; available: boolean; message: string | null; url: string; suggestions: string[] };

/** "Duka la Juma" → "duka-la-juma" */
function toSlug(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " na ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "");
}

const STORE_KEY = "pp.signup";

export function Signup() {
  const t = useT();
  const params = useSearchParams();
  const { data: plansData } = useApi<ApiResponse<PlansData>>("platform/plans");
  const plans = plansData?.data.plans ?? [];

  const [form, setForm] = useState({
    business_name: "", slug: "", owner_name: "", phone: "", email: "", password: "", password_confirmation: "",
    plan: params.get("plan") ?? "", billing_cycle: (params.get("cycle") === "yearly" ? "yearly" : "monthly") as "monthly" | "yearly", accept_terms: false,
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [address, setAddress] = useState<AddressCheck | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [signup, setSignup] = useState<SignupStatus | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  // The recommended package unless one was chosen on the pricing page.
  useEffect(() => {
    if (!form.plan && plans.length) set("plan", (plans.find((p) => p.recommended) ?? plans[0]).code);
  }, [plans, form.plan]);

  // Coming back to the page (refresh) continues a registration in progress.
  useEffect(() => {
    try {
      const id = sessionStorage.getItem(STORE_KEY);
      if (id) api.get<ApiResponse<SignupStatus>>(`platform/signup/${id}`).then((r) => setSignup(r.data)).catch(() => sessionStorage.removeItem(STORE_KEY));
    } catch { /* storage blocked */ }
  }, []);

  // The address follows the business name until it is changed by hand.
  useEffect(() => {
    if (!slugTouched) set("slug", toSlug(form.business_name));
  }, [form.business_name, slugTouched]);

  // Is the address free? (checked shortly after typing stops)
  useEffect(() => {
    const slug = form.slug;
    if (slug.length < 3) { setAddress(null); return; }
    const timer = setTimeout(() => {
      api.post<ApiResponse<AddressCheck>>("platform/signup/check-address", { slug }).then((r) => setAddress(r.data)).catch(() => setAddress(null));
    }, 400);
    return () => clearTimeout(timer);
  }, [form.slug]);

  // Countdown before another code can be asked for.
  useEffect(() => {
    if (!signup || signup.verified) return;
    setWait(signup.resend_after);
    const timer = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearInterval(timer);
  }, [signup]);

  // While the business is being prepared, ask now and then: every 5 seconds for the
  // first minute, then every 20 seconds (the server retries the setup by itself).
  const polling = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (signup?.status !== "preparing") return;
    const started = Date.now();
    let stopped = false;
    const ask = () => {
      api.get<ApiResponse<SignupStatus>>(`platform/signup/${signup.id}`)
        .then((r) => { if (!stopped && r.data.status !== "preparing") setSignup(r.data); })
        .catch(() => undefined)
        .finally(() => {
          if (!stopped) polling.current = setTimeout(ask, Date.now() - started < 60_000 ? 5000 : 20_000);
        });
    };
    polling.current = setTimeout(ask, 5000);
    return () => { stopped = true; if (polling.current) clearTimeout(polling.current); };
  }, [signup?.status, signup?.id]);

  useEffect(() => {
    if (signup?.status === "ready") try { sessionStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
  }, [signup?.status]);

  const chosen = useMemo(() => plans.find((p) => p.code === form.plan), [plans, form.plan]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setBusy(true);
    try {
      const res = await api.post<ApiResponse<SignupStatus>>("platform/signup", { ...form, slug: form.slug, email: form.email || null });
      setSignup(res.data);
      try { sessionStorage.setItem(STORE_KEY, res.data.id); } catch { /* ignore */ }
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldErrors: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.errors)) fieldErrors[k] = v[0];
        if (err.code === "SLUG_UNAVAILABLE") fieldErrors.slug = err.message;
        if (err.code === "BAD_PHONE" || err.code === "PHONE_LIMIT") fieldErrors.phone = err.message;
        // SMS is down and no email was given: ask for one, the code goes there instead.
        if (err.code === "SMS_UNAVAILABLE") {
          fieldErrors.email = err.message;
          fieldErrors.form = err.message;
          window.setTimeout(() => document.querySelector<HTMLInputElement>('input[type="email"]')?.focus(), 0);
        }
        setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: err.message });
      } else setErrors({ form: t("Something went wrong. Please try again.") });
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signup) return;
    setErrors({});
    setBusy(true);
    try {
      const res = await api.post<ApiResponse<SignupStatus>>(`platform/signup/${signup.id}/verify`, { code });
      setSignup(res.data);
    } catch (err) {
      setErrors({ code: err instanceof ApiError ? err.message : t("Something went wrong. Please try again.") });
      if (err instanceof ApiError && ["TOO_MANY_ATTEMPTS", "CODE_EXPIRED"].includes(err.code ?? "")) setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!signup) return;
    setErrors({});
    try {
      const res = await api.post<ApiResponse<SignupStatus>>(`platform/signup/${signup.id}/resend`);
      setSignup(res.data);
    } catch (err) {
      setErrors({ code: err instanceof ApiError ? err.message : t("Something went wrong. Please try again.") });
    }
  };

  const restart = () => {
    try { sessionStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    setSignup(null);
    setCode("");
    setErrors({});
  };

  return (
    <div className="min-h-dvh bg-ink-50 dark:bg-ink-950">
      <PlatformHeader />
      <main className="mx-auto max-w-2xl px-4 py-10">
        <Steps step={!signup ? 1 : signup.status === "waiting_for_code" ? 2 : signup.status === "preparing" ? 3 : 4} />

        {!signup && (
          <form onSubmit={start} className="mt-6 space-y-5 rounded-2xl border border-ink-100 bg-white p-6 shadow-sm dark:border-ink-800 dark:bg-ink-900">
            <div>
              <h1 className="text-2xl font-bold text-ink-900 dark:text-white">{t("Open your business on PatoPro")}</h1>
              <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">{t("{days} days free. We send a code to your phone to confirm it is you.", { days: chosen?.trial_days ?? 14 })}</p>
            </div>

            <Field label={t("Business name")} required error={errors.business_name}>
{(p) => (<>
              <Input {...p} value={form.business_name} onChange={(e) => set("business_name", e.target.value)} placeholder="Duka la Juma" required maxLength={120} />
</>)}
</Field>

            <Field label={t("Business address")} required error={errors.slug} hint={t("Your staff and customers open the system at this address.")}>
{(p) => (<>
              <div className="flex items-center rounded-lg border border-ink-200 bg-white text-sm focus-within:ring-2 focus-within:ring-brand-500 dark:border-ink-600 dark:bg-ink-800">
                <span className="pl-3 text-ink-500">patopro.shezoni.com/</span>
                <input {...p}
                  value={form.slug}
                  onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); }}
                  className="w-full bg-transparent px-1 py-2 outline-none"
                  maxLength={30}
                  required
                  autoCapitalize="none"
                />
              </div>
              {address && address.slug === form.slug && (
                address.available
                  ? <p className="mt-1 flex items-center gap-1 text-xs font-medium text-brand-700"><CheckCircle2 className="size-3.5" /> {t("This address is free.")}</p>
                  : (
                    <div className="mt-1 text-xs text-ember-600">
                      {address.message}
                      {address.suggestions.length > 0 && (
                        <span className="ml-1">{t("Try:")} {address.suggestions.map((s) => (
                          <button key={s} type="button" onClick={() => { setSlugTouched(true); set("slug", s); }} className="mr-1 rounded bg-ink-100 px-1.5 py-0.5 font-medium text-ink-800 hover:bg-ink-200 dark:bg-ink-700 dark:text-ink-100">{s}</button>
                        ))}</span>
                      )}
                    </div>
                  )
              )}
</>)}
</Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Your full name")} required error={errors.owner_name}>
{(p) => (<>
                <Input {...p} value={form.owner_name} onChange={(e) => set("owner_name", e.target.value)} required maxLength={120} autoComplete="name" />
</>)}
</Field>
              <Field label={t("Mobile number")} required error={errors.phone} hint={t("You sign in with this number.")}>
{(p) => (<>
                <Input {...p} value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="0712 345 678" inputMode="tel" required autoComplete="tel" />
</>)}
</Field>
            </div>

            <Field label={t("Email (optional)")} error={errors.email} hint={t("We send the code here too, in case the SMS does not arrive.")}>
{(p) => (<>
              <Input {...p} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" />
</>)}
</Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Password")} required error={errors.password} hint={t("At least 8 characters.")}>
{(p) => (<>
                <div className="relative">
                  <Input {...p} type={showPassword ? "text" : "password"} value={form.password} onChange={(e) => set("password", e.target.value)} minLength={8} required autoComplete="new-password" />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute inset-y-0 right-2 text-ink-500" aria-label={t("Show password")}>
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
</>)}
</Field>
              <Field label={t("Repeat the password")} required error={errors.password_confirmation}>
{(p) => (<>
                <Input {...p} type={showPassword ? "text" : "password"} value={form.password_confirmation} onChange={(e) => set("password_confirmation", e.target.value)} minLength={8} required autoComplete="new-password" />
</>)}
</Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field label={t("Package")} required error={errors.plan}>
{(p) => (<>
                <Select {...p} value={form.plan} onChange={(e) => set("plan", e.target.value)} required>
                  {plans.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name} — {p.currency} {money(form.billing_cycle === "yearly" ? p.price_yearly : p.price_monthly)} / {form.billing_cycle === "yearly" ? t("year") : t("month")}{p.recommended ? ` (${t("Most popular")})` : ""}
                    </option>
                  ))}
                </Select>
</>)}
</Field>
              <CycleSwitch cycle={form.billing_cycle} onChange={(c) => set("billing_cycle", c)} />
            </div>
            <p className="-mt-2 text-xs text-ink-500">{t("You pay nothing now. After the free trial you choose to pay, monthly or yearly.")}</p>

            <Checkbox
              checked={form.accept_terms}
              onChange={(e) => set("accept_terms", e.target.checked)}
              label={t("I agree to the PatoPro terms of use and privacy policy.")}
            />
            {errors.accept_terms && <p className="-mt-3 text-xs text-ember-600">{errors.accept_terms}</p>}
            {errors.form && <p className="rounded-lg bg-ember-50 px-3 py-2 text-sm text-ember-700 dark:bg-ember-700/20">{errors.form}</p>}

            <Button type="submit" loading={busy} className="w-full" disabled={!form.accept_terms || (address?.slug === form.slug && !address.available)}>
              {t("Send me the code")}
            </Button>
          </form>
        )}

        {signup?.status === "waiting_for_code" && (
          <form onSubmit={verify} className="mt-6 space-y-5 rounded-2xl border border-ink-100 bg-white p-6 shadow-sm dark:border-ink-800 dark:bg-ink-900">
            <div className="flex items-start gap-3">
              <MessageSquareText className="mt-1 size-6 shrink-0 text-brand-600" />
              <div>
                <h1 className="text-xl font-bold text-ink-900 dark:text-white">{t("Enter the code we sent")}</h1>
                <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">{codeSentText(signup, t)}</p>
              </div>
            </div>
            {signup.debug_code && (
              <p className="rounded-lg bg-saffron-50 px-3 py-2 text-sm text-ink-800">{t("Test server (SMS is off): the code is {code}", { code: signup.debug_code })}</p>
            )}
            <Field label={t("Code")} error={errors.code}>
{(p) => (<>
              <Input {...p}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                className="text-center text-2xl tracking-[0.5em]"
                autoFocus
                required
              />
</>)}
</Field>
            <Button type="submit" loading={busy} className="w-full" disabled={code.length !== 6}>{t("Confirm and open my business")}</Button>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <button type="button" onClick={resend} disabled={wait > 0 || signup.codes_left === 0} className="font-medium text-brand-700 disabled:text-ink-400">
                {wait > 0 ? t("Send a new code in {seconds}s", { seconds: wait }) : signup.codes_left === 0 ? t("No more codes") : t("Send a new code")}
              </button>
              <button type="button" onClick={restart} className="text-ink-500 hover:underline">{t("Change my details")}</button>
            </div>
          </form>
        )}

        {signup?.status === "preparing" && (
          <div className="mt-6 rounded-2xl border border-ink-100 bg-white p-8 text-center shadow-sm dark:border-ink-800 dark:bg-ink-900">
            <Loader2 className="mx-auto size-10 animate-spin text-brand-600" />
            <h1 className="mt-4 text-xl font-bold text-ink-900 dark:text-white">{t("Preparing your business…")}</h1>
            <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">{t("This usually takes less than a minute. You can leave this page; we will send you an SMS when it is ready.")}</p>
          </div>
        )}

        {signup?.status === "ready" && signup.business && (
          <div className="mt-6 rounded-2xl border border-brand-200 bg-white p-8 text-center shadow-sm dark:border-brand-800 dark:bg-ink-900">
            <PartyPopper className="mx-auto size-12 text-saffron-500" />
            <h1 className="mt-4 text-2xl font-bold text-ink-900 dark:text-white">{t("{name} is ready!", { name: signup.business.name })}</h1>
            <p className="mt-2 text-ink-600 dark:text-ink-300">{t("Your address:")}</p>
            <p className="mt-1 inline-flex items-center gap-2 rounded-lg bg-ink-50 px-3 py-2 font-mono text-sm text-ink-900 dark:bg-ink-800 dark:text-white"><Store className="size-4" /> {signup.business.url.replace(/^https?:\/\//, "")}</p>
            {signup.business.trial_ends_at && <p className="mt-3 text-sm text-ink-600 dark:text-ink-300">{t("Free trial until {date}.", { date: date(signup.business.trial_ends_at) })}</p>}
            <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">{t("Sign in with your mobile number and the password you chose.")}</p>
            <a href={signup.business.login_url} className="mt-6 inline-flex rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white hover:bg-brand-700">{t("Go to my business")}</a>
          </div>
        )}
      </main>
      <PlatformFooter />
    </div>
  );
}

function Steps({ step }: { step: number }) {
  const t = useT();
  const labels = [t("Your details"), t("Confirm phone"), t("Preparing"), t("Ready")];
  return (
    <ol className="flex items-center gap-2 text-xs font-medium">
      {labels.map((label, i) => (
        <li key={label} className="flex flex-1 items-center gap-2">
          <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", i + 1 <= step ? "bg-brand-600 text-white" : "bg-ink-200 text-ink-600 dark:bg-ink-700 dark:text-ink-300")}>{i + 1}</span>
          <span className={cn("hidden sm:inline", i + 1 === step ? "text-ink-900 dark:text-white" : "text-ink-500")}>{label}</span>
          {i < labels.length - 1 && <span className="h-px flex-1 bg-ink-200 dark:bg-ink-700" />}
        </li>
      ))}
    </ol>
  );
}
