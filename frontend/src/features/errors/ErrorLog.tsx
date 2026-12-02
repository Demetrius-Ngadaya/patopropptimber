"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertOctagon, CheckCircle2, Globe, RotateCcw, Server, Smartphone, Timer } from "lucide-react";
import Link from "@/components/ui/Link";
import {
  Badge, Button, DataTable, DescriptionList, ErrorState, Field, Input, Modal, PageHeader, Pagination, Panel, SearchInput, Select, SkeletonPage, Stat, Tabs, Textarea, type Column,
} from "@/components/ui";
import type { ApiError } from "@/lib/api";
import { cn, dateTime } from "@/lib/format";
import { useDebounced } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { useRouter } from "@/lib/navigation";

// ------------------------------------------------------------------ shapes

export type ErrorUser = { id: number | null; name: string; username: string | null; role: string | null; type: string | null };
export type ErrorRow = {
  id: number;
  business: { id: number; name: string | null; slug?: string | null } | null;
  source: "server" | "web" | "mobile" | "background";
  level: "error" | "warning";
  status: number | null;
  code: string | null;
  exception: string | null;
  message: string;
  page: string | null;
  action: string | null;
  user: ErrorUser | null;
  repeats: number;
  occurred_at: string;
  last_seen_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
};
export type ErrorDetail = ErrorRow & {
  message_full: string;
  exception_class: string | null;
  file: string | null;
  line: number | null;
  trace: string | null;
  method: string | null;
  path: string | null;
  route: string | null;
  ip: string | null;
  user_agent: string | null;
  app_version: string | null;
  context: {
    input?: unknown; query?: unknown; branch_id?: string; previous?: string; command?: string;
    kind?: string; request?: { method?: string; path?: string; status?: number }; breadcrumbs?: string[];
    device?: Record<string, string>; url?: string;
  } | null;
  fingerprint: string;
  resolution_note: string | null;
  same: { times: number; people: number; businesses: number | null; first_at: string | null; recent: ErrorRow[] };
};
export type ErrorSummary = { open: number; open_errors: number; today: number; last_7_days: number };
type ListResponse = { data: ErrorRow[]; meta: { current_page: number; last_page: number; per_page: number; total: number }; summary: ErrorSummary };
type Query = Record<string, string | number | undefined>;

/** Where the errors come from: the Console (every business) or System → Errors (this business). */
export type ErrorSourceApi = {
  key: string;
  list: (query: Query, signal?: AbortSignal) => Promise<ListResponse>;
  one: (id: number, signal?: AbortSignal) => Promise<{ data: ErrorDetail }>;
  resolve: (id: number, note: string) => Promise<{ message?: string }>;
  reopen: (id: number) => Promise<{ message?: string }>;
  listHref: string;
  detailHref: (id: number) => string;
  /** The Console: a business column, a business filter and links to the business. */
  businesses?: { options: Array<{ id: number; name: string }>; href: (id: number) => string };
  /** View-only visit (a Console visit in view mode): no solving. */
  readOnly?: boolean;
};

// ------------------------------------------------------------------ small parts

const SOURCES: Record<ErrorRow["source"], { label: string; icon: typeof Server }> = {
  server: { label: "Server", icon: Server },
  web: { label: "Website", icon: Globe },
  mobile: { label: "Phone app", icon: Smartphone },
  background: { label: "Background task", icon: Timer },
};

export function LevelBadge({ row }: { row: Pick<ErrorRow, "level" | "status" | "resolved_at"> }) {
  const t = useT();
  if (row.resolved_at) return <Badge tone="green">{t("Solved")}</Badge>;
  return row.level === "error" ? <Badge tone="red">{t("Crash")}</Badge> : <Badge tone="saffron">{t("Refused")}</Badge>;
}

function SourceLabel({ source }: { source: ErrorRow["source"] }) {
  const t = useT();
  const { label, icon: Icon } = SOURCES[source] ?? SOURCES.server;
  return <span className="inline-flex items-center gap-1 text-xs text-ink-600"><Icon className="size-3.5" />{t(label)}</span>;
}

function Who({ user }: { user: ErrorUser | null }) {
  const t = useT();
  if (!user) return <span className="text-ink-400">{t("Visitor (not signed in)")}</span>;
  return (
    <span className="leading-tight">
      <span className="block text-ink-900">{user.type === "console" ? `${user.name} · ${t("Console")}` : user.name}</span>
      <span className="block text-xs text-ink-500">{[user.role, user.type === "customer" ? t("Customer") : null, user.username].filter(Boolean).join(" · ")}</span>
    </span>
  );
}

