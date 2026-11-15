import { Link } from "wouter";
import { ArrowRight, BookOpen, CalendarDays, Clock3, GraduationCap, Monitor, Volume2 } from "lucide-react";
import { Mark } from "@/components/brand";

const MODULES = [
  { icon: Clock3, name: "Clock & prayer times", note: "Calculated for your coordinates and method, next salah counted down." },
  { icon: CalendarDays, name: "Family calendar", note: "Everyone's day on one screen. Import any .ics export." },
  { icon: GraduationCap, name: "Schoolwork", note: "Homework, quizzes and projects, sorted by what is due." },
  { icon: BookOpen, name: "Adhkar, texts & quotes", note: "Rotate wording you choose, with source and translation." },
  { icon: Volume2, name: "Spoken reminders", note: "The wall screen reads upcoming events aloud, once you allow it." },
];

const PREVIEW = [
  ["Fajr", "5:12"],
  ["Dhuhr", "12:58"],
  ["Asr", "4:31"],
  ["Maghrib", "7:44"],
  ["Isha", "9:06"],
];

export default function Landing() {
  return (
    <div className="min-h-[100dvh] overflow-hidden">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-5">
        <Mark />
        <span className="font-display text-2xl">Sakina</span>
        <div className="ml-auto flex items-center gap-1.5">
          <Link href="/sign-in" className="rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground" data-testid="link-landing-sign-in">Sign in</Link>
          <Link href="/sign-up" className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="link-landing-sign-up">Create account</Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
        <div className="rise">
          <div className="eyebrow mb-5">A wall display for Muslim households</div>
          <h1 className="font-display text-[clamp(3rem,7vw,5.75rem)] font-light leading-[0.95] tracking-tight">
            The day, <em className="text-primary">in one calm</em> glance.
          </h1>
          <p className="mt-6 max-w-lg text-lg text-muted-foreground">
            Salah times, the family calendar and the children's schoolwork on a screen by the door. Turn modules on like a magic mirror, put it on a Raspberry Pi, check it from your phone.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/demo" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90 active:scale-95" data-testid="link-view-demo">
              View the demo <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/sign-up" className="inline-flex items-center gap-2 rounded-full border border-border px-6 py-3 font-semibold transition hover:bg-muted" data-testid="link-hero-sign-up">
              Set up your home
            </Link>
          </div>
        </div>

        <div className="rise relative" style={{ animationDelay: "120ms" }}>
          <div className="absolute -inset-10 -z-10 rotate-45 border border-primary/15" />
          <div className="panel p-7">
            <div className="flex items-baseline justify-between">
              <span className="font-display tnum text-7xl font-light">4:18</span>
              <span className="eyebrow">Asr in 13 min</span>
            </div>
            <div className="mt-6 space-y-1">
              {PREVIEW.map(([n, t]) => (
                <div key={n} className={`flex items-center justify-between rounded-xl px-3 py-2 ${n === "Asr" ? "bg-primary text-primary-foreground" : ""}`}>
                  <span className="font-semibold">{n}</span>
                  <span className="font-mono tnum">{t}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-border pt-4 text-sm">
              <div className="eyebrow mb-1">Today together</div>
              <div className="flex justify-between"><span>Swim practice · Yusuf</span><span className="font-mono tnum text-muted-foreground">5:30</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-border/70 bg-card/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <div className="eyebrow mb-3">Modules</div>
            <h2 className="font-display text-4xl leading-tight">Only what your home needs.</h2>
            <p className="mt-3 text-muted-foreground">Each module switches on or off and moves up or down independently. Faith texts start blank; you add the wording and sources you trust.</p>
          </div>
          <ul className="divide-y divide-border">
            {MODULES.map(({ icon: Icon, name, note }) => (
              <li key={name} className="flex gap-4 py-4">
                <Icon className="mt-1 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <div className="font-semibold">{name}</div>
                  <div className="text-sm text-muted-foreground">{note}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <ol className="grid gap-8 md:grid-cols-[1fr_1fr_1.3fr]">
          {[
            ["Create an account", "Your household is private and starts empty, no sample people or events."],
            ["Set place & prayer method", "Enter coordinates or use the device location, choose your calculation method."],
            ["Open the display", "Sign in with the same account on the Pi or tablet and go full screen."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="font-display text-5xl font-light text-primary">{i + 1}</span>
              <div>
                <div className="font-semibold">{t}</div>
                <p className="text-sm text-muted-foreground">{d}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary px-7 py-6 text-primary-foreground">
          <div className="flex items-center gap-3">
            <Monitor className="h-6 w-6" />
            <span className="font-display text-2xl">See it as a wall display first.</span>
          </div>
          <Link href="/display" className="rounded-full bg-primary-foreground px-5 py-2.5 font-semibold text-primary" data-testid="link-landing-display">Open demo display</Link>
        </div>
      </section>
      <footer className="mx-auto max-w-6xl px-5 pb-10 text-xs text-muted-foreground">Prayer times are calculated; always verify with your local mosque.</footer>
    </div>
  );
}
