import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import Conversations from "@/pages/Conversations";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useGetSession } from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

// Components & Pages
import { Layout } from "@/components/Layout";
import Setup from "@/pages/Setup";
import Dashboard from "@/pages/Dashboard";
import MyProduct from "@/pages/MyProduct";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const [location, setLocation] = useLocation();
  const { data: session, isLoading, isError } = useGetSession();

  const isConnected = session?.hasSession && (session as any)?.sessionValid;

  useEffect(() => {
    // Only redirect to /setup when there is no session at all and the user is on a protected page
    // isError (API unreachable) also means no session — redirect to setup
    if (!isLoading && (isError || (session && !session.hasSession)) && location !== "/setup") {
      setLocation("/setup");
    }
    // Do NOT redirect away from /setup when connected — let Setup.tsx show the account info
  }, [session, isLoading, isError, location, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background text-foreground">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p className="text-sm text-muted-foreground animate-pulse">Initializing System...</p>
      </div>
    );
  }

  // API error = treat as no session (server may be starting up or not deployed)
  if (isError && location !== "/setup") return null;

  // Prevent flash of content during redirect (only block if truly no session and not on setup)
  if (!session?.hasSession && location !== "/setup") return null;

  return (
    <Layout>
      <Component />
    </Layout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={() => <ProtectedRoute component={Dashboard} />} />
      <Route path="/conversations" component={() => <ProtectedRoute component={Conversations} />} />
      <Route path="/my-product" component={() => <ProtectedRoute component={MyProduct} />} />
      <Route path="/setup" component={() => <ProtectedRoute component={Setup} />} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
