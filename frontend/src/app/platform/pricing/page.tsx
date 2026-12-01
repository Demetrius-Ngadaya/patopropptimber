import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { platformMode } from "@/lib/server/business";
import { PlatformFooter, PlatformHeader, Pricing } from "@/features/platform/Landing";

export const metadata: Metadata = { title: "Vifurushi" };

/** patopro.shezoni.com/pricing */
export default function PlatformPricing() {
  if (!platformMode()) notFound();
  return (
    <div className="min-h-dvh bg-gradient-to-b from-brand-50 via-surface to-surface">
      <PlatformHeader />
      <Pricing />
      <PlatformFooter />
    </div>
  );
}
