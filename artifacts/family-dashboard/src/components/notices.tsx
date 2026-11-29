import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import { Eye, Info, LockKeyhole } from "lucide-react";
import { useSettingsQ } from "@/hooks/use-family";

export function SetupNotice({ compact = false }: { compact?: boolean }) {
  const { data: settings } = useSettingsQ();
  if (!settings?.demo) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/[0.07] px-3.5 py-2.5 text-sm" data-testid="notice-sample">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <p className="text-muted-foreground">
        <span className="font-semibold text-foreground">Example location.</span> Prayer times use a sample location.
        {!compact && (
          <>
            {" "}Set your household location in{" "}
            <Link href="/settings" className="font-semibold text-foreground underline decoration-primary/50 underline-offset-2" data-testid="link-settings-notice">
              Settings
            </Link>{" "}
            and verify times against your local mosque.
          </>
        )}
      </p>
    </div>
  );
}

/** Shows whether this device can change the dashboard. */
export function AccountNotice() {
  const { isSignedIn } = useAuth();
  if (isSignedIn)
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground" data-testid="notice-private">
        <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>Parent mode. Anyone on your network can view the dashboard; only a parent with the PIN can change it.</p>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/[0.07] px-3.5 py-2.5 text-sm" data-testid="notice-demo">
      <Eye className="h-4 w-4 shrink-0 text-primary" />
      <p className="flex-1 text-muted-foreground">
        <span className="font-semibold text-foreground">View only.</span> Enter the parent PIN to change anything.
      </p>
      <Link href="/sign-in" className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground" data-testid="link-demo-signup">Enter PIN</Link>
    </div>
  );
}

export function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="panel mx-auto mt-10 max-w-lg space-y-4 p-8 text-center" data-testid="prompt-sign-in">
      <LockKeyhole className="mx-auto h-8 w-8 text-primary" />
      <h1 className="font-display text-3xl">{what} needs the parent PIN</h1>
      <p className="text-sm text-muted-foreground">Enter the parent PIN to manage the household. The display stays viewable by everyone.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/sign-in" className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" data-testid="link-prompt-sign-in">Enter PIN</Link>
        <Link href="/display" className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-muted" data-testid="link-prompt-demo">Open display</Link>
      </div>
    </div>
  );
}
