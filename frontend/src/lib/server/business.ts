import "server-only";
import { headers } from "next/headers";

/**
 * Which business a request is for on the platform (patopro.shezoni.com/<business>).
 * proxy.ts reads it from the address and passes it on in the x-business header.
 */
export const BUSINESS_HEADER = "x-business";

export function platformMode(): boolean {
  return process.env.PATOPRO_MODE === "platform";
}

/** The business slug for this request, or null (own-domain installs, the platform's own pages). */
export async function currentBusiness(): Promise<string | null> {
  if (!platformMode()) return null;
  return (await headers()).get(BUSINESS_HEADER);
}

/** "/duka-la-juma" or "". */
export async function currentBase(): Promise<string> {
  const slug = await currentBusiness();
  return slug ? `/${slug}` : "";
}
