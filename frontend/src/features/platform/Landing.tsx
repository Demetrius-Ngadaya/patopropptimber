"use client";

import { useState } from "react";
import { BarChart3, Boxes, Globe2, LogIn, Mic, Smartphone, Wallet } from "lucide-react";
import Link from "@/components/ui/Link";
import { useApi } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import type { ApiResponse } from "@/lib/api";
import { PatoProMark, PatoProWordmark } from "@/components/brand/PatoProLogo";
import { LanguageSwitch, ThemeSwitch } from "@/components/layout/PreferenceSwitches";
import { BRAND } from "@/lib/brand";
import { CycleSwitch, PlanCards } from "./PlanCards";
import type { PlansData } from "./types";

/** Going to a business is a full page load, so the page starts with that business's address. */
function openBusiness(slug: string, page = "login") {
  window.location.assign(`/${slug}/${page}`);
}

export function PlatformHeader() {
  const t = useT();
  return (
    <header className="sticky top-0 z-20 border-b border-ink-100 bg-surface/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2"><PatoProMark className="size-8" /><PatoProWordmark className="text-xl" /></Link>
        <nav className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/pricing" className="hidden rounded-lg px-3 py-2 font-medium text-ink-700 hover:bg-ink-50 sm:block">{t("Packages")}</Link>
          <a href="#ingia" className="rounded-lg px-3 py-2 font-medium text-ink-700 hover:bg-ink-50">{t("Sign in")}</a>
          <Link href="/signup" className="rounded-lg bg-brand-600 px-3 py-2 font-semibold text-white hover:bg-brand-700">{t("Start free")}</Link>
          <span className="hidden sm:flex"><LanguageSwitch /><ThemeSwitch /></span>
        </nav>
      </div>
    </header>
  );
}

export function PlatformFooter() {
  return (
    <footer className="border-t border-ink-100 py-5 text-center text-sm text-ink-500">
      <p>© {new Date().getFullYear()} {BRAND.companyLegal}</p>
    </footer>
  );
}

/** Pricing section: packages with a monthly / yearly switch. Choosing one starts the sign-up. */
export function Pricing({ heading = true }: { heading?: boolean }) {
  const t = useT();
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const { data, isLoading } = useApi<ApiResponse<PlansData>>("platform/plans");
  const plans = data?.data;

  return (
    <section id="bei" className={heading ? "mx-auto max-w-6xl px-4 pt-6 pb-8" : "mx-auto max-w-6xl px-4 pt-6 pb-8"}>
      {heading && (
        <div className="mb-5 text-center">
          <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-ink-950 sm:text-[32px]">{t("Simple packages, no surprises")}</h2>
          <p className="mt-1.5 text-ink-600">{t("Every package starts with a {days}-day free trial. No payment needed to start.", { days: plans?.trial_days ?? 14 })}</p>
        </div>
      )}
      <div className="mb-6 flex justify-center"><CycleSwitch cycle={cycle} onChange={setCycle} /></div>
      {isLoading || !plans ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-96 animate-pulse rounded-2xl bg-ink-50" />)}</div>
      ) : (
        <PlanCards
          plans={plans.plans}
          featureLabels={plans.features}
          cycle={cycle}
          onChoose={(p) => window.location.assign(`/signup?plan=${p.code}&cycle=${cycle}`)}
          action={() => t("Start free trial")}
        />
      )}
    </section>
  );
}

