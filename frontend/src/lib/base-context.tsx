"use client";

import { createContext, useContext } from "react";

/**
 * The business base ("/duka-la-juma" on the platform, "" on own domains), the same
 * on the server and in the browser so links render identically (see lib/base.ts).
 */
const BaseContext = createContext("");

export function BaseProvider({ base, children }: { base: string; children: React.ReactNode }) {
  return <BaseContext.Provider value={base}>{children}</BaseContext.Provider>;
}

export function useBase(): string {
  return useContext(BaseContext);
}
