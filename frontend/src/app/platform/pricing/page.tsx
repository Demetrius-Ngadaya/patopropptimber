import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { platformMode } from "@/lib/server/business";
import { PlatformFooter, PlatformHeader, Pricing } from "@/features/platform/Landing";

export const metadata: Metadata = { title: "Vifurushi" };

/** patopro.shezoni.com/pricing */
export default function PlatformPricing() {
  if (!platformMode()) notFound();
  return (
    <div className="min-h-dvh bg-gradient-to-b from-brand-50 to-white dark:from-ink-950 dark:to-ink-950">
      <PlatformHeader />
      <Pricing />
      <PlatformFooter />
    </div>
  );
}
