/**
 * Errors on the screen, sent to the Software Engineer's error log (POST errors/report).
 *
 * Keeps a short trail of what the person did (pages opened, buttons pressed: their
 * labels only, never what was typed), so each report says what they were doing.
 * Reporting never throws and never shows anything to the person.
 */

import { basePath } from "@/lib/base";

const MAX_CRUMBS = 15;
const MAX_REPORTS_PER_PAGE_LOAD = 10;
const SAME_ERROR_PAUSE_MS = 30_000;
const CLICK_STILL_CURRENT_MS = 20_000;

const crumbs: string[] = [];
let lastClick: { label: string; at: number } | null = null;
let sent = 0;
// Leaving the page cancels its requests; those are not errors.
let leaving = false;
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => { leaving = true; });
  window.addEventListener("pagehide", () => { leaving = true; });
  window.addEventListener("pageshow", () => { leaving = false; });
}
const recent = new Map<string, number>();

function push(crumb: string) {
  crumbs.push(crumb.slice(0, 200));
  if (crumbs.length > MAX_CRUMBS) crumbs.shift();
}

/** A page was opened. */
export function notePage(path: string) {
  push(`Opened ${path}`);
}

/** The label of what was pressed: its visible words or its accessible name, one short line. */
function labelOf(el: Element): string {
  const named = el.getAttribute("aria-label") || el.getAttribute("title");
  const text = named || (el as HTMLElement).innerText || el.textContent || "";
  return text.replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Remembers buttons and links pressed (capture phase, so nothing can stop it). */
export function trackClicks(): () => void {
  const onClick = (e: MouseEvent) => {
    const target = e.target instanceof Element ? e.target.closest("button, a, [role=button], [role=menuitem], [role=tab], summary") : null;
    if (!target) return;
    const label = labelOf(target);
    if (!label) return;
    lastClick = { label, at: Date.now() };
    push(`Clicked “${label}”`);
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

/** The button pressed in the last few seconds: sent with API calls so server errors say what was being done. */
export function currentAction(): string | null {
  if (!lastClick || Date.now() - lastClick.at > CLICK_STILL_CURRENT_MS) return null;
  return lastClick.label;
}

/** The screen, without the business's part of the address. */
export function currentPage(): string {
  if (typeof window === "undefined") return "";
  return (window.location.pathname + window.location.search).slice(0, 250);
}

export type ErrorReport = {
  kind: "crash" | "request" | "promise";
  name?: string;
  message: string;
  stack?: string;
  method?: string;
  path?: string;
  status?: number;
};

/** Sends one error. Repeats of the same error are paused, and a page sends at most a few. */
export function reportError(report: ErrorReport) {
  if (typeof window === "undefined") return;
  if (!report.message || leaving || sent >= MAX_REPORTS_PER_PAGE_LOAD) return;
  const key = `${report.kind}|${report.name}|${report.message}|${report.path ?? ""}`;
  const last = recent.get(key);
  if (last && Date.now() - last < SAME_ERROR_PAUSE_MS) return;
  recent.set(key, Date.now());
  sent++;

  const body = {
    ...report,
    message: report.message.slice(0, 2000),
    name: report.name?.slice(0, 190),
    stack: report.stack?.slice(0, 15000),
    page: currentPage(),
    url: window.location.href.slice(0, 500),
    action: currentAction() ? `Clicked “${currentAction()}”` : undefined,
    breadcrumbs: [...crumbs],
    app_version: "web",
    platform: "web",
    device: {
      browser: navigator.userAgent.slice(0, 120),
      screen: `${window.innerWidth}×${window.innerHeight}`,
      online: navigator.onLine ? "yes" : "no",
      language: navigator.language,
    },
  };

  try {
    void fetch(`${basePath()}/api/backend/errors/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: JSON.stringify(body),
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* reporting must never break anything */
  }
}

/** Noise from the browser itself or its extensions, not from PatoPro. */
function ignorable(message: string, source?: string): boolean {
  if (source && /^(chrome|moz|safari|safari-web)-extension:/.test(source)) return true;
  return /ResizeObserver loop|Script error\.?$|Non-Error promise rejection captured|AbortError|The user aborted a request|cancelled|Load failed$/i.test(message);
}

/** Catches errors nothing else caught: crashes in code, and promises that failed with no one listening. */
export function installGlobalHandlers(isApiError: (e: unknown) => boolean): () => void {
  const onError = (e: ErrorEvent) => {
    const message = e.error instanceof Error ? e.error.message : e.message;
    if (!message || ignorable(message, e.filename)) return;
    reportError({ kind: "crash", name: e.error instanceof Error ? e.error.name : "Error", message, stack: e.error instanceof Error ? e.error.stack : `${e.filename}:${e.lineno}:${e.colno}` });
  };
  const onRejection = (e: PromiseRejectionEvent) => {
    const reason = e.reason;
    if (isApiError(reason)) return; // the server already recorded what it refused
    const message = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "";
    if (!message || ignorable(message)) return;
    reportError({ kind: "promise", name: reason instanceof Error ? reason.name : "UnhandledRejection", message, stack: reason instanceof Error ? reason.stack : undefined });
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
