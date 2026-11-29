import { ConsoleShell } from "@/features/console/Shell";

export default function ConsoleAppLayout({ children }: { children: React.ReactNode }) {
  return <ConsoleShell>{children}</ConsoleShell>;
}
