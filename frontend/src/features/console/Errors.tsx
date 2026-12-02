"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { consoleApi, useConsole, type ConsoleBusiness, type Page } from "@/lib/console";
import { ErrorLogDetail, ErrorLogList, type ErrorSourceApi } from "@/features/errors/ErrorLog";

/** The Console's error log: every business, and the platform's own pages. */
function useConsoleErrors(): ErrorSourceApi {
  const businesses = useConsole<Page<ConsoleBusiness>>("businesses", { per_page: 1000 });
  const options = useMemo(
    () => (businesses.data?.data ?? []).map((b) => ({ id: b.id, name: b.name })).sort((a, b) => a.name.localeCompare(b.name)),
    [businesses.data],
  );

  return {
    key: "console-errors",
    list: (query, signal) => consoleApi.get("errors", query, signal),
    one: (id, signal) => consoleApi.get(`errors/${id}`, undefined, signal),
    resolve: (id, note) => consoleApi.post(`errors/${id}/resolve`, { note: note || null }),
    reopen: (id) => consoleApi.post(`errors/${id}/reopen`),
    listHref: "/console/errors",
    detailHref: (id) => `/console/errors/${id}`,
    businesses: { options, href: (id) => `/console/businesses/${id}` },
  };
}

export function ConsoleErrors() {
  const source = useConsoleErrors();
  const business = useSearchParams().get("business") ?? undefined;
  return <ErrorLogList source={source} initialBusinessId={business} />;
}

export function ConsoleErrorDetail({ id }: { id: string }) {
  const source = useConsoleErrors();
  return <ErrorLogDetail source={source} id={Number(id)} />;
}
