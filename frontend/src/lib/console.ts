"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";

/**
 * The PatoPro Console's API client: /api/console/* (see app/api/console), separate
 * from the business API so a business sign-in and a Console sign-in never mix.
 */
type Query = Record<string, string | number | boolean | null | undefined>;

function buildQuery(query?: Query): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/console/${path.replace(/^\/+/, "")}${buildQuery(query)}`, {
      method,
      headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, {});
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new ApiError(res.status, data);
    // Signed out (expired, switched off): back to the Console sign-in.
    if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("login")) {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/console/login${next && next !== "/console" ? `?next=${encodeURIComponent(next)}` : ""}`);
    }
    throw error;
  }
  return data as T;
}

export const consoleApi = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>("GET", path, undefined, query, signal),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body ?? {}),
};

/** Read from the Console API (react-query, keyed "console/<path>"). */
export function useConsole<T>(path: string | null, query?: Query) {
  return useQuery<T, ApiError>({
    queryKey: ["console", path, query ?? {}],
    queryFn: ({ signal }) => consoleApi.get<T>(path as string, query, signal),
    enabled: Boolean(path),
    placeholderData: (prev) => prev,
  });
}

// ------------------------------------------------------------------ shapes

export type ConsoleAdmin = { id: number; name: string; email: string; phone: string | null; role: "owner" | "staff"; is_active: boolean; last_login_at: string | null; created_at: string | null };

export type BusinessState = "trial" | "active" | "grace" | "read_only" | "suspended" | "archived";

export type ConsoleBusiness = {
  id: number;
  slug: string;
  name: string;
  owner_name: string | null;
  phone: string | null;
  email: string | null;
  plan: { id: number; code: string; name: string } | null;
  billing_cycle: "monthly" | "yearly";
  state: BusinessState;
  state_label: string;
  setup: "provisioning" | "ready" | "failed";
  setup_error: string | null;
  setup_attempts: number;
  trial_ends_at: string | null;
  paid_until: string | null;
  served_until: string | null;
  days_left: number | null;
  suspended_at: string | null;
  suspended_reason: string | null;
  source: string | null;
  url: string;
  created_at: string | null;
};

export type ConsolePayment = {
  id: number;
  number: string;
  plan: string | null;
  billing_cycle: string;
  months: number;
  amount: number;
  currency: string;
  gateway: string;
  method: string | null;
  phone: string | null;
  status: "pending" | "completed" | "failed" | "expired";
  failure_reason: string | null;
  paid_at: string | null;
  period_from: string | null;
  period_to: string | null;
  created_at: string | null;
  business: { id: number; slug: string; name: string } | null;
  gateway_reference: string | null;
  recorded_by: string | null;
  note: string | null;
};

export type ConsolePlan = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  price_monthly: number;
  price_yearly: number;
  currency: string;
  trial_days: number | null;
  features: string[];
  limits: Record<string, number | null>;
  is_active: boolean;
  is_public: boolean;
  is_recommended: boolean;
  sort_order: number;
  businesses_count: number;
};

export type AuditEntry = {
  id: number;
  action: string;
  admin: string | null;
  business: { id: number; slug: string; name: string } | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  created_at: string | null;
};

export type Envelope<T> = { success: boolean; message?: string; data: T };
export type PageMeta = { current_page: number; last_page: number; per_page: number; total: number };
export type Page<T> = { success: boolean; data: T[]; meta: PageMeta };