function What({ row }: { row: ErrorRow }) {
  return (
    <span className="block max-w-md leading-tight">
      <span className="line-clamp-2 text-ink-900">{row.message}</span>
      <span className="mt-0.5 block text-xs text-ink-500">{[row.exception, row.code, row.status ? `HTTP ${row.status}` : null].filter(Boolean).join(" · ")}</span>
    </span>
  );
}

function When({ row }: { row: ErrorRow }) {
  const t = useT();
  return (
    <span className="whitespace-nowrap text-xs leading-tight">
      <span className="block">{dateTime(row.last_seen_at)}</span>
      {row.repeats > 1 && <span className="block text-ember-600">{t("{n} times", { n: row.repeats })}</span>}
    </span>
  );
}

// ------------------------------------------------------------------ the list

export function ErrorLogList({ source, initialBusinessId }: { source: ErrorSourceApi; initialBusinessId?: string }) {
  const t = useT();
  const router = useRouter();
  const [status, setStatus] = useState<"open" | "solved" | "all">("open");
  const [level, setLevel] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [origin, setOrigin] = useState("");
  const [business, setBusiness] = useState(initialBusinessId ?? "");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search, 300);
  const query: Query = { status, level, source: origin, business_id: business, q, from, to, page, per_page: 50 };

  const list = useQuery<ListResponse, ApiError>({
    queryKey: [source.key, "list", query],
    queryFn: ({ signal }) => source.list(query, signal),
    placeholderData: (prev) => prev,
    refetchInterval: 60_000,
  });
  const summary = list.data?.summary;
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  const columns: Column<ErrorRow>[] = [
    { key: "last_seen_at", header: t("When"), render: (r) => <When row={r} />, exportValue: (r) => r.last_seen_at },
    { key: "level", header: t("Kind"), render: (r) => <LevelBadge row={r} />, exportValue: (r) => (r.resolved_at ? "solved" : r.level) },
    { key: "message", header: t("Error"), render: (r) => <What row={r} />, exportValue: (r) => r.message },
    { key: "user", header: t("Who"), render: (r) => <Who user={r.user} />, exportValue: (r) => r.user?.name ?? "" },
    ...(source.businesses ? [{ key: "business", header: t("Business"), render: (r: ErrorRow) => r.business?.name ?? <span className="text-ink-400">{t("Platform pages")}</span>, exportValue: (r: ErrorRow) => r.business?.name ?? "" }] : []),
    { key: "action", header: t("Doing what"), hideOnMobile: true, render: (r) => (
      <span className="block max-w-xs leading-tight">
        <span className="line-clamp-2 text-ink-800">{r.action ?? "—"}</span>
        {r.page && <span className="mt-0.5 block truncate text-xs text-ink-500">{r.page}</span>}
      </span>
    ), exportValue: (r) => [r.action, r.page].filter(Boolean).join(" · ") },
    { key: "source", header: t("From"), hideOnMobile: true, render: (r) => <SourceLabel source={r.source} />, exportValue: (r) => r.source },
  ];

  return (
    <>
      <PageHeader
        title={t("Errors")}
        description={t("Every error people met: who, which business, when, on which screen and doing what. Only Software Engineers see this.")}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Not solved")} value={summary?.open ?? "—"} tone={summary?.open ? "saffron" : "default"} />
        <Stat label={t("Crashes not solved")} value={summary?.open_errors ?? "—"} tone={summary?.open_errors ? "ember" : "default"} />
        <Stat label={t("Today")} value={summary?.today ?? "—"} />
        <Stat label={t("Last 7 days")} value={summary?.last_7_days ?? "—"} />
      </div>

      <Panel padded={false}>
        <div className="px-3 pt-2">
          <Tabs value={status} onChange={reset(setStatus)} tabs={[
            { value: "open", label: t("Not solved"), count: summary?.open },
            { value: "solved", label: t("Solved") },
            { value: "all", label: t("All") },
          ]} />
        </div>
        <div className="flex flex-wrap items-end gap-2 border-b border-ink-100 p-3">
          <SearchInput value={search} onChange={reset(setSearch)} placeholder={t("Message, person, screen, code…")} className="min-w-56 flex-1" />
          <Select value={level} onChange={(e) => reset(setLevel)(e.target.value)} className="w-auto" aria-label={t("Kind")}>
            <option value="">{t("Crashes and refusals")}</option>
            <option value="error">{t("Crashes only")}</option>
            <option value="warning">{t("Refusals only")}</option>
          </Select>
          <Select value={origin} onChange={(e) => reset(setOrigin)(e.target.value)} className="w-auto" aria-label={t("From")}>
            <option value="">{t("Everywhere")}</option>
            {Object.entries(SOURCES).map(([value, s]) => <option key={value} value={value}>{t(s.label)}</option>)}
          </Select>
          {source.businesses && (
            <Select value={business} onChange={(e) => reset(setBusiness)(e.target.value)} className="w-auto max-w-56" aria-label={t("Business")}>
              <option value="">{t("All businesses")}</option>
              {source.businesses.options.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          )}
          <Input type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} className="w-auto" aria-label={t("From date")} />
          <Input type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} className="w-auto" aria-label={t("To date")} />
        </div>
        {list.error ? <div className="p-4"><ErrorState message={list.error.message} onRetry={() => list.refetch()} /></div> : (
          <DataTable
            columns={columns}
            rows={list.data?.data}
            loading={list.isLoading}
            rowKey={(r) => r.id}
            onRowClick={(r) => router.push(source.detailHref(r.id))}
            empty={{ title: status === "open" ? t("No errors to solve") : t("Nothing here"), message: status === "open" ? t("When someone meets an error it shows up here.") : undefined }}
            totals={false}
            exportable="patopro-errors"
          />
        )}
        <div className="p-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
      </Panel>
    </>
  );
}

