import type { Metadata } from "next";
import { SystemErrors } from "@/features/errors/SystemErrors";

export const metadata: Metadata = { title: "Errors" };

export default function Page() {
  return <SystemErrors />;
}
