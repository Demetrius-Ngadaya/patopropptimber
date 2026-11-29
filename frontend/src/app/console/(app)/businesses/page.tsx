import type { Metadata } from "next";
import { ConsoleBusinesses } from "@/features/console/Businesses";

export const metadata: Metadata = { title: "Businesses" };

export default function Page() {
  return <ConsoleBusinesses />;
}
