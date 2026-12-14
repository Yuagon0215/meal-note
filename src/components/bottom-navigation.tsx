"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/day/today", section: "/day", label: "今日", icon: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1v-9.5Z" },
  { href: "/calendar", section: "/calendar", label: "カレンダー", icon: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 10h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" },
  { href: "/beast", section: "/beast", label: "PFC", icon: "M3 3v16a2 2 0 0 0 2 2h16M8 16v-4m5 4V8m5 8V5" },
  { href: "/foods", section: "/foods", label: "食品辞書", icon: "M12 7v14m0-14a4 4 0 0 0-4-4H3a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h6a3 3 0 0 1 3 2 3 3 0 0 1 3-2h6a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-5a4 4 0 0 0-4 4Z" },
  { href: "/settings", section: "/settings", label: "設定", icon: "M10 3h4l.6 2.5 1.4.8 2.5-.8 2 3.5-1.9 1.8v1.7l1.9 1.8-2 3.5-2.5-.8-1.4.8L14 20h-4l-.6-2.5-1.4-.8-2.5.8-2-3.5 1.9-1.8v-1.7L3.5 8.7l2-3.5L8 6l1.4-.8L10 3Zm5 8.5a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z" },
];
export function BottomNavigation({ beastMode }: { beastMode: boolean }) {
  const pathname = usePathname();
  const visibleLinks = beastMode ? links : links.filter(({ section }) => section !== "/beast");

  return (
    <nav className={beastMode ? "bottom-nav beast-nav" : "bottom-nav"} aria-label="メインナビゲーション">
      {visibleLinks.map(({ href, section, label, icon }) => {
        const inSection = pathname === section || pathname.startsWith(section + "/");
        return (
          <Link key={href} href={href} aria-current={inSection ? (pathname === href ? "page" : "location") : undefined}>
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20"
              fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d={icon} />
            </svg>
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
