"use client";
import { basePath } from "@/lib/base";

import { useEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";
import { useT } from "@/lib/i18n";

/** How long the "You are offline" notice stays on screen. */
const SHOW_MS = 3000;

/**
 * Tells people when this device loses its internet: the browser says so, or two
 * checks in a row cannot reach this website at all. The notice shows for 3 seconds
 * and goes away; it comes back only after the device was online again and lost it
 * once more. A slow server says nothing (people keep working).
 */
export function NetworkStatus() {
  const tr = useT();
  const [visible, setVisible] = useState(false);
  const offline = useRef(false);
  const failures = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    const update = (isOffline: boolean) => {
      if (cancelled || isOffline === offline.current) return;
      offline.current = isOffline;
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (isOffline) {
        setVisible(true);
        hideTimer.current = setTimeout(() => setVisible(false), SHOW_MS);
      } else {
        setVisible(false);
        toast.success(tr("You are back online."), { id: "online", duration: 3000 });
      }
    };

    const check = async () => {
      if (!navigator.onLine) return update(true);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      try {
        await fetch(`${basePath()}/api/backend/health`, { cache: "no-store", signal: ctrl.signal });
        failures.current = 0;
        update(false); // the website answered, even if slowly: the internet works
      } catch (e) {
        if ((e as Error).name === "AbortError") {
          failures.current = 0;
          return; // very slow, but reachable: not offline
        }
        // Could not reach this website at all: only after a second miss (one dropped request is normal on mobile data).
        failures.current += 1;
        if (failures.current >= 2) update(true);
      } finally {
        clearTimeout(timer);
      }
    };

    const onOffline = () => update(true);
    const onOnline = () => {
      failures.current = 0;
      check();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    const interval = setInterval(check, 30000);
    check();

    return () => {
      cancelled = true;
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      clearInterval(interval);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [tr]);

  if (!visible) return null;

  return (
    <div role="alert" className="no-print fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-ember-600 px-4 py-2 text-sm font-medium text-white shadow-lg">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      <span>{tr("You are offline. Check your internet connection — new sales and changes cannot be saved right now.")}</span>
    </div>
  );
}
