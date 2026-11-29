import type { Metadata } from "next";
import { ConsolePayments } from "@/features/console/Payments";

export const metadata: Metadata = { title: "Payments" };

export default function Page() {
  return <ConsolePayments />;
}
