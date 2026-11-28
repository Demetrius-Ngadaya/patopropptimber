import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { platformMode } from "@/lib/server/business";
import { Landing } from "@/features/platform/Landing";

export const metadata: Metadata = { title: "PatoPro — mfumo wa mauzo na stoo kwa biashara yako" };

/** patopro.shezoni.com (proxy.ts serves "/" from here). Own-domain installs do not have it. */
export default function PlatformHome() {
  if (!platformMode()) notFound();
  return <Landing />;
}
