"use client";

import { createContext, useContext, useState } from "react";
import { usePathname } from "next/navigation";
import { Activity, AlertOctagon, Building2, CreditCard, LayoutDashboard, LogOut, Menu, Package, Settings, ShieldCheck, Users, X } from "lucide-react";
import Link from "@/components/ui/Link";
import { Spinner } from "@/components/ui";
import { PatoProMark } from "@/components/brand/PatoProLogo";
import { LanguageSwitch, ThemeSwitch } from "@/components/layout/PreferenceSwitches";
import { cn } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { consoleApi, useConsole, type ConsoleAdmin, type Envelope } from "@/lib/console";

const AdminContext = createContext<ConsoleAdmin | null>(null);

/** The signed-in Console user. */
export function useConsoleAdmin(): ConsoleAdmin {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error("useConsoleAdmin outside the Console");
  return admin;
}

const NAV = [
  { href: "/console", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/console/businesses", label: "Businesses", icon: Building2 },
  { href: "/console/payments", label: "Payments", icon: CreditCard },
  { href: "/console/packages", label: "Packages", icon: Package },
  { href: "/console/errors", label: "Errors", icon: AlertOctagon },
  { href: "/console/activity", label: "Activity", icon: Activity },
  { href: "/console/settings", label: "Settings", icon: Settings },
  { href: "/console/staff", label: "Console users", icon: Users, owner: true },
];

export function ConsoleShell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useConsole<Envelope<{ admin: ConsoleAdmin; expires_at: string }>>("me");
  const admin = data?.data.admin;

  if (isLoading || !admin) return <Spinner variant="page" label={t("Opening the Console…")} />;

  const signOut = async () => {
    try { await consoleApi.post("logout"); } catch { /* signed out anyway */ }
    window.location.assign("/console/login");
  };

  const nav = NAV.filter((item) => !item.owner || admin.role === "owner");
  const active = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const menu = (
    <nav className="flex flex-1 flex-col gap-0.5 p-3">
      {nav.map(({ href, label, icon: Icon, exact }) => (
        <Link key={href} href={href} onClick={() => setOpen(false)}
          className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
            active(href, exact) ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white")}>
          <Icon className="size-4.5 shrink-0" />{t(label)}
        </Link>
      ))}
    </nav>
  );

  return (
    <AdminContext.Provider value={admin}>
      <div className="flex min-h-dvh bg-ink-50">
        {/* Side menu: always on wide screens, a drawer on phones */}
        <aside className={cn("keep-light fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-night-900 transition-transform lg:static lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-4">
            <PatoProMark className="size-8" />
            <div className="leading-tight">
              <p className="font-semibold text-white">PatoPro Console</p>
              <p className="text-xs text-white/60">SHEZONI</p>
            </div>
            <button type="button" className="ml-auto rounded p-1 text-white/70 lg:hidden" onClick={() => setOpen(false)} aria-label={t("Close menu")}><X className="size-5" /></button>
          </div>
          {menu}
          <div className="border-t border-white/10 p-3 text-xs text-white/60">
            <p className="flex items-center gap-1.5 font-medium text-white/90"><ShieldCheck className="size-3.5" />{admin.name}</p>
            <p className="mt-0.5 truncate">{admin.email} · {admin.role === "owner" ? t("Owner") : t("Staff")}</p>
          </div>
        </aside>
        {open && <button type="button" aria-label={t("Close menu")} className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-ink-100 bg-surface/95 px-4 py-2.5 backdrop-blur">
            <button type="button" className="rounded-lg p-2 text-ink-700 hover:bg-ink-100 lg:hidden" onClick={() => setOpen(true)} aria-label={t("Open menu")}><Menu className="size-5" /></button>
            <span className="hidden text-sm font-medium text-ink-500 sm:inline">{t("SHEZONI staff only")}</span>
            <span className="font-semibold text-ink-900 lg:hidden">PatoPro Console</span>
            <div className="ml-auto flex items-center gap-1">
              <LanguageSwitch compact />
              <ThemeSwitch />
              <button type="button" onClick={signOut} title={t("Sign out")} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-100">
                <LogOut className="size-4" /><span className="hidden sm:inline">{t("Sign out")}</span>
              </button>
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}
