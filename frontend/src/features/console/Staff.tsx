"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Badge, Button, DataTable, Field, Input, Modal, PageHeader, Panel, Select, type Column } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { fieldErrors, useAction } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { consoleApi, useConsole, type ConsoleAdmin, type Envelope } from "@/lib/console";
import { useConsoleAdmin } from "./Shell";

export function ConsoleStaff() {
  const t = useT();
  const me = useConsoleAdmin();
  const { data, isLoading } = useConsole<Envelope<ConsoleAdmin[]>>(me.role === "owner" ? "admins" : null);
  const [editing, setEditing] = useState<ConsoleAdmin | "new" | null>(null);

  if (me.role !== "owner") return <p className="text-sm text-ink-600">{t("Only a Console owner can manage Console users.")}</p>;

  const columns: Column<ConsoleAdmin>[] = [
    { key: "name", header: t("Name"), render: (a) => (<div><p className="font-medium">{a.name}{a.id === me.id && <span className="ml-1 text-xs text-ink-500">({t("you")})</span>}</p><p className="text-xs text-ink-500">{a.email}</p></div>) },
    { key: "phone", header: t("Phone") },
    { key: "role", header: t("Role"), render: (a) => <Badge tone={a.role === "owner" ? "navy" : "blue"}>{a.role === "owner" ? t("Owner") : t("Staff")}</Badge> },
    { key: "is_active", header: t("Status"), render: (a) => (a.is_active ? <Badge tone="green">{t("Active")}</Badge> : <Badge tone="red">{t("Switched off")}</Badge>) },
    { key: "last_login_at", header: t("Last sign-in"), render: (a) => dateTime(a.last_login_at) },
  ];

  return (
    <>
      <PageHeader title={t("Console users")} description={t("SHEZONI staff who can sign in here. Staff manage businesses and payments; owners also manage packages, payment settings and Console users.")}
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>{t("Add user")}</Button>} />
      <Panel padded={false}>
        <DataTable columns={columns} rows={data?.data} loading={isLoading} rowKey={(a) => a.id} onRowClick={(a) => setEditing(a)} totals={false} exportable={false} />
      </Panel>
      {editing && <AdminEditor admin={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AdminEditor({ admin, onClose }: { admin: ConsoleAdmin | null; onClose: () => void }) {
  const t = useT();
  const [form, setForm] = useState({ name: admin?.name ?? "", email: admin?.email ?? "", phone: admin?.phone ?? "", role: admin?.role ?? "staff", is_active: admin?.is_active ?? true, password: "" });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const save = useAction(
    () => admin
      ? consoleApi.patch(`admins/${admin.id}`, { name: form.name, phone: form.phone || null, role: form.role, is_active: form.is_active, password: form.password || null })
      : consoleApi.post("admins", { name: form.name, email: form.email, phone: form.phone || null, role: form.role, password: form.password }),
    { invalidate: [["console"]], onSuccess: onClose },
  );
  const errors = fieldErrors(save.error);
  return (
    <Modal open onClose={onClose} title={admin ? t("Edit {name}", { name: admin.name }) : t("Add a Console user")}
      description={t("The sign-in code goes to this phone by SMS and to the email.")}
      footer={<><Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button><Button loading={save.isPending} onClick={() => save.mutate(undefined)}>{t("Save")}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Name")} error={errors.name} required>{(p) => <Input {...p} value={form.name} onChange={(e) => set("name", e.target.value)} />}</Field>
        <Field label={t("Email")} error={errors.email} required>{(p) => <Input {...p} type="email" value={form.email} disabled={Boolean(admin)} onChange={(e) => set("email", e.target.value)} />}</Field>
        <Field label={t("Phone")} error={errors.phone}>{(p) => <Input {...p} value={form.phone} inputMode="tel" onChange={(e) => set("phone", e.target.value)} placeholder="0712 345 678" />}</Field>
        <Field label={t("Role")} error={errors.role}>{(p) => <Select {...p} value={form.role} onChange={(e) => set("role", e.target.value as "owner" | "staff")}><option value="staff">{t("Staff")}</option><option value="owner">{t("Owner")}</option></Select>}</Field>
        <Field label={admin ? t("New password (empty: keep)") : t("Password")} error={errors.password} hint={t("At least 10 characters, letters and numbers.")} required={!admin}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={form.password} onChange={(e) => set("password", e.target.value)} />}
        </Field>
        {admin && (
          <Field label={t("Status")}>{(p) => <Select {...p} value={form.is_active ? "1" : "0"} onChange={(e) => set("is_active", e.target.value === "1")}><option value="1">{t("Active")}</option><option value="0">{t("Switched off")}</option></Select>}</Field>
        )}
      </div>
    </Modal>
  );
}
