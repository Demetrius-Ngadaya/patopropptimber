import type { Metadata } from "next";
import { ConsoleSettings } from "@/features/console/Settings";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return <ConsoleSettings />;
}
