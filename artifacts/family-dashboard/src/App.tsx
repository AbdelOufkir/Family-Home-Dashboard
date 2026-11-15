import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClerkProvider, useAuth } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Redirect, Route, Switch, useLocation, Router as WouterRouter } from "wouter";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Overview from "@/pages/overview";
import CalendarPage from "@/pages/calendar";
import Schoolwork from "@/pages/schoolwork";
import Manage from "@/pages/manage";
import SettingsPage from "@/pages/settings";
import Display from "@/pages/display";
import Landing from "@/pages/landing";
import Onboarding from "@/pages/onboarding";
import { SignInPage, SignUpPage } from "@/pages/auth";
import { AppShell } from "@/components/app-shell";
import { BootScreen } from "@/components/brand";
import { OnboardingGate, Private } from "@/components/gates";
import { lockAudio } from "@/lib/audio";

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || "/" : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

if (typeof document !== "undefined") {
  document.documentElement.classList.toggle("dark", localStorage.getItem("sakina-theme") !== "light");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#24365e",
    colorForeground: "#1c2233",
    colorMutedForeground: "#5b6274",
    colorDanger: "#b4372f",
    colorBackground: "#fbf8f1",
    colorInput: "#ffffff",
    colorInputForeground: "#1c2233",
    colorNeutral: "#1c2233",
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#fbf8f1] rounded-2xl w-[440px] max-w-full overflow-hidden border border-[#e4dccb] shadow-xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: { fontFamily: "Fraunces, serif", fontSize: "1.75rem", fontWeight: 400, color: "#1c2233" },
    headerSubtitle: "text-[#5b6274]",
    socialButtonsBlockButtonText: "text-[#1c2233] font-semibold",
    formFieldLabel: "text-[#1c2233] font-semibold",
    footerActionLink: "text-[#24365e] font-semibold",
    footerActionText: "text-[#5b6274]",
    dividerText: "text-[#5b6274]",
    identityPreviewEditButton: "text-[#24365e]",
    formFieldSuccessText: "text-[#2f6b4f]",
    alertText: "text-[#1c2233]",
    logoBox: "h-12 justify-center",
    logoImage: "h-12 w-12",
    socialButtonsBlockButton: "border border-[#e4dccb] bg-white",
    formButtonPrimary: "bg-[#24365e] text-[#fbf8f1] rounded-full font-semibold",
    formFieldInput: "border border-[#e4dccb] bg-white",
    footerAction: "justify-center",
    dividerLine: "bg-[#e4dccb]",
    alert: "border border-[#e4dccb] bg-white",
    otpCodeFieldInput: "border border-[#e4dccb] bg-white text-[#1c2233]",
    formFieldRow: "gap-3",
    main: "gap-5",
  },
};

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } } });
}

/** One QueryClient per signed-in identity: remounts on any account change (including first sign-in). */
function AuthScopedQueries({ children }: { children: ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const identity = userId ?? "anonymous";
  const client = useMemo(() => makeClient(), [identity]);
  const prev = useRef<QueryClient | null>(null);
  useEffect(() => {
    const old = prev.current;
    if (old && old !== client) {
      void old.cancelQueries();
      old.clear();
      lockAudio();
    }
    prev.current = client;
  }, [client]);
  if (!isLoaded) return <BootScreen />;
  return (
    <QueryClientProvider key={identity} client={client}>
      {children}
    </QueryClientProvider>
  );
}

function Home() {
  const { isSignedIn } = useAuth();
  return isSignedIn ? <Redirect to="/app" /> : <Landing />;
}

function DisplayRoute() {
  const { isSignedIn } = useAuth();
  if (!isSignedIn) return <Display />;
  return (
    <Private what="Display" shell={false}>
      <Display />
    </Private>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function Routes() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route path="/onboarding">
          <OnboardingGate>
            <Onboarding />
          </OnboardingGate>
        </Route>
        <Route path="/demo">
          <AppShell>
            <Overview demo />
          </AppShell>
        </Route>
        <Route path="/display" component={DisplayRoute} />
        <Route path="/app">
          <Private what="Your dashboard" signedOut="home">
            <Overview />
          </Private>
        </Route>
        <Route path="/calendar">
          <Private what="The family calendar">
            <CalendarPage />
          </Private>
        </Route>
        <Route path="/schoolwork">
          <Private what="Schoolwork">
            <Schoolwork />
          </Private>
        </Route>
        <Route path="/manage">
          <Private what="Household management">
            <Manage />
          </Private>
        </Route>
        <Route path="/settings">
          <Private what="Settings">
            <SettingsPage />
          </Private>
        </Route>
        <Route>
          <AppShell>
            <NotFound />
          </AppShell>
        </Route>
      </Switch>
    </RoutedErrorBoundary>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: "Welcome home", subtitle: "Sign in to your household's Sakina" } },
        signUp: { start: { title: "Create your household", subtitle: "Private to your account, ready in two minutes" } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <AuthScopedQueries>
        <Routes />
      </AuthScopedQueries>
    </ClerkProvider>
  );
}

function App() {
  return (
    <TooltipProvider>
      <WouterRouter base={basePath}>
        <ClerkProviderWithRoutes />
      </WouterRouter>
      <Toaster />
    </TooltipProvider>
  );
}

export default App;
