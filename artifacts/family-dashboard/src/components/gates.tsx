import type { ReactNode } from "react";
import { Redirect } from "wouter";
import { useAuth } from "@clerk/react";
import { useSessionQ } from "@/hooks/use-plugins";
import { BootScreen } from "@/components/brand";
import { ErrorState } from "@/components/bits";
import { AppShell } from "@/components/app-shell";
import { SignInPrompt } from "@/components/notices";

/** Signed-in + onboarded content. Signed-out users get a prompt (or redirect). */
export function Private({ children, what, signedOut = "prompt", shell = true }: { children: ReactNode; what: string; signedOut?: "prompt" | "home" | "sign-in"; shell?: boolean }) {
  const { isSignedIn } = useAuth();
  if (!isSignedIn) {
    if (signedOut === "home") return <Redirect to="/" />;
    if (signedOut === "sign-in") return <Redirect to="/sign-in" />;
    return (
      <AppShell>
        <SignInPrompt what={what} />
      </AppShell>
    );
  }
  return <Onboarded shell={shell}>{children}</Onboarded>;
}

function Onboarded({ children, shell }: { children: ReactNode; shell: boolean }) {
  const session = useSessionQ();
  if (session.isLoading) return <BootScreen />;
  if (session.error || !session.data)
    return (
      <div className="mx-auto max-w-md p-10">
        <ErrorState message="Your household could not be loaded." onRetry={() => session.refetch()} />
      </div>
    );
  if (!session.data.onboarded) return <Redirect to="/onboarding" />;
  return shell ? <AppShell>{children}</AppShell> : <>{children}</>;
}

export function OnboardingGate({ children }: { children: ReactNode }) {
  const { isSignedIn } = useAuth();
  const session = useSessionQ();
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  if (session.isLoading) return <BootScreen />;
  if (session.data?.onboarded) return <Redirect to="/app" />;
  return <>{children}</>;
}
