import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import Overview from '@/pages/overview';
import CalendarPage from '@/pages/calendar';
import Schoolwork from '@/pages/schoolwork';
import Manage from '@/pages/manage';
import SettingsPage from '@/pages/settings';
import Display from '@/pages/display';
import { AppShell } from '@/components/app-shell';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } } });

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', localStorage.getItem('sakina-theme') !== 'light');
}

function Router() {
  const [location] = useLocation();
  if (location === '/display') {
    return (
      <RoutedErrorBoundary>
        <Display />
      </RoutedErrorBoundary>
    );
  }
  return (
    <AppShell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Overview} />
          <Route path="/calendar" component={CalendarPage} />
          <Route path="/schoolwork" component={Schoolwork} />
          <Route path="/manage" component={Manage} />
          <Route path="/settings" component={SettingsPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </AppShell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
