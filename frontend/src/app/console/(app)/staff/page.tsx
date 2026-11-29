import type { Metadata } from "next";
import { ConsoleStaff } from "@/features/console/Staff";

export const metadata: Metadata = { title: "Console users" };

export default function Page() {
  return <ConsoleStaff />;
}