/** "I already have a business": type its address to open its sign-in page. */
export function FindBusiness() {
  const t = useT();
  const [slug, setSlug] = useState("");
  const clean = slug.trim().toLowerCase().replace(/^.*\//, "");

  return (
    <section id="ingia" className="mx-auto max-w-xl px-4 pt-2 pb-10">
      <div className="rounded-2xl border border-ink-100 bg-surface p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-xl font-bold text-ink-900"><LogIn className="size-5 text-brand-600" /> {t("Sign in to your business")}</h2>
        <p className="mt-1 text-sm text-ink-600">{t("Type your business address, as in the SMS you received.")}</p>
        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(clean)) openBusiness(clean);
          }}
        >
          <div className="flex flex-1 items-center rounded-xl border border-ink-200 bg-ink-50 text-sm">
            <span className="pl-3 text-ink-500">patopro.shezoni.com/</span>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="duka-la-juma" className="w-full bg-transparent px-1 py-2.5 outline-none" autoCapitalize="none" autoCorrect="off" />
          </div>
          <button type="submit" className="rounded-xl bg-ink-900 px-5 py-2.5 text-sm font-semibold text-surface hover:bg-ink-800">{t("Open")}</button>
        </form>
      </div>
    </section>
  );
}

export function Landing() {
  const t = useT();
  const features = [
    { icon: Mic, title: t("Sell by voice"), text: t("Say the products and quantities; PatoPro adds them to the sale, in Swahili or English.") },
    { icon: Smartphone, title: t("Works without internet"), text: t("The mobile app keeps selling offline and sends everything when the network is back.") },
    { icon: Boxes, title: t("Stock you can trust"), text: t("Purchases, transfers between branches and low-stock alerts, always up to date.") },
    { icon: Wallet, title: t("Mobile money and credit"), text: t("Take M-Pesa, Mixx, Airtel and HaloPesa, sell on credit and send debt reminders by SMS.") },
    { icon: Globe2, title: t("Your own online shop"), text: t("Customers order from their phones and you are told immediately.") },
    { icon: BarChart3, title: t("Reports every day"), text: t("Sales, profit, expenses and debts by SMS, WhatsApp or email, automatically.") },
  ];

  return (
    <div className="min-h-dvh bg-gradient-to-b from-brand-50 via-surface to-surface">
      <PlatformHeader />
      <section className="mx-auto grid max-w-6xl items-center gap-6 px-4 pt-6 pb-4 sm:pt-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10">
        <div>
          <h1 className="max-w-xl text-[34px] font-extrabold leading-[1.08] tracking-[-0.025em] text-ink-950 sm:text-[46px]">
            {t("Run your whole business from one place")}
          </h1>
          <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-ink-600">
            {t("Sales, stock, customers, expenses and reports, on the computer and the phone. Open your business in two minutes.")}
          </p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <Link href="/signup" className="rounded-xl bg-brand-600 px-5 py-3 text-center text-[15px] font-semibold text-white shadow-sm hover:bg-brand-700">{t("Start the 14-day free trial")}</Link>
            <a href="#bei" className="rounded-xl border border-ink-200 bg-surface px-5 py-3 text-center text-[15px] font-semibold text-ink-800 hover:bg-ink-50">{t("See the packages")}</a>
          </div>
        </div>
        {/* A real PatoPro screen, on the poster. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- small WebP shipped with the site */}
        <img src="/images/posters/patopro-voice-640.webp" srcSet="/images/posters/patopro-voice-640.webp 640w, /images/posters/patopro-voice-1200.webp 1200w"
          sizes="(max-width: 1024px) 92vw, 420px" width={640} height={641} alt={t("PatoPro: say the products, PatoPro writes the sale")}
          fetchPriority="high" decoding="async" className="mx-auto hidden w-full max-w-[420px] rounded-2xl shadow-lg sm:block" />
      </section>

      <section className="mx-auto grid max-w-6xl gap-3 px-4 py-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="flex gap-3 rounded-xl border border-ink-100 bg-surface p-4">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50"><f.icon className="size-5 text-brand-600" /></div>
            <div>
              <h3 className="text-[15px] font-semibold text-ink-950">{f.title}</h3>
              <p className="mt-0.5 text-sm leading-snug text-ink-600">{f.text}</p>
            </div>
          </div>
        ))}
      </section>

      <Pricing />
      <FindBusiness />
      <PlatformFooter />
    </div>
  );
}
