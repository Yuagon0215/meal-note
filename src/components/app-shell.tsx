import Link from "next/link";
import type { ReactNode } from "react";
import { BottomNavigation } from "@/components/bottom-navigation";

export function AppShell({
  children, beastMode, account,
}: {
  children: ReactNode;
  beastMode: boolean;
  account?: ReactNode;
}) {
  return <div className="app-shell">
    <header className="topbar">
      <Link href="/day/today" className="brand">Meal Note</Link>
      <div className="top-actions">{account}</div>
    </header>
    <main className="app-main" data-app-scroll>
      {children}
    </main>
    <BottomNavigation beastMode={beastMode} />
  </div>;
}
