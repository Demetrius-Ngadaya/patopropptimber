"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { reportError } from "@/lib/errors";

/** A screen crashed: say so plainly, let the person try again, and tell the Software Engineer. */
export default function ScreenError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();

  useEffect(() => {
    reportError({
      kind: "crash",
      name: error.name || "Error",
      message: error.message || "The screen could not be shown.",
      stack: [error.stack, error.digest ? `digest: ${error.digest}` : ""].filter(Boolean).join("\n"),
    });
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-saffron-100 text-saffron-700"><AlertTriangle className="size-6" /></span>
      <div>
        <h1 className="text-lg font-semibold text-ink-900">{t("This screen ran into a problem")}</h1>
        <p className="mt-1 text-sm text-ink-600">{t("The Software Engineer has been told about it. Try again, or go back and continue with your work.")}</p>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => reset()}>{t("Try again")}</Button>
        <Button variant="secondary" onClick={() => window.history.back()}>{t("Go back")}</Button>
      </div>
    </div>
  );
}
