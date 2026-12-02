"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/errors";

/** The whole page failed (even the layout): a plain page in both languages, and a report. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportError({
      kind: "crash",
      name: error.name || "Error",
      message: error.message || "The page could not be shown.",
      stack: [error.stack, error.digest ? `digest: ${error.digest}` : ""].filter(Boolean).join("\n"),
    });
  }, [error]);

  return (
    <html lang="sw">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, background: "#f6f7f9", color: "#13213b" }}>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Samahani, ukurasa umepata tatizo</h1>
          <p style={{ fontSize: 14, margin: "0 0 4px", color: "#4b5563" }}>Mhandisi wa programu amearifiwa. Jaribu tena.</p>
          <p style={{ fontSize: 13, margin: "0 0 16px", color: "#6b7280" }}>Sorry, this page ran into a problem. The Software Engineer has been told. Please try again.</p>
          <button type="button" onClick={() => reset()} style={{ padding: "8px 16px", borderRadius: 8, border: 0, background: "#13213b", color: "#fff", fontSize: 14, cursor: "pointer" }}>
            Jaribu tena · Try again
          </button>
        </div>
      </body>
    </html>
  );
}
