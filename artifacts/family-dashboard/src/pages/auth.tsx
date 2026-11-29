import { useState, type FormEvent } from "react";
import { Link, Redirect } from "wouter";
import { LockKeyhole } from "lucide-react";
import { useAuth } from "@/lib/auth";

export function SignInPage() {
  const { isSignedIn, pinRequired, signIn } = useAuth();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (isSignedIn) return <Redirect to="/app" />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(await signIn(pin));
    setBusy(false);
  }
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <form onSubmit={submit} className="panel w-full max-w-sm space-y-4 p-8 text-center" data-testid="form-pin">
        <LockKeyhole className="mx-auto h-8 w-8 text-primary" />
        <h1 className="font-display text-3xl">Parent PIN</h1>
        <p className="text-sm text-muted-foreground">
          {pinRequired ? "Enter the PIN to change the dashboard." : "No PIN is set on this device."}
        </p>
        <input
          type="password" inputMode="numeric" autoComplete="current-password" autoFocus
          value={pin} onChange={e => setPin(e.target.value)} aria-label="Parent PIN"
          className="w-full rounded-xl border border-border bg-background px-4 py-3 text-center text-lg tracking-widest"
          data-testid="input-pin"
        />
        {error && <p role="alert" className="text-sm text-destructive" data-testid="text-pin-error">{error}</p>}
        <button type="submit" disabled={busy || !pin}
          className="w-full rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          data-testid="button-pin-submit">
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>
      <Link href="/display" className="text-sm font-semibold text-muted-foreground hover:text-foreground" data-testid="link-auth-display">
        Just looking? Open the display
      </Link>
    </div>
  );
}

export function SignUpPage() {
  return <Redirect to="/sign-in" />;
}
