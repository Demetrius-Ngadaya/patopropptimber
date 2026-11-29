"use client";

import { useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Button, Field, Input } from "@/components/ui";
import { PatoProMark } from "@/components/brand/PatoProLogo";
import { LanguageSwitch, ThemeSwitch } from "@/components/layout/PreferenceSwitches";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { consoleApi, type Envelope } from "@/lib/console";

type Step1 = { two_step: boolean; ticket?: string; sent_via?: string[]; debug_code?: string };

/** Only addresses inside the Console (never another site). */
function nextPage(): string {
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  return next.startsWith("/console") && !next.startsWith("//") ? next : "/console";
}

export function ConsoleLogin() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step1 | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (err: unknown) => setError(err instanceof ApiError ? err.message : t("Something went wrong. Please try again."));

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await consoleApi.post<Envelope<Step1>>("login", { email, password });
      if (!res.data.two_step) {
        window.location.assign(nextPage());
        return;
      }
      setStep(res.data);
      setMessage(res.message ?? null);
      setPassword("");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!step?.ticket) return;
    setBusy(true);
    setError(null);
    try {
      await consoleApi.post("login/verify", { ticket: step.ticket, code });
      window.location.assign(nextPage());
    } catch (err) {
      fail(err);
      if (err instanceof ApiError && ["TICKET_INVALID", "CODE_EXPIRED", "TOO_MANY_ATTEMPTS"].includes(err.code ?? "")) {
        setStep(null);
        setCode("");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-night-950">
      <div className="flex justify-end gap-1 p-3"><LanguageSwitch tone="onDark" /><ThemeSwitch tone="onDark" /></div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex flex-col items-center text-center">
            <PatoProMark className="size-12" />
            <h1 className="mt-3 text-xl font-bold text-white">PatoPro Console</h1>
            <p className="mt-1 text-sm text-white/60">{t("For SHEZONI staff. Businesses sign in at their own address.")}</p>
          </div>

          <div className="rounded-2xl bg-surface p-6 shadow-xl">
            {!step ? (
              <form onSubmit={signIn} className="space-y-4">
                <Field label={t("Email")}>
                  {(p) => <Input {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required autoFocus />}
                </Field>
                <Field label={t("Password")}>
                  {(p) => <Input {...p} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />}
                </Field>
                {error && <p className="rounded-lg bg-ember-50 px-3 py-2 text-sm text-ember-700">{error}</p>}
                <Button type="submit" className="w-full" loading={busy} icon={<KeyRound className="size-4" />}>{t("Continue")}</Button>
              </form>
            ) : (
              <form onSubmit={verify} className="space-y-4">
                <div className="flex items-start gap-2 text-sm text-ink-700">
                  <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" />
                  <p>{message ?? t("Enter the 6-digit sign-in code we sent you.")} {t("It expires in 10 minutes.")}</p>
                </div>
                {step.debug_code && <p className="rounded-lg bg-saffron-50 px-3 py-2 text-sm text-ink-800">{t("Test server: the code is {code}", { code: step.debug_code })}</p>}
                <Field label={t("Sign-in code")}>
                  {(p) => (
                    <Input {...p} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric" autoComplete="one-time-code" className="text-center text-2xl tracking-[0.5em]" autoFocus required />
                  )}
                </Field>
                {error && <p className="rounded-lg bg-ember-50 px-3 py-2 text-sm text-ember-700">{error}</p>}
                <Button type="submit" className="w-full" loading={busy} disabled={code.length !== 6}>{t("Sign in")}</Button>
                <button type="button" className="w-full text-center text-sm text-ink-500 hover:text-ink-800" onClick={() => { setStep(null); setCode(""); setError(null); }}>
                  {t("Start again")}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
