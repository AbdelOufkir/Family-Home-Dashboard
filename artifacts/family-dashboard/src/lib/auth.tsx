import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { basePath } from "@/lib/base";

/**
 * Parent access for a single-household, self-hosted dashboard.
 * Anyone on the network can view; changing things needs the parent PIN
 * (or nothing, when the server has no PARENT_PIN configured).
 */
interface AuthState { isLoaded: boolean; isSignedIn: boolean; pinRequired: boolean }
interface AuthValue extends AuthState {
  userId: string | null;
  signIn: (pin: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AuthValue | null>(null);
const api = (path: string) => `${basePath}/api${path}`;

async function readStatus(): Promise<AuthState> {
  try {
    const r = await fetch(api("/auth/status"), { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json() as { authenticated: boolean; pinRequired: boolean };
    return { isLoaded: true, isSignedIn: j.authenticated, pinRequired: j.pinRequired };
  } catch {
    return { isLoaded: true, isSignedIn: false, pinRequired: true };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ isLoaded: false, isSignedIn: false, pinRequired: true });
  useEffect(() => { void readStatus().then(setState); }, []);

  const signIn = useCallback(async (pin: string) => {
    const r = await fetch(api("/auth/login"), {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({})) as { error?: string };
      return j.error ?? "Could not sign in.";
    }
    setState(await readStatus());
    return null;
  }, []);
  const signOut = useCallback(async () => {
    await fetch(api("/auth/logout"), { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    setState(await readStatus());
  }, []);

  const value = useMemo<AuthValue>(() => ({
    ...state, userId: state.isSignedIn ? "parent" : null, signIn, signOut,
  }), [state, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
