import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { platformMode } from "@/lib/server/business";

export const metadata: Metadata = { title: { default: "PatoPro Console", template: "%s · PatoPro Console" }, robots: { index: false, follow: false } };

/** patopro.shezoni.com/console: SHEZONI staff only. Own-domain installs do not have it. */
export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  if (!platformMode()) notFound();
  return children;
}
