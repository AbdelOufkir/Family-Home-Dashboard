import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { CalendarDays, GraduationCap, LayoutGrid, Maximize, Moon, Settings2, SlidersHorizontal, Sun } from "lucide-react";
import { useSettingsQ } from "@/hooks/use-family";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Today", icon: LayoutGrid },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/schoolwork", label: "School", icon: GraduationCap },
  { href: "/manage", label: "Manage", icon: SlidersHorizontal },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem("sakina-theme") !== "light");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("sakina-theme", dark ? "dark" : "light");
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

function Mark() {
  return (
    <svg viewBox="0 0 40 40" className="h-8 w-8 text-primary" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="11" y="11" width="18" height="18" />
      <rect x="11" y="11" width="18" height="18" transform="rotate(45 20 20)" />
      <circle cx="20" cy="20" r="3.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const { data: settings } = useSettingsQ();
  const { dark, toggle } = useTheme();

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-4 py-3 md:px-8">
          <Link href="/" className="flex items-center gap-2.5" data-testid="link-home">
            <Mark />
            <div className="leading-none">
              <div className="font-display text-2xl">Sakina</div>
              <div className="mt-0.5 text-[0.65rem] uppercase tracking-[0.2em] text-muted-foreground" data-testid="text-family-name">
                {settings?.familyName ?? "Household"}
              </div>
            </div>
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex">
            {NAV.map((n) => {
              const active = loc === n.href;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn(
                    "relative rounded-full px-4 py-2 text-sm font-semibold transition-colors",
                    active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                  data-testid={`link-nav-${n.label.toLowerCase()}`}
                >
                  {n.label}
                  {active && <span className="absolute inset-x-4 -bottom-[13px] h-0.5 rounded-full bg-primary" />}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={toggle} aria-label="Toggle theme" className="rounded-full p-2.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" data-testid="button-theme">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link href="/display" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 active:scale-95" data-testid="link-display">
              <Maximize className="h-4 w-4" />
              <span className="hidden sm:inline">Wall display</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-6 md:px-8 md:pb-12">{children}</main>

      <nav className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 rounded-2xl border border-border bg-card/95 p-1.5 shadow-lg backdrop-blur md:hidden">
        {NAV.map((n) => {
          const active = loc === n.href;
          const Icon = n.icon;
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn("flex flex-col items-center gap-0.5 rounded-xl py-2 text-[0.68rem] font-semibold transition", active ? "bg-primary/15 text-primary" : "text-muted-foreground")}
              data-testid={`link-mobile-${n.label.toLowerCase()}`}
            >
              <Icon className="h-5 w-5" />
              {n.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
