import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth, useClerk } from "@clerk/react";
import { CalendarDays, Eye, GraduationCap, LayoutGrid, LogOut, Maximize, Moon, Settings2, SlidersHorizontal, Sun } from "lucide-react";
import { useSettingsQ } from "@/hooks/use-family";
import { useActivePlugins } from "@/hooks/use-plugins";
import { Mark } from "@/components/brand";
import { lockAudio } from "@/lib/audio";
import { basePath } from "@/lib/base";
import { cn } from "@/lib/utils";

export function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem("sakina-theme") !== "light");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("sakina-theme", dark ? "dark" : "light");
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

function useNav(signedIn: boolean) {
  const { ids, data } = useActivePlugins();
  if (!signedIn) return [{ href: "/demo", label: "Demo", icon: Eye }];
  const known = !!data;
  return [
    { href: "/app", label: "Today", icon: LayoutGrid },
    ...(!known || ids.has("family-calendar") ? [{ href: "/calendar", label: "Calendar", icon: CalendarDays }] : []),
    ...(!known || ids.has("schoolwork") ? [{ href: "/schoolwork", label: "School", icon: GraduationCap }] : []),
    { href: "/manage", label: "Manage", icon: SlidersHorizontal },
    { href: "/settings", label: "Settings", icon: Settings2 },
  ];
}

export function SignOutButton({ className }: { className?: string }) {
  const { signOut } = useClerk();
  return (
    <button
      type="button"
      onClick={() => {
        lockAudio();
        void signOut({ redirectUrl: basePath || "/" });
      }}
      className={className}
      data-testid="button-sign-out"
    >
      <LogOut className="h-4 w-4" />
      <span className="hidden sm:inline">Sign out</span>
    </button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const { isSignedIn } = useAuth();
  const signedIn = !!isSignedIn;
  const { data: settings } = useSettingsQ();
  const { dark, toggle } = useTheme();
  const nav = useNav(signedIn);
  const ghost = "inline-flex items-center gap-2 rounded-full p-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground";

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-4 py-3 md:px-8">
          <Link href={signedIn ? "/app" : "/"} className="flex items-center gap-2.5" data-testid="link-home">
            <Mark />
            <div className="leading-none">
              <div className="font-display text-2xl">Sakina</div>
              <div className="mt-0.5 text-[0.65rem] uppercase tracking-[0.2em] text-muted-foreground" data-testid="text-family-name">
                {signedIn ? settings?.familyName ?? "Household" : "Demo household"}
              </div>
            </div>
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex">
            {nav.map((n) => {
              const active = loc === n.href;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn("relative rounded-full px-4 py-2 text-sm font-semibold transition-colors", active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}
                  data-testid={`link-nav-${n.label.toLowerCase()}`}
                >
                  {n.label}
                  {active && <span className="absolute inset-x-4 -bottom-[13px] h-0.5 rounded-full bg-primary" />}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={toggle} aria-label="Toggle theme" className={ghost} data-testid="button-theme">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {signedIn ? (
              <SignOutButton className={ghost} />
            ) : (
              <Link href="/sign-in" className="rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground" data-testid="link-sign-in">
                Sign in
              </Link>
            )}
            <Link href="/display" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 active:scale-95" data-testid="link-display">
              <Maximize className="h-4 w-4" />
              <span className="hidden sm:inline">Wall display</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-6 md:px-8 md:pb-12">{children}</main>

      {nav.length > 1 && (
        <nav className="fixed inset-x-3 bottom-3 z-30 flex rounded-2xl border border-border bg-card/95 p-1.5 shadow-lg backdrop-blur md:hidden">
          {nav.map((n) => {
            const active = loc === n.href;
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn("flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[0.68rem] font-semibold transition", active ? "bg-primary/15 text-primary" : "text-muted-foreground")}
                data-testid={`link-mobile-${n.label.toLowerCase()}`}
              >
                <Icon className="h-5 w-5" />
                {n.label}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
