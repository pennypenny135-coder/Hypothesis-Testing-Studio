import { AppProvider } from "@/hooks/useApp";
import { AppShell } from "@/components/layout/AppShell";

export default function HomePage() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
