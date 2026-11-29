"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable, PageHeader, Pagination, Panel, SearchInput, Select, type Column } from "@/components/ui";
import { date } from "@/lib/format";
import { useDebounced } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { useConsole, type ConsoleBusiness, type ConsolePlan, type Envelope, type Page } from "@/lib/console";
import { DaysLeft, STATES, StateBadge } from "./shared";

export function ConsoleBusinesses() {
  const t = useT();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [plan, setPlan] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search, 300);

  const { data, isLoading } = useConsole<Page<ConsoleBusiness>>("businesses", { search: q, state, plan, page, per_page: 25 });
  const plans = useConsole<Envelope<{ plans: ConsolePlan[] }>>("plans").data?.data.plans ?? [];

  const columns: Column<ConsoleBusiness>[] = [
    { key: "name", header: t("Business"), render: (b) => (<div><p className="font-medium text-ink-900">{b.name}</p><p className="text-xs text-ink-500">/{b.slug}</p></div>) },
    { key: "owner_name", header: t("Owner"), hideOnMobile: true, render: (b) => (<div><p>{b.owner_name ?? "—"}</p><p className="text-xs text-ink-500">{b.phone ?? ""}</p></div>) },
    { key: "plan.name", header: t("Package"), render: (b) => (<span>{b.plan?.name ?? "—"}{b.billing_cycle === "yearly" && <span className="ml-1 text-xs text-ink-500">({t("yearly")})</span>}</span>) },
    { key: "state", header: t("State"), render: (b) => <StateBadge business={b} />, exportValue: (b) => b.state_label },
    { key: "served_until", header: t("Until"), render: (b) => (<div><p>{date(b.served_until)}</p><p className="text-xs"><DaysLeft days={b.days_left} /></p></div>), exportValue: (b) => b.served_until ?? "" },
    { key: "created_at", header: t("Joined"), hideOnMobile: true, render: (b) => date(b.created_at) },
  ];

  return (
    <>
      <PageHeader title={t("Businesses")} description={t("Every business on patopro.shezoni.com.")} />
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-3">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder={t("Name, address, owner, phone or email")} className="min-w-60 flex-1" />
          <Select value={state} onChange={(e) => { setState(e.target.value); setPage(1); }} className="w-auto">
            <option value="">{t("All states")}</option>
            {STATES.map((s) => <option key={s.value} value={s.value}>{t(s.label)}</option>)}
          </Select>
          <Select value={plan} onChange={(e) => { setPlan(e.target.value); setPage(1); }} className="w-auto">
            <option value="">{t("All packages")}</option>
            {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.data} loading={isLoading} rowKey={(b) => b.id} onRowClick={(b) => router.push(`/console/businesses/${b.id}`)}
          empty={{ title: t("No businesses found") }} totals={false} exportable="patopro-businesses" />
        <div className="p-3"><Pagination meta={data?.meta} onPage={setPage} /></div>
      </Panel>
    </>
  );
}
