import { SignIn, SignUp } from "@clerk/react";
import { Link } from "wouter";
import { basePath } from "@/lib/base";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      {children}
      <Link href="/demo" className="text-sm font-semibold text-muted-foreground hover:text-foreground" data-testid="link-auth-demo">Just looking? View the read-only demo</Link>
    </div>
  );
}

export function SignInPage() {
  return (
    <Frame>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </Frame>
  );
}

export function SignUpPage() {
  return (
    <Frame>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </Frame>
  );
}
