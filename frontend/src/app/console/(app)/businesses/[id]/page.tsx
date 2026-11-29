import type { Metadata } from "next";
import { ConsoleBusinessDetail } from "@/features/console/BusinessDetail";

export const metadata: Metadata = { title: "Business" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConsoleBusinessDetail id={id} />;
}
