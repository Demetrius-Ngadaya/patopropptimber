import type { Metadata } from "next";
import { ConsoleLogin } from "@/features/console/Login";

export const metadata: Metadata = { title: "Sign in" };

export default function ConsoleLoginPage() {
  return <ConsoleLogin />;
}
