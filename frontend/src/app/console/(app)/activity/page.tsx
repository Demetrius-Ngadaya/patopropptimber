import type { Metadata } from "next";
import { ConsoleActivity } from "@/features/console/Activity";

export const metadata: Metadata = { title: "Activity" };

export default function Page() {
  return <ConsoleActivity />;
}
