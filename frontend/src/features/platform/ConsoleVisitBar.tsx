"use client";

import { useState } from "react";
import { Eye, LogOut, Wrench } from "lucide-react";
import { authRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";

/**
 * Shown only to SHEZONI staff who opened this business from the PatoPro Console:
 * what kind of visit it is, and a way back. The business's own people never see it.
 */
export function ConsoleVisitBar() {
  const t = useT();
  const { user } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const visit = user?.console_visit;
  if (!visit) return null;

  const leave = async () => {
    setLeaving(true);
    try { await authRequest("logout"); } catch { /* the sign-in ends anyway */ }
    window.location.assign(visit.business_id ? `/console/businesses/${visit.business_id}` : "/console");
  };

  return (
    <div className="keep-light no-print relative z-40 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-saffron-500 px-4 py-1.5 text-sm font-medium text-ink-950">
      {visit.mode === "view" ? <Eye className="size-4" aria-hidden /> : <Wrench className="size-4" aria-hidden />}
      <span>
        {visit.mode === "view"
          ? t("PatoPro Console visit: view only. The business does not see this visit.")
          : t("PatoPro Console visit: changes allowed and recorded in the Console. The business does not see this visit.")}
      </span>
      <button type="button" onClick={leave} disabled={leaving} className="inline-flex items-center gap-1 rounded-md bg-ink-950 px-2.5 py-1 text-xs font-semibold text-white hover:bg-ink-800 disabled:opacity-60">
        <LogOut className="size-3.5" aria-hidden />{t("Leave")}
      </button>
    </div>
  );
}
