"use client";

import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";
import { useMemo } from "react";
import { stripBase, withBase } from "@/lib/base";
import { useBase } from "@/lib/base-context";

/**
 * useRouter and usePathname that know the business address on the platform:
 * router.push("/admin/sales") goes to "/duka-la-juma/admin/sales", and
 * usePathname() answers "/admin/sales" there, so pages compare paths as before.
 */
export function useRouter(): ReturnType<typeof useNextRouter> {
  const router = useNextRouter();
  const base = useBase();

  return useMemo(() => {
    if (!base) return router;
    return {
      ...router,
      push: (href, options) => router.push(withBase(href, base), options),
      replace: (href, options) => router.replace(withBase(href, base), options),
      prefetch: (href, options) => router.prefetch(withBase(href, base), options),
    };
  }, [router, base]);
}

export function usePathname(): string {
  const pathname = useNextPathname();
  const base = useBase();

  return stripBase(pathname ?? "/", base);
}