// ------------------------------------------------------------------ one error

function Block({ children, className }: { children: React.ReactNode; className?: string }) {
  return <pre className={cn("max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md bg-ink-50 p-3 font-mono text-xs leading-relaxed text-ink-800 ring-1 ring-ink-100", className)}>{children}</pre>;
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

export function ErrorLogDetail({ source, id }: { source: ErrorSourceApi; id: number }) {
  const t = useT();
  const client = useQueryClient();
  const [solving, setSolving] = useState(false);
  const [note, setNote] = useState("");

  const one = useQuery<{ data: ErrorDetail }, ApiError>({
    queryKey: [source.key, "one", id],
    queryFn: ({ signal }) => source.one(id, signal),
  });
  const done = (result: { message?: string }) => {
    if (result.message) toast.success(result.message);
    setSolving(false);
    setNote("");
    void client.invalidateQueries({ queryKey: [source.key] });
  };
  const resolve = useMutation<{ message?: string }, ApiError>({ mutationFn: () => source.resolve(id, note.trim()), onSuccess: done, onError: (e) => toast.error(e.message) });
  const reopen = useMutation<{ message?: string }, ApiError>({ mutationFn: () => source.reopen(id), onSuccess: done, onError: (e) => toast.error(e.message) });

  if (one.isLoading) return <SkeletonPage />;
  if (one.error || !one.data) return <ErrorState message={one.error?.message ?? t("Not found")} onRetry={() => one.refetch()} />;
  const e = one.data.data;
  const ctx = e.context ?? {};
  const request = e.method || e.path ? `${e.method ?? ""} ${e.path ?? ""}`.trim() : ctx.request ? `${ctx.request.method ?? ""} ${ctx.request.path ?? ""}`.trim() : null;
  const device = ctx.device ? Object.entries(ctx.device).map(([k, v]) => `${k}: ${v}`).join(" · ") : null;

  return (
    <>
      <PageHeader
        back={<Link href={source.listHref} className="text-sm text-brand-700 hover:underline">← {t("Errors")}</Link>}
        title={e.exception ? `${e.exception}` : t("Error")}
        description={<span className="flex flex-wrap items-center gap-2"><LevelBadge row={e} /><SourceLabel source={e.source} />{e.code && <Badge>{e.code}</Badge>}{e.status ? <Badge>HTTP {e.status}</Badge> : null}</span>}
        actions={source.readOnly ? undefined : e.resolved_at ? (
          <Button variant="secondary" icon={<RotateCcw className="size-4" />} loading={reopen.isPending} onClick={() => reopen.mutate()}>{t("Open again")}</Button>
        ) : (
          <Button icon={<CheckCircle2 className="size-4" />} onClick={() => setSolving(true)}>{t("Mark as solved")}</Button>
        )}
      />

      <Panel>
        <p className="whitespace-pre-wrap break-words text-[15px] font-medium text-ink-950">{e.message_full}</p>
        {e.resolved_at && (
          <p className="mt-3 rounded-md bg-brand-50 p-3 text-sm text-brand-800 ring-1 ring-brand-100">
            {t("Solved by {name} on {date}.", { name: e.resolved_by ?? "—", date: dateTime(e.resolved_at) })}{e.resolution_note ? ` ${e.resolution_note}` : ""}
          </p>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title={t("Who, where and when")} className="lg:col-span-2">
          <DescriptionList items={[
            ["Who", <Who key="who" user={e.user} />],
            ...(source.businesses ? [["Business", e.business ? <Link key="b" href={source.businesses.href(e.business.id)} className="text-brand-700 hover:underline">{e.business.name}</Link> : t("Platform pages")] as [string, React.ReactNode]] : []),
            ["When", e.repeats > 1 ? `${dateTime(e.occurred_at)} → ${dateTime(e.last_seen_at)} (${t("{n} times", { n: e.repeats })})` : dateTime(e.occurred_at)],
            ["Screen", e.page ?? ctx.url ?? "—"],
            ["Doing what", e.action ?? "—"],
            ["Request", request ? `${request}${e.status ? ` → ${e.status}` : ""}` : "—"],
            ["Server action", e.route ?? ctx.command ?? "—"],
            ["App", e.app_version ?? "—"],
            ["IP address", e.ip ?? "—"],
            ["Device", device ?? e.user_agent ?? "—"],
          ]} />
        </Panel>

        <Panel title={t("The same error")}>
          <div className="grid grid-cols-2 gap-3">
            <Stat label={t("Times")} value={e.same.times} tone={e.same.times > 1 ? "ember" : "default"} />
            <Stat label={t("People")} value={e.same.people} />
            {e.same.businesses !== null && <Stat label={t("Businesses")} value={e.same.businesses} />}
            <Stat label={t("First seen")} value={<span className="text-sm">{dateTime(e.same.first_at)}</span>} />
          </div>
          {e.same.recent.length > 0 && (
            <ul className="mt-4 divide-y divide-ink-100 text-sm">
              {e.same.recent.map((r) => (
                <li key={r.id} className="py-2">
                  <Link href={source.detailHref(r.id)} className="block hover:text-brand-700">
                    <span className="block text-ink-900">{r.user?.name ?? t("Visitor (not signed in)")}{r.business && source.businesses ? ` · ${r.business.name}` : ""}</span>
                    <span className="block text-xs text-ink-500">{dateTime(r.last_seen_at)}{r.repeats > 1 ? ` · ${t("{n} times", { n: r.repeats })}` : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {ctx.breadcrumbs && ctx.breadcrumbs.length > 0 && (
        <Panel title={t("What the person did before the error")}>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-800">
            {ctx.breadcrumbs.map((c, i) => <li key={i}>{c}</li>)}
          </ol>
        </Panel>
      )}

      {(ctx.input !== undefined || ctx.query !== undefined || ctx.previous || ctx.branch_id) && (
        <Panel title={t("What was sent")}>
          <div className="space-y-3">
            {ctx.branch_id && <p className="text-sm text-ink-700">{t("Branch")}: {ctx.branch_id}</p>}
            {ctx.input !== undefined && <Block>{json(ctx.input)}</Block>}
            {ctx.query !== undefined && <Block>{json(ctx.query)}</Block>}
            {ctx.previous && <p className="text-sm text-ink-700">{t("Caused by")}: {ctx.previous}</p>}
            <p className="text-xs text-ink-500">{t("Passwords, codes and tokens are never kept.")}</p>
          </div>
        </Panel>
      )}

      {(e.file || e.trace) && (
        <Panel title={t("Where in the code")}>
          {e.file && <p className="mb-2 font-mono text-sm text-ink-900">{e.file}{e.line ? `:${e.line}` : ""}</p>}
          {e.exception_class && <p className="mb-2 font-mono text-xs text-ink-500">{e.exception_class}</p>}
          {e.trace && <Block>{e.trace}</Block>}
        </Panel>
      )}

      <Modal open={solving} onClose={() => setSolving(false)} title={t("Mark as solved")}
        description={t("Every open copy of this error is marked solved. If it happens again, it comes back.")}
        footer={<>
          <Button variant="secondary" onClick={() => setSolving(false)}>{t("Cancel")}</Button>
          <Button loading={resolve.isPending} onClick={() => resolve.mutate()}>{t("Mark as solved")}</Button>
        </>}>
        <Field label={t("What was done (optional)")}>
          {(field) => <Textarea {...field} rows={3} maxLength={500} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder={t("e.g. Fixed in version 1.4, deployed")} />}
        </Field>
      </Modal>
    </>
  );
}

/** For the side menu. */
export const ErrorsIcon = AlertOctagon;
