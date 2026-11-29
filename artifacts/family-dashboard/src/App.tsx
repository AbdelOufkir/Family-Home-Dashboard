import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/lib/auth";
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
import Onboarding from "@/pages/onboarding";
import { SignInPage, SignUpPage } from "@/pages/auth";
import { AppShell } from "@/components/app-shell";
import { BootScreen } from "@/components/brand";
import { OnboardingGate, Private } from "@/components/gates";
import { lockAudio } from "@/lib/audio";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

if (typeof document !== "undefined") {
  document.documentElement.classList.toggle("dark", localStorage.getItem("sakina-theme") !== "light");
}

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
  return <Redirect to={isSignedIn ? "/app" : "/display"} />;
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

function AppRoutes() {
  return (
    <AuthProvider>
      <AuthScopedQueries>
        <Routes />
      </AuthScopedQueries>
    </AuthProvider>
  );
}

function App() {
  return (
    <TooltipProvider>
      <WouterRouter base={basePath}>
        <AppRoutes />
      </WouterRouter>
      <Toaster />
    </TooltipProvider>
  );
}

export default App;
