import type { Metadata } from "next";
import { ConsoleDashboard } from "@/features/console/Dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function Page() {
  return <ConsoleDashboard />;
}
