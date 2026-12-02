"use client";

import { api } from "@/lib/api";
import { DEVELOPER, useAuth } from "@/lib/auth";
import { Guard } from "@/components/layout/Guard";
import { ErrorLogDetail, ErrorLogList, type ErrorSourceApi } from "./ErrorLog";

/** System → Errors: the Software Engineer's error log for this business. */
function useSystemErrors(): ErrorSourceApi {
  const { user } = useAuth();
  return {
    key: "admin/system/errors",
    list: (query, signal) => api.get("admin/system/errors", query, signal),
    one: (id, signal) => api.get(`admin/system/errors/${id}`, undefined, signal),
    resolve: (id, note) => api.post(`admin/system/errors/${id}/resolve`, { note: note || null }),
    reopen: (id) => api.post(`admin/system/errors/${id}/reopen`),
    listHref: "/admin/system/errors",
    detailHref: (id) => `/admin/system/errors/${id}`,
    readOnly: user?.console_visit?.mode === "view",
  };
}

export function SystemErrors() {
  const source = useSystemErrors();
  return <Guard perm={DEVELOPER}><ErrorLogList source={source} /></Guard>;
}

export function SystemErrorDetail({ id }: { id: string }) {
  const source = useSystemErrors();
  return <Guard perm={DEVELOPER}><ErrorLogDetail source={source} id={Number(id)} /></Guard>;
}
