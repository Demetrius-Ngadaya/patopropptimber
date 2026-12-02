import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsoleErrors } from "@/features/console/Errors";

export const metadata: Metadata = { title: "Errors" };

export default function Page() {
  return (
    <Suspense>
      <ConsoleErrors />
    </Suspense>
  );
}
