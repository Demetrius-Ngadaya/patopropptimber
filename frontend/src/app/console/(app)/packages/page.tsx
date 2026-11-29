import type { Metadata } from "next";
import { ConsolePlans } from "@/features/console/Plans";

export const metadata: Metadata = { title: "Packages" };

export default function Page() {
  return <ConsolePlans />;
}
