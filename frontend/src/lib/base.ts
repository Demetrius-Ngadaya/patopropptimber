/**
 * Business addresses on the PatoPro platform: patopro.shezoni.com/<business>/…
 *
 * On the platform every page of a business lives under "/<business>". The
 * server (proxy.ts) serves the normal page and tells the page its base in a
 * <meta name="pp-base">. Links, navigation and API calls add the base with
 * withBase(); code that compares paths removes it with stripBase().
 *
 * On a business's own domain (single mode) the base is "" and nothing changes.
 */

export const BASE_META = "pp-base";
/** Set on the platform's own pages (home, pricing, sign-up), which belong to no business. */
export const PLATFORM_META = "pp-platform";

let cached: string | null = null;

/** "/duka-la-juma" on the platform, "" otherwise. */
export function basePath(): string {
  if (typeof document === "undefined") return "";
  if (cached === null) {
    cached = document.querySelector<HTMLMetaElement>(`meta[name="${BASE_META}"]`)?.content?.replace(/\/+$/, "") ?? "";
  }
  return cached;
}

/**
 * True on patopro.shezoni.com's own pages (no business in the address). Business
 * API calls (settings, session, visits) have no business to answer for there.
 */
export function onPlatformHome(): boolean {
  if (typeof document === "undefined") return false;
  return !basePath() && !!document.querySelector(`meta[name="${PLATFORM_META}"]`);
}

function hasBase(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`) || path.startsWith(`${base}#`);
}

/** "/admin/sales" → "/duka-la-juma/admin/sales" (absolute URLs, "#…" and already-based paths unchanged). */
export function withBase(href: string, base: string = basePath()): string {
  if (!base || !href.startsWith("/") || href.startsWith("//") || hasBase(href, base)) return href;
  return href === "/" ? base : `${base}${href}`;
}

/** "/duka-la-juma/admin/sales" → "/admin/sales". */
export function stripBase(path: string, base: string = basePath()): string {
  if (!base || !hasBase(path, base)) return path;
  const rest = path.slice(base.length);
  return rest === "" || rest.startsWith("?") || rest.startsWith("#") ? `/${rest}` : rest;
}

/**
 * A browser-storage key of this business: on the platform every business shares
 * one site, so the signed-in user, the chosen branch, the till's cart… are kept
 * apart per business. Own-domain installs keep their keys as they were.
 */
export function scoped(key: string): string {
  const base = basePath();
  return base ? `${key}@${base}` : key;
}
