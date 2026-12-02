"use client";

import { useState } from "react";
import Link from "@/components/ui/Link";
import { DataTable, PageHeader, Pagination, Panel, Select, type Column } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useConsole, type AuditEntry, type Page } from "@/lib/console";
import { actionLabel } from "./shared";

/** What a log entry's details say, in one short line. */
function summary(a: AuditEntry): string {
  const d = a.details ?? {};
  const lists = ["added", "removed"].filter((k) => Array.isArray(d[k]) && (d[k] as unknown[]).length).map((k) => `${k}: ${(d[k] as string[]).join(", ")}`);
  const parts = ["mode", "reason", "method", "path", "status", "note", "message", "email", "number", "code", "days", "to", "amount"]
    .filter((k) => d[k] !== undefined && d[k] !== null && typeof d[k] !== "object")
    .map((k) => String(d[k]));
  return [...parts, ...lists].join(" · ");
}

export function ConsoleActivity() {
  const t = useT();
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading } = useConsole<Page<AuditEntry>>("activity", { action, page, per_page: 50 });

  const columns: Column<AuditEntry>[] = [
    { key: "created_at", header: t("When"), render: (a) => <span className="text-xs">{dateTime(a.created_at)}</span> },
    { key: "admin", header: t("Who"), render: (a) => a.admin ?? t("Server") },
    { key: "action", header: t("What"), render: (a) => actionLabel(a.action, t), exportValue: (a) => actionLabel(a.action, t) },
    { key: "business", header: t("Business"), render: (a) => a.business ? <Link href={`/console/businesses/${a.business.id}`} className="text-brand-700 hover:underline">{a.business.name}</Link> : "—", exportValue: (a) => a.business?.name ?? "" },
    { key: "details", header: t("Details"), render: (a) => <span className="text-ink-600">{summary(a)}</span>, exportValue: (a) => summary(a) },
    { key: "ip", header: "IP", hideOnMobile: true },
  ];

  return (
    <>
      <PageHeader title={t("Activity")} description={t("Every sign-in and change made in the Console.")} />
      <Panel padded={false}>
        <div className="border-b border-ink-100 p-3">
          <Select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="w-auto">
            <option value="">{t("Everything")}</option>
            <option value="login">{t("Sign-ins")}</option>
            <option value="business.">{t("Businesses")}</option>
            <option value="business.enter">{t("Business visits")}</option>
            <option value="business.inside">{t("Changes inside businesses")}</option>
            <option value="plan.">{t("Packages")}</option>
            <option value="settings.">{t("Settings")}</option>
            <option value="admin.">{t("Console users")}</option>
            <option value="error.">{t("Errors")}</option>
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.data} loading={isLoading} rowKey={(a) => a.id} empty={{ title: t("Nothing yet") }} totals={false} exportable="patopro-console-activity" />
        <div className="p-3"><Pagination meta={data?.meta} onPage={setPage} /></div>
      </Panel>
    </>
  );
}
