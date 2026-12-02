import type { Metadata } from "next";
import { ConsoleErrorDetail } from "@/features/console/Errors";

export const metadata: Metadata = { title: "Error" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConsoleErrorDetail id={id} />;
}
