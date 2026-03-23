import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import {
  Lock, Twitter, ArrowRight, ShieldCheck, CheckCircle2, AlertCircle,
  Key, Copy, ChevronRight, Monitor
} from "lucide-react";
import { useSetCredentials, useGetSession, useImportToken } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const setupSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const tokenSchema = z.object({
  authToken: z.string().min(10, "Paste a valid auth_token value"),
});

type SetupFormValues = z.infer<typeof setupSchema>;
type TokenFormValues = z.infer<typeof tokenSchema>;

type StepState = "idle" | "authenticating" | "success" | "error";

const steps = [
  { label: "Open x.com in your browser and log in" },
  { label: 'Press F12 to open DevTools → go to "Application" tab' },
  { label: 'On the left expand "Cookies" → click "https://x.com"' },
  { label: 'Find the cookie named "auth_token", double-click its Value to copy it' },
  { label: "Paste it in the box below" },
];

export default function Setup() {
  const [, setLocation] = useLocation();
  const [setupStep, setSetupStep] = useState<StepState>("idle");
  const [tokenStep, setTokenStep] = useState<StepState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [tokenError, setTokenError] = useState("");

  const { data: session, refetch: refetchSession } = useGetSession();
  const setCredentials = useSetCredentials();
  const importToken = useImportToken();

  const savedEmail = (session as any)?.email && (session as any).email !== "manual-token@x.com"
    ? (session as any).email : "";

  const form = useForm<SetupFormValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: { email: savedEmail, password: "" },
  });

  const tokenForm = useForm<TokenFormValues>({
    resolver: zodResolver(tokenSchema),
    defaultValues: { authToken: "" },
  });

  // Pre-fill email when session data loads
  useEffect(() => {
    if (savedEmail && !form.getValues("email")) {
      form.setValue("email", savedEmail);
    }
  }, [savedEmail]);

  const onSubmit = async (data: SetupFormValues) => {
    setSetupStep("authenticating");
    setErrorMsg("");
    try {
      const res = await setCredentials.mutateAsync({ data });
      if (res.success) {
        setSetupStep("success");
        await refetchSession();
        setTimeout(() => setLocation("/"), 2000);
      } else {
        setSetupStep("error");
        setErrorMsg(res.message || "Failed to authenticate");
      }
    } catch (err: any) {
      setSetupStep("error");
      setErrorMsg(err?.message || "An unexpected error occurred during connection.");
    }
  };

  const onSubmitToken = async (data: TokenFormValues) => {
    setTokenStep("authenticating");
    setTokenError("");
    try {
      const res = await importToken.mutateAsync(data.authToken.trim());
      if (res.success) {
        setTokenStep("success");
        await refetchSession();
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
        <div className="absolute inset-0 rounded-full border-4 border-secondary"></div>
        <div className="absolute inset-0 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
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
      className="max-w-lg mx-auto mt-8 md:mt-16"
    >
      <div className="flex justify-center mb-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25">
          <Twitter className="w-8 h-8 text-white" />
        </div>
      </div>

      <Card className="border-border/50">
        <CardHeader className="text-center pb-6">
          <CardTitle className="text-2xl">Connect X Account</CardTitle>
          <CardDescription className="text-base mt-2">
            Choose how to connect your account. The Token method is faster and more reliable.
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
                  {/* Step-by-step instructions */}
                  <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">How to get your auth_token</p>
                    {steps.map((s, i) => (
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

                    <div className="bg-secondary/50 rounded-lg p-3 text-xs text-muted-foreground flex gap-3 border border-border/50">
                      <ShieldCheck className="w-6 h-6 text-primary shrink-0" />
                      <p>The token is stored encrypted in your private database and never transmitted externally.</p>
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
                          Tip: If auto-login keeps failing, switch to the <strong>Paste Token</strong> tab — it always works.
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
                    <p>
                      Credentials are encrypted using AES-256-GCM. Used once to generate persistent session cookies.
                      Note: Auto-login may take 30–60s and can fail if X shows a CAPTCHA.
                    </p>
                  </div>

                  <Button type="submit" className="w-full h-12 text-base font-semibold group">
                    Connect & Initialize Engine
                    <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </form>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </motion.div>
  );
}
