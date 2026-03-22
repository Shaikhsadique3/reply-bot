import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { Lock, Twitter, ArrowRight, ShieldCheck, CheckCircle2, AlertCircle } from "lucide-react";
import { useSetCredentials, useGetSession } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const setupSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type SetupFormValues = z.infer<typeof setupSchema>;

export default function Setup() {
  const [, setLocation] = useLocation();
  const [setupStep, setSetupStep] = useState<"idle" | "authenticating" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const { refetch: refetchSession } = useGetSession();
  const setCredentials = useSetCredentials();

  const form = useForm<SetupFormValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: { email: "", password: "" },
  });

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

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-md mx-auto mt-10 md:mt-20"
    >
      <div className="flex justify-center mb-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25">
          <Twitter className="w-8 h-8 text-white" />
        </div>
      </div>

      <Card className="border-border/50">
        <CardHeader className="text-center pb-8">
          <CardTitle className="text-2xl">Connect X Account</CardTitle>
          <CardDescription className="text-base mt-2">
            The engine requires a one-time login to establish a persistent, secure headless session.
          </CardDescription>
        </CardHeader>
        
        <CardContent>
          {setupStep === "success" ? (
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="py-10 flex flex-col items-center text-center"
            >
              <div className="w-16 h-16 rounded-full bg-success/20 flex items-center justify-center mb-4 text-success">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold mb-2">Connection Established!</h3>
              <p className="text-muted-foreground">Redirecting to your dashboard...</p>
            </motion.div>
          ) : setupStep === "authenticating" ? (
            <div className="py-10 flex flex-col items-center text-center">
              <div className="relative w-20 h-20 mb-6">
                <div className="absolute inset-0 rounded-full border-4 border-secondary"></div>
                <div className="absolute inset-0 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
                <ShieldCheck className="absolute inset-0 m-auto text-primary w-8 h-8 animate-pulse" />
              </div>
              <h3 className="text-lg font-bold mb-2">Establishing Secure Session</h3>
              <p className="text-sm text-muted-foreground max-w-[250px]">
                Launching headless browser and bypassing security checks. This takes 30-60 seconds.
              </p>
            </div>
          ) : (
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              {setupStep === "error" && (
                <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 text-destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Authentication Failed</AlertTitle>
                  <AlertDescription>{errorMsg}</AlertDescription>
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
                  Credentials are encrypted using AES-256-GCM before saving to the database. They are only used once to generate persistent session cookies.
                </p>
              </div>

              <Button type="submit" className="w-full h-12 text-base font-semibold group">
                Connect & Initialize Engine
                <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
