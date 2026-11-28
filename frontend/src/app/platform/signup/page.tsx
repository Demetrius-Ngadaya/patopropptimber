import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { platformMode } from "@/lib/server/business";
import { Signup } from "@/features/platform/Signup";

export const metadata: Metadata = { title: "Jisajili" };

/** patopro.shezoni.com/signup */
export default function PlatformSignup() {
  if (!platformMode()) notFound();
  return (
    <Suspense>
      <Signup />
    </Suspense>
  );
}
