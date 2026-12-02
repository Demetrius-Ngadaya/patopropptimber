import type { Metadata } from "next";
import { SystemErrorDetail } from "@/features/errors/SystemErrors";

export const metadata: Metadata = { title: "Error" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SystemErrorDetail id={id} />;
}
