"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { withBase } from "@/lib/base";
import { useBase } from "@/lib/base-context";

type Props = ComponentProps<typeof NextLink>;

/**
 * next/link that keeps the business address on the platform:
 * href="/admin/sales" becomes "/duka-la-juma/admin/sales". Elsewhere it is next/link.
 */
export default function Link({ href, as, ...rest }: Props) {
  const base = useBase();
  const fix = (h: Props["href"]): Props["href"] =>
    typeof h === "string" ? withBase(h, base) : h && typeof h === "object" && typeof h.pathname === "string" ? { ...h, pathname: withBase(h.pathname, base) } : h;

  return <NextLink href={fix(href)} as={as ? fix(as) : undefined} {...rest} />;
}
