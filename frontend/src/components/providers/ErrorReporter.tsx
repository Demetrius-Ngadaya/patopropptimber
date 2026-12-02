"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ApiError } from "@/lib/api";
import { installGlobalHandlers, notePage, trackClicks } from "@/lib/errors";

/** Sends screen errors to the Software Engineer's error log, with the pages and buttons that led to them. */
export function ErrorReporter() {
  const pathname = usePathname();

  useEffect(() => {
    const stopClicks = trackClicks();
    const stopHandlers = installGlobalHandlers((e) => e instanceof ApiError);
    return () => {
      stopClicks();
      stopHandlers();
    };
  }, []);

  useEffect(() => {
    if (pathname) notePage(pathname);
  }, [pathname]);

  return null;
}
