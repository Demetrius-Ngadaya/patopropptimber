"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import Link from "@/components/ui/Link";
import { Button, DataTable, Input, PageHeader, Pagination, Panel, SearchInput, Select, StatusBadge, type Column } from "@/components/ui";
import { dateTime, money } from "@/lib/format";
import { useAction, useDebounced } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { consoleApi, useConsole, type ConsolePayment, type Page } from "@/lib/console";

type PaymentsPage = Page<ConsolePayment> & { summary: { received: number; currency: string } };

export function ConsolePayments() {
  const t = useT();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [gateway, setGateway] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search, 300);
  const { data, isLoading } = useConsole<PaymentsPage>("payments", { search: q, status, gateway, from, to, page, per_page: 25 });
  const check = useAction((id: number) => consoleApi.post(`payments/${id}/check`), { invalidate: [["console"]] });

  const columns: Column<ConsolePayment>[] = [
    { key: "number", header: t("Number"), render: (p) => <span className="font-mono text-xs">{p.number}</span> },
    { key: "business.name", header: t("Business"), render: (p) => p.business ? <Link href={`/console/businesses/${p.business.id}`} className="font-medium text-brand-700 hover:underline">{p.business.name}</Link> : "—", exportValue: (p) => p.business?.name ?? "" },
    { key: "plan", header: t("Package"), render: (p) => `${p.plan ?? "—"}${p.billing_cycle === "yearly" ? ` (${t("yearly")})` : ""}` },
    { key: "amount", header: t("Amount"), align: "right", render: (p) => money(p.amount, p.currency), value: (p) => p.amount, total: false },
    { key: "gateway", header: t("How"), hideOnMobile: true, render: (p) => (<div><p>{p.gateway === "manual" ? t("By hand") : p.gateway}{p.method ? ` · ${p.method}` : ""}</p><p className="text-xs text-ink-500">{p.gateway === "manual" ? `${p.recorded_by ?? ""} · ${p.note ?? ""}` : p.phone}</p></div>) },
    { key: "status", header: t("Status"), render: (p) => (<div><StatusBadge status={p.status} />{p.failure_reason && <p className="mt-0.5 max-w-48 text-xs text-ink-500">{p.failure_reason}</p>}</div>) },
    { key: "created_at", header: t("Date"), render: (p) => <span className="text-xs">{dateTime(p.created_at)}</span> },
    { key: "actions", header: "", render: (p) => p.status === "pending" && p.gateway !== "manual"
      ? <Button size="sm" variant="secondary" icon={<RefreshCw className="size-3.5" />} loading={check.isPending && check.variables === p.id} onClick={(e) => { e.stopPropagation(); check.mutate(p.id); }}>{t("Check now")}</Button>
      : null, exportValue: () => "" },
  ];

  return (
    <>
      <PageHeader title={t("Payments")} description={t("Package payments from every business: AzamPay and Snippe pushes, and payments recorded by hand.")} />
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-3">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder={t("Number, business, phone or reference")} className="min-w-60 flex-1" />
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-auto">
            <option value="">{t("All statuses")}</option>
            <option value="completed">{t("completed")}</option>
            <option value="pending">{t("pending")}</option>
            <option value="failed">{t("failed")}</option>
            <option value="expired">{t("expired")}</option>
          </Select>
          <Select value={gateway} onChange={(e) => { setGateway(e.target.value); setPage(1); }} className="w-auto">
            <option value="">{t("All ways")}</option>
            <option value="azampay">AzamPay</option>
            <option value="snippe">Snippe</option>
            <option value="manual">{t("By hand")}</option>
          </Select>
          <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-auto" aria-label={t("From")} />
          <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-auto" aria-label={t("To")} />
        </div>
        {data && (
          <p className="border-b border-ink-100 px-4 py-2 text-sm text-ink-600">
            {t("Received in this list: {amount}", { amount: money(data.summary.received, data.summary.currency) })}
          </p>
        )}
        <DataTable columns={columns} rows={data?.data} loading={isLoading} rowKey={(p) => p.id} empty={{ title: t("No payments found") }} totals={false} exportable="patopro-payments" />
        <div className="p-3"><Pagination meta={data?.meta} onPage={setPage} /></div>
      </Panel>
    </>
  );
}
