"use client";
import { BarChart3, CalendarDays, Home, MessagesSquare, PenLine, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [["/app", "Today", Home], ["/app/write", "Write", PenLine], ["/app/calendar", "Calendar", CalendarDays], ["/app/circles", "Circles", MessagesSquare], ["/app/insights", "Insights", BarChart3], ["/app/settings", "Settings", Settings]] as const;
export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="App" className="max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:bg-ink max-lg:pb-[env(safe-area-inset-bottom)]">
      <ul className="flex lg:flex-col lg:gap-1">
        {items.map(([href, label, Icon]) => {
          const on = href === "/app" ? path === href : path.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={on ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-l-lg lg:px-3 lg:text-base ${on ? "font-bold max-lg:bg-paper-pink lg:bg-page" : "max-lg:text-white lg:hover:bg-page/45"}`}>
                <Icon size={20} aria-hidden /> {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
