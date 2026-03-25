import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  Lock, Twitter, ArrowRight, ShieldCheck, CheckCircle2, AlertCircle,
  Key, ChevronRight, Monitor, LogOut, RefreshCw, User, Clock, Wifi, WifiOff, Plus
} from "lucide-react";
import { useSetCredentials, useGetSession, useImportToken } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

const setupSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const tokenSchema = z.object({
  authToken: z.string().min(10, "Paste a valid auth_token value"),
  xUsername: z.string().optional(),
  xDisplayName: z.string().optional(),
});

type SetupFormValues = z.infer<typeof setupSchema>;
type TokenFormValues = z.infer<typeof tokenSchema>;
type StepState = "idle" | "authenticating" | "success" | "error";

const tokenSteps = [
  { label: "Open x.com in your browser and log in" },
  { label: 'Press F12 → go to "Application" tab → "Cookies" → "https://x.com"' },
  { label: 'Find "auth_token", copy its Value' },
  { label: "Paste it below" },
];

export default function Setup() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [setupStep, setSetupStep] = useState<StepState>("idle");
  const [tokenStep, setTokenStep] = useState<StepState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [tokenError, setTokenError] = useState("");
  const [showReconnect, setShowReconnect] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const { data: session, refetch: refetchSession, isLoading: sessionLoading } = useGetSession({
    query: { refetchInterval: 15000 }
  });
  const setCredentials = useSetCredentials();
  const importToken = useImportToken();

  const disconnectMutation = useMutation({
    mutationFn: () => fetch("/api/automation/session", { method: "DELETE" }).then(r => r.json()),
    onSuccess: () => {
      toast({ title: "Account Disconnected", description: "Session cleared successfully." });
      setConfirmDisconnect(false);
      setShowReconnect(false);
      refetchSession();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to disconnect. Try again.", variant: "destructive" });
    }
  });

  const hasSession = (session as any)?.hasSession;
  const sessionValid = (session as any)?.sessionValid;
  const sessionEmail = (session as any)?.email || "";
  const lastLoginAt = (session as any)?.lastLoginAt;
  const xUsername = (session as any)?.xUsername || "";
  const xDisplayName = (session as any)?.xDisplayName || "";
  const xAvatarUrl = (session as any)?.xAvatarUrl || "";
  const isTokenOnly = sessionEmail === "manual-token@x.com";
  const displayName = xDisplayName || (isTokenOnly ? "X Account" : sessionEmail);
  const handleLabel = xUsername ? `@${xUsername}` : (isTokenOnly ? "Connected via auth_token" : sessionEmail);

  const form = useForm<SetupFormValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: { email: isTokenOnly ? "" : sessionEmail, password: "" },
  });

  const tokenForm = useForm<TokenFormValues>({
    resolver: zodResolver(tokenSchema),
    defaultValues: { authToken: "" },
  });

  useEffect(() => {
    if (sessionEmail && !isTokenOnly && !form.getValues("email")) {
      form.setValue("email", sessionEmail);
    }
  }, [sessionEmail]);

  const onSubmit = async (data: SetupFormValues) => {
    setSetupStep("authenticating");
    setErrorMsg("");
    try {
      const res = await setCredentials.mutateAsync({ data });
      if (res.success) {
        setSetupStep("success");
        await refetchSession();
        setShowReconnect(false);
        setTimeout(() => setLocation("/"), 2000);
      } else {
        setSetupStep("error");
        setErrorMsg(res.message || "Failed to authenticate");
      }
    } catch (err: any) {
      setSetupStep("error");
      setErrorMsg(err?.message || "An unexpected error occurred.");
    }
  };

  const onSubmitToken = async (data: TokenFormValues) => {
    setTokenStep("authenticating");
    setTokenError("");
    try {
      const res = await importToken.mutateAsync({
        authToken: data.authToken.trim(),
        xUsername: data.xUsername?.trim() || undefined,
        xDisplayName: data.xDisplayName?.trim() || undefined,
      });
      if (res.success) {
        setTokenStep("success");
        await refetchSession();
        setShowReconnect(false);
        setTimeout(() => setLocation("/"), 2000);
      } else {
        setTokenStep("error");
        setTokenError(res.message || "Failed to save token");
      }
    } catch (err: any) {
      setTokenStep("error");
      setTokenError(err?.message || "Failed to save token. Try again.");
    }
  };

  // ── CONNECTED STATE ──────────────────────────────────────────────────────
  if (hasSession && !showReconnect) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-lg mx-auto mt-8 md:mt-16 space-y-4"
      >
        {/* Connected Account Card */}
        <Card className="border-border/50 overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-primary via-blue-500 to-indigo-500" />
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Connected Account</CardTitle>
              {sessionValid ? (
                <Badge className="bg-green-500/15 text-green-400 border-green-500/20 gap-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500" />
                  </span>
                  Active
                </Badge>
              ) : (
                <Badge variant="secondary" className="gap-1.5">
                  <WifiOff className="w-3 h-3" /> Inactive
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Account Info */}
            <div className="rounded-xl bg-secondary/40 border border-border/50 p-4 space-y-4">
              {/* Avatar + Name Row */}
              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  {xAvatarUrl ? (
                    <img
                      src={xAvatarUrl}
                      alt={displayName}
                      className="w-14 h-14 rounded-full object-cover border-2 border-border/60"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                        (e.target as HTMLImageElement).nextElementSibling?.removeAttribute("hidden");
                      }}
                    />
                  ) : null}
                  <div
                    className={`w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center ${xAvatarUrl ? "hidden" : ""}`}
                    hidden={!!xAvatarUrl}
                  >
                    {xUsername
                      ? <span className="text-white font-bold text-xl">{xUsername[0].toUpperCase()}</span>
                      : isTokenOnly
                        ? <Key className="w-6 h-6 text-white" />
                        : <User className="w-6 h-6 text-white" />
                    }
                  </div>
                  {/* X logo badge */}
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-black border-2 border-background flex items-center justify-center">
                    <svg viewBox="0 0 24 24" className="w-2.5 h-2.5 fill-white"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.259 5.631zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-foreground text-lg leading-tight truncate">{displayName}</p>
                  <p className="text-sm text-muted-foreground truncate">{handleLabel}</p>
                  <p className="text-xs text-muted-foreground/70 mt-0.5">
                    {isTokenOnly ? "Connected via auth_token" : "Connected via auto-login"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-card/60 border border-border/40 p-3">
                  <p className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
                    <Wifi className="w-3 h-3" /> Session Status
                  </p>
                  <p className={`text-sm font-semibold ${sessionValid ? "text-green-400" : "text-amber-400"}`}>
                    {sessionValid ? "Valid & Active" : "Needs Refresh"}
                  </p>
                </div>
                <div className="rounded-lg bg-card/60 border border-border/40 p-3">
                  <p className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Last Connected
                  </p>
                  <p className="text-sm font-semibold text-foreground">
                    {lastLoginAt
                      ? format(parseISO(lastLoginAt), "MMM d, HH:mm")
                      : "—"
                    }
                  </p>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1 gap-2"
                onClick={() => { setShowReconnect(true); setSetupStep("idle"); setTokenStep("idle"); }}
              >
                <RefreshCw className="w-4 h-4" /> Reconnect
              </Button>

              {confirmDisconnect ? (
                <div className="flex gap-2 flex-1">
                  <Button
                    variant="destructive"
                    className="flex-1 text-xs"
                    onClick={() => disconnectMutation.mutate()}
                    isLoading={disconnectMutation.isPending}
                  >
                    Yes, Disconnect
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 text-xs"
                    onClick={() => setConfirmDisconnect(false)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  className="flex-1 gap-2 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setConfirmDisconnect(true)}
                >
                  <LogOut className="w-4 h-4" /> Disconnect
                </Button>
              )}
            </div>

            {confirmDisconnect && (
              <p className="text-xs text-center text-muted-foreground animate-pulse">
                This will remove the session. The engine will stop working until you reconnect.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Security Info */}
        <Card className="border-border/30 bg-card/30">
          <CardContent className="p-4">
            <div className="flex gap-3 items-start">
              <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium">Session Security</p>
                <p className="text-xs text-muted-foreground">
                  Credentials are encrypted with AES-256-GCM and stored in your private database.
                  Your token is never transmitted to any external service.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Button variant="ghost" className="w-full text-muted-foreground text-xs" onClick={() => setLocation("/")}>
          ← Back to Dashboard
        </Button>
      </motion.div>
    );
  }

  // ── CONNECT / RECONNECT FORM ─────────────────────────────────────────────
  const SuccessScreen = () => (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="py-10 flex flex-col items-center text-center"
    >
      <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mb-4 text-green-500">
        <CheckCircle2 className="w-8 h-8" />
      </div>
      <h3 className="text-xl font-bold mb-2">Session Connected!</h3>
      <p className="text-muted-foreground">Redirecting to your dashboard...</p>
    </motion.div>
  );

  const AuthenticatingScreen = () => (
    <div className="py-10 flex flex-col items-center text-center">
      <div className="relative w-20 h-20 mb-6">
        <div className="absolute inset-0 rounded-full border-4 border-secondary" />
        <div className="absolute inset-0 rounded-full border-4 border-primary border-t-transparent animate-spin" />
        <ShieldCheck className="absolute inset-0 m-auto text-primary w-8 h-8 animate-pulse" />
      </div>
      <h3 className="text-lg font-bold mb-2">Establishing Secure Session</h3>
      <p className="text-sm text-muted-foreground max-w-[250px]">
        Launching headless browser and verifying credentials. This takes 30–60 seconds.
      </p>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-lg mx-auto mt-8 md:mt-16 space-y-4"
    >
      <div className="flex justify-center mb-6">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25">
          <Twitter className="w-8 h-8 text-white" />
        </div>
      </div>

      <Card className="border-border/50">
        <CardHeader className="text-center pb-6">
          <CardTitle className="text-2xl">
            {showReconnect ? "Reconnect Account" : "Connect X Account"}
          </CardTitle>
          <CardDescription className="text-base mt-2">
            {showReconnect
              ? "Connect a new session to replace the existing one."
              : "Choose how to connect. The Token method is faster and more reliable."}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Tabs defaultValue="token">
            <TabsList className="w-full mb-6">
              <TabsTrigger value="token" className="flex-1 gap-2">
                <Key className="w-4 h-4" /> Paste Token
              </TabsTrigger>
              <TabsTrigger value="auto" className="flex-1 gap-2">
                <Monitor className="w-4 h-4" /> Auto Login
              </TabsTrigger>
            </TabsList>

            {/* ── TOKEN TAB ── */}
            <TabsContent value="token">
              {tokenStep === "success" ? <SuccessScreen /> : tokenStep === "authenticating" ? (
                <div className="py-8 flex flex-col items-center text-center">
                  <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4" />
                  <p className="text-sm text-muted-foreground">Saving session token...</p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">How to get your auth_token</p>
                    {tokenSteps.map((s, i) => (
                      <div key={i} className="flex items-start gap-3">
                        <span className="w-5 h-5 shrink-0 rounded-full bg-primary/20 text-primary text-[11px] font-bold flex items-center justify-center mt-0.5">
                          {i + 1}
                        </span>
                        <p className="text-sm text-foreground leading-snug">{s.label}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={tokenForm.handleSubmit(onSubmitToken)} className="space-y-4">
                    {tokenStep === "error" && (
                      <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 text-destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Failed</AlertTitle>
                        <AlertDescription>{tokenError}</AlertDescription>
                      </Alert>
                    )}
                    <div>
                      <label className="text-sm font-medium mb-1.5 block text-muted-foreground">
                        Paste auth_token value
                      </label>
                      <div className="relative">
                        <Textarea
                          placeholder="Paste your auth_token cookie value here..."
                          className="font-mono text-xs resize-none h-20 pr-10"
                          {...tokenForm.register("authToken")}
                        />
                        <Key className="w-4 h-4 absolute right-3 top-3 text-muted-foreground" />
                      </div>
                      {tokenForm.formState.errors.authToken && (
                        <p className="text-xs text-destructive mt-1.5">{tokenForm.formState.errors.authToken.message}</p>
                      )}
                    </div>

                    {/* Optional profile fields */}
                    <div className="rounded-xl border border-border/50 bg-secondary/20 p-4 space-y-3">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5" /> Account Profile (Optional)
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium mb-1 block text-muted-foreground">X Username</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">@</span>
                            <Input
                              placeholder="yourusername"
                              className="pl-7 h-9 text-sm"
                              {...tokenForm.register("xUsername")}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-medium mb-1 block text-muted-foreground">Display Name</label>
                          <Input
                            placeholder="Your Name"
                            className="h-9 text-sm"
                            {...tokenForm.register("xDisplayName")}
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-muted-foreground">Shown on your account card. Helps identify the connected account.</p>
                    </div>

                    <div className="bg-secondary/50 rounded-lg p-3 text-xs text-muted-foreground flex gap-3 border border-border/50">
                      <ShieldCheck className="w-6 h-6 text-primary shrink-0" />
                      <p>Token stored encrypted in your private database. Never transmitted externally.</p>
                    </div>
                    <Button type="submit" className="w-full h-12 text-base font-semibold group" isLoading={importToken.isPending}>
                      Connect with Token
                      <ChevronRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </Button>
                  </form>
                </div>
              )}
            </TabsContent>

            {/* ── AUTO LOGIN TAB ── */}
            <TabsContent value="auto">
              {setupStep === "success" ? <SuccessScreen /> : setupStep === "authenticating" ? (
                <AuthenticatingScreen />
              ) : (
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                  {setupStep === "error" && (
                    <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 text-destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Authentication Failed</AlertTitle>
                      <AlertDescription>
                        {errorMsg}
                        <br />
                        <span className="text-xs opacity-80 mt-1 block">
                          Tip: Switch to the <strong>Paste Token</strong> tab — it always works.
                        </span>
                      </AlertDescription>
                    </Alert>
                  )}
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium mb-1.5 block text-muted-foreground">Email Address</label>
                      <div className="relative">
                        <Input
                          placeholder="founder@startup.com"
                          className="pl-10"
                          {...form.register("email")}
                        />
                        <Twitter className="w-4 h-4 absolute left-3.5 top-3.5 text-muted-foreground" />
                      </div>
                      {form.formState.errors.email && (
                        <p className="text-xs text-destructive mt-1.5">{form.formState.errors.email.message}</p>
                      )}
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1.5 block text-muted-foreground">Password</label>
                      <div className="relative">
                        <Input
                          type="password"
                          placeholder="••••••••••••"
                          className="pl-10"
                          {...form.register("password")}
                        />
                        <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-muted-foreground" />
                      </div>
                      {form.formState.errors.password && (
                        <p className="text-xs text-destructive mt-1.5">{form.formState.errors.password.message}</p>
                      )}
                    </div>
                  </div>
                  <div className="bg-secondary/50 rounded-lg p-4 text-xs text-muted-foreground flex gap-3 border border-border/50">
                    <ShieldCheck className="w-8 h-8 text-primary shrink-0" />
                    <p>Credentials encrypted with AES-256-GCM. Used once to generate persistent session cookies. May take 30–60s.</p>
                  </div>
                  <Button type="submit" className="w-full h-12 text-base font-semibold group">
                    Connect & Initialize Engine
                    <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </form>
              )}
            </TabsContent>
          </Tabs>

          {showReconnect && (
            <Button
              variant="ghost"
              className="w-full mt-4 text-muted-foreground text-xs"
              onClick={() => setShowReconnect(false)}
            >
              ← Back to account info
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
