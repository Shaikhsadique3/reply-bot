import { useState, useEffect, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { format, parseISO } from "date-fns";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend
} from "recharts";
import {
  Play, Square, Settings2, RefreshCw, MessageSquare, Target, AlertTriangle, Activity,
  Zap, ShieldCheck, Clock, TrendingUp, Pencil, CheckCircle2, XCircle, ChevronDown, ExternalLink, Copy
} from "lucide-react";

import {
  useGetAutomationStatus,
  useGetConfig,
  useUpdateConfig,
  useGetReplyLogs,
  useGetDailyStats,
  useStartAutomation,
  useStopAutomation
} from "@workspace/api-client-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { truncate } from "@/lib/utils";

const VIRAL_REPLY_THRESHOLD = 20;

const configSchema = z.object({
  dailyReplyLimit: z.coerce.number().min(1).max(100),
  minDelayMinutes: z.coerce.number().min(1).max(120),
  maxDelayMinutes: z.coerce.number().min(1).max(180),
  activeHoursStart: z.coerce.number().min(0).max(23),
  activeHoursEnd: z.coerce.number().min(0).max(23),
  searchQueries: z.string().min(1, "At least one query is required"),
});

type OriginalPost = {
  id: number;
  content: string;
  triggerTweetId?: string;
  triggerContext?: string;
  status: string;
  postedAt?: string;
  createdAt?: string;
};

function StatusDot({ running }: { running: boolean }) {
  return (
    <span className="relative flex h-2.5 w-2.5">
      {running && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />}
      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${running ? "bg-green-500" : "bg-slate-500"}`} />
    </span>
  );
}

export default function Dashboard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showConfig, setShowConfig] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [awaitingUrlId, setAwaitingUrlId] = useState<number | null>(null);
  const [postedUrlInput, setPostedUrlInput] = useState("");
  const [savingUrlId, setSavingUrlId] = useState<number | null>(null);

  const handleOpenAndCopy = useCallback(async (id: number, tweetUrl: string | null | undefined, replyContent: string) => {
    try {
      await navigator.clipboard.writeText(replyContent);
      setCopiedId(id);
    } catch {
      toast({ title: "Could not copy", description: "Please copy the reply text manually.", variant: "destructive" });
    }
    if (tweetUrl) {
      window.open(tweetUrl, "_blank", "noopener,noreferrer");
    }
    try {
      await fetch(`/api/automation/logs/${id}/mark-posted`, { method: "POST" });
      queryClient.invalidateQueries({ queryKey: ["getReplyLogs"] });
    } catch {
      // Non-fatal — user already has the reply copied
    }
    setAwaitingUrlId(id);
    setPostedUrlInput("");
  }, [queryClient, toast]);

  const handleSavePostedUrl = useCallback(async (id: number) => {
    const url = postedUrlInput.trim();
    if (!url) { setAwaitingUrlId(null); return; }
    setSavingUrlId(id);
    try {
      const res = await fetch(`/api/automation/logs/${id}/record-reply-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tweetUrl: url }),
      });
      if (res.ok) {
        toast({ title: "Reply tracking enabled", description: "If someone replies to your tweet, it will appear in Conversations." });
        setAwaitingUrlId(null);
        setPostedUrlInput("");
        queryClient.invalidateQueries({ queryKey: ["getReplyLogs"] });
      } else {
        const err = await res.json();
        toast({ title: "Invalid URL", description: err.error || "Please paste a valid X tweet URL.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Failed to save URL.", variant: "destructive" });
    } finally {
      setSavingUrlId(null);
    }
  }, [postedUrlInput, queryClient, toast]);

  const { data: statusData, refetch: refetchStatus } = useGetAutomationStatus({
    query: { refetchInterval: 8000 }
  });
  const { data: logsData } = useGetReplyLogs({ limit: 30 }, {
    query: { refetchInterval: 8000 }
  });
  const { data: statsData } = useGetDailyStats({ query: { refetchInterval: 30000 } });
  const { data: configData } = useGetConfig();

  const { data: postsData } = useQuery<{ posts: OriginalPost[] }>({
    queryKey: ["originalPosts"],
    queryFn: () => fetch("/api/automation/posts?limit=30").then((r) => r.json()),
    refetchInterval: 15000,
  });

  const startEngine = useStartAutomation();
  const stopEngine = useStopAutomation();
  const updateConfig = useUpdateConfig();

  const form = useForm<z.infer<typeof configSchema>>({
    resolver: zodResolver(configSchema),
    defaultValues: {
      dailyReplyLimit: 40,
      minDelayMinutes: 8,
      maxDelayMinutes: 20,
      activeHoursStart: 0,
      activeHoursEnd: 23,
      searchQueries: "SaaS churn\nstartup founder",
    }
  });

  useEffect(() => {
    if (configData) {
      form.reset({
        dailyReplyLimit: configData.dailyReplyLimit || 40,
        minDelayMinutes: configData.minDelayMinutes || 8,
        maxDelayMinutes: configData.maxDelayMinutes || 20,
        activeHoursStart: configData.activeHoursStart ?? 0,
        activeHoursEnd: configData.activeHoursEnd ?? 23,
        searchQueries: (configData.searchQueries || []).join("\n"),
      });
    }
  }, [configData, form]);

  const handleStart = async () => {
    try {
      await startEngine.mutateAsync();
      toast({ title: "Engine Started", description: "Background automation loop initiated." });
      refetchStatus();
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const handleStop = async () => {
    try {
      await stopEngine.mutateAsync();
      toast({ title: "Engine Stopped", description: "Automation loop halted securely." });
      refetchStatus();
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const onSaveConfig = async (values: z.infer<typeof configSchema>) => {
    try {
      await updateConfig.mutateAsync({
        data: {
          dailyReplyLimit: values.dailyReplyLimit,
          minDelayMinutes: values.minDelayMinutes,
          maxDelayMinutes: values.maxDelayMinutes,
          activeHoursStart: values.activeHoursStart,
          activeHoursEnd: values.activeHoursEnd,
          searchQueries: values.searchQueries.split("\n").map(s => s.trim()).filter(Boolean),
        }
      });
      toast({ title: "Configuration Saved", description: "Engine will use new parameters on the next cycle." });
      setShowConfig(false);
    } catch (e: any) {
      toast({ title: "Failed to save", description: e.message, variant: "destructive" });
    }
  };

  const engineStatus = statusData?.engineStatus || "idle";
  const todayStats = statusData?.todayStats || { repliesPosted: 0, tweetsScanned: 0, errorsCount: 0 };
  const pendingViralCount = statusData?.pendingViralCount || 0;
  const originalPostsToday = statusData?.originalPostsTodayCount || 0;
  const logs = logsData?.logs || [];
  const posts = postsData?.posts || [];
  const dailyLimit = configData?.dailyReplyLimit || 40;
  const replyProgress = Math.min((todayStats.repliesPosted / dailyLimit) * 100, 100);

  const chartData = [...(statsData?.stats || [])].reverse().map(s => ({
    name: s.date ? format(parseISO(s.date), 'MMM d') : '',
    replies: s.repliesPosted || 0,
    errors: s.errorsCount || 0,
  }));

  // Only deduct for errors above 3 (minor failures are normal noise)
  const excessErrors = Math.max(0, todayStats.errorsCount - 3);
  const safetyScore = Math.max(0, 100 - excessErrors * 5 - (replyProgress > 95 ? 10 : 0));
  const safetyColor = safetyScore >= 90 ? "text-green-400" : safetyScore >= 60 ? "text-yellow-400" : "text-red-400";
  const safetyLabel = safetyScore >= 90 ? "Safe" : safetyScore >= 60 ? "Caution" : "At Risk";

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 pb-12">

      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-card/40 border border-border p-5 rounded-2xl backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <StatusDot running={engineStatus === "running"} />
          <div>
            <h2 className="text-xl font-display font-bold text-foreground flex items-center gap-2">
              Engine Status
              {engineStatus === "running" ? (
                <Badge variant="running" className="px-2.5 py-0.5 text-xs"><RefreshCw className="w-3 h-3 mr-1 animate-spin" /> Running</Badge>
              ) : engineStatus === "error" ? (
                <Badge variant="destructive" className="px-2.5 py-0.5 text-xs">Error</Badge>
              ) : (
                <Badge variant="secondary" className="px-2.5 py-0.5 text-xs">Idle</Badge>
              )}
            </h2>
            <p className="text-muted-foreground text-xs mt-0.5">
              Active hours: {String(configData?.activeHoursStart ?? 0).padStart(2,'0')}:00–{String(configData?.activeHoursEnd ?? 23).padStart(2,'0')}:59 IST · 72h author cooldown · {VIRAL_REPLY_THRESHOLD}+ replies triggers original post
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setShowConfig(!showConfig)} className="bg-card hover:bg-secondary h-9">
            <Settings2 className="w-4 h-4 mr-2" /> Config
            <ChevronDown className={`w-3 h-3 ml-1 transition-transform ${showConfig ? 'rotate-180' : ''}`} />
          </Button>
          {engineStatus === "running" ? (
            <Button variant="destructive" onClick={handleStop} isLoading={stopEngine.isPending} className="h-9">
              <Square className="w-4 h-4 mr-2" /> Stop
            </Button>
          ) : (
            <Button variant="success" onClick={handleStart} isLoading={startEngine.isPending} className="h-9">
              <Play className="w-4 h-4 mr-2 fill-current" /> Start Engine
            </Button>
          )}
        </div>
      </div>

      {/* Config Panel */}
      <AnimatePresence>
        {showConfig && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <Card className="border-primary/30">
              <CardHeader className="pb-4">
                <CardTitle className="text-base">Engine Configuration</CardTitle>
                <CardDescription className="text-xs">Changes apply on the next cycle. Viral detection triggers when a tweet gets 20+ replies.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={form.handleSubmit(onSaveConfig)} className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">Daily Reply Limit <span className="text-muted-foreground text-xs">(recommended: 20–40)</span></label>
                      <Input type="number" {...form.register("dailyReplyLimit")} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-sm font-medium mb-1.5 block">Min Delay (min)</label>
                        <Input type="number" {...form.register("minDelayMinutes")} />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-1.5 block">Max Delay (min)</label>
                        <Input type="number" {...form.register("maxDelayMinutes")} />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">
                        Active Hours (IST) <span className="text-muted-foreground text-xs">— engine only runs in this window</span>
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-muted-foreground mb-1 block">Start hour (0–23)</label>
                          <Input type="number" min={0} max={23} {...form.register("activeHoursStart")} />
                        </div>
                        <div>
                          <label className="text-[10px] text-muted-foreground mb-1 block">End hour (0–23)</label>
                          <Input type="number" min={0} max={23} {...form.register("activeHoursEnd")} />
                        </div>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-1.5">Default 0–23 = always on. e.g. 8–22 = 8am to 10pm IST only.</p>
                    </div>
                    <div className="rounded-lg border border-border/50 bg-secondary/30 p-3 text-xs text-muted-foreground space-y-1">
                      <p className="font-medium text-foreground">Safety Rules (Always Active)</p>
                      <p>• Author cooldown: 72 hours between same-person replies</p>
                      <p>• Max 2 original posts per day (viral triggers)</p>
                      <p>• Like-before-reply: 40% of the time</p>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Search Queries <span className="text-muted-foreground text-xs">(one per line)</span></label>
                    <Textarea
                      className="font-mono text-xs leading-relaxed h-48"
                      {...form.register("searchQueries")}
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <Button type="submit" isLoading={updateConfig.isPending}>Save Configuration</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats Row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-card to-primary/5 hover:to-primary/15 transition-colors duration-500">
          <CardContent className="p-5">
            <div className="flex justify-between items-start mb-3">
              <p className="text-xs font-medium text-muted-foreground">Replies Today</p>
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                <MessageSquare className="w-4 h-4" />
              </div>
            </div>
            <h3 className="text-3xl font-display font-bold text-foreground">{todayStats.repliesPosted}</h3>
            <div className="mt-3 space-y-1">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>Daily limit</span>
                <span>{todayStats.repliesPosted}/{dailyLimit}</span>
              </div>
              <Progress value={replyProgress} className="h-1" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-card to-purple-500/5 hover:to-purple-500/10 transition-colors duration-500">
          <CardContent className="p-5">
            <div className="flex justify-between items-start mb-3">
              <p className="text-xs font-medium text-muted-foreground">Original Posts</p>
              <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400">
                <Pencil className="w-4 h-4" />
              </div>
            </div>
            <h3 className="text-3xl font-display font-bold text-foreground">{originalPostsToday}</h3>
            <div className="mt-3 border-t border-border pt-2 flex items-center justify-between">
              <p className="text-[10px] text-muted-foreground">Today (max 2/day)</p>
              {pendingViralCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-400 border border-purple-500/20">
                  <Zap className="w-2.5 h-2.5" /> {pendingViralCount} queued
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex justify-between items-start mb-3">
              <p className="text-xs font-medium text-muted-foreground">Tweets Scanned</p>
              <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center text-accent">
                <Target className="w-4 h-4" />
              </div>
            </div>
            <h3 className="text-3xl font-display font-bold text-foreground">{todayStats.tweetsScanned}</h3>
            <p className="text-[10px] text-muted-foreground mt-3 border-t border-border pt-2">High-intent signals searched</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-card to-green-500/5">
          <CardContent className="p-5">
            <div className="flex justify-between items-start mb-3">
              <p className="text-xs font-medium text-muted-foreground">Safety Score</p>
              <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center">
                <ShieldCheck className={`w-4 h-4 ${safetyColor}`} />
              </div>
            </div>
            <h3 className={`text-3xl font-display font-bold ${safetyColor}`}>{safetyScore}</h3>
            <p className="text-[10px] text-muted-foreground mt-3 border-t border-border pt-2">
              Status: <span className={safetyColor}>{safetyLabel}</span> · {todayStats.errorsCount} {todayStats.errorsCount === 1 ? "error" : "errors"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Activity Chart */}
        <Card className="xl:col-span-2 flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              30-Day Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 min-h-[280px]">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} dy={8} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                  <RechartsTooltip
                    cursor={{ fill: 'hsl(var(--secondary))' }}
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: '8px', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="replies" name="Replies" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="errors" name="Errors" fill="hsl(var(--destructive))" radius={[3, 3, 0, 0]} maxBarSize={32} opacity={0.6} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
                <TrendingUp className="w-10 h-10 opacity-20" />
                <p className="text-sm">No activity data yet. Start the engine to begin.</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Safety & Status Panel */}
        <Card className="xl:col-span-1 flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-green-400" />
              Protection Status
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {[
              { label: "Old post filter", desc: "Only tweets < 24h old", active: true },
              { label: "Author cooldown", desc: "72h between same author", active: true },
              { label: "Active hours only", desc: `${String(configData?.activeHoursStart ?? 0).padStart(2,'0')}:00–${String(configData?.activeHoursEnd ?? 23).padStart(2,'0')}:59 IST`, active: true },
              { label: "Like before reply", desc: "40% natural engagement", active: true },
              { label: "Viral detection", desc: `20+ replies → original post`, active: true },
              { label: "Reply-back", desc: "Responds to conversation replies", active: true },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 p-2.5 rounded-lg bg-secondary/30 border border-border/50">
                {item.active ? (
                  <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-muted-foreground shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">{item.label}</p>
                  <p className="text-[10px] text-muted-foreground">{item.desc}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Activity Logs — Replies + Posts Tabs */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            Activity Feed
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Tabs defaultValue="replies" className="w-full">
            <div className="px-6 border-b border-border">
              <TabsList className="h-9 bg-transparent gap-1 mb-0">
                <TabsTrigger value="replies" className="text-xs h-8 rounded-md data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                  <MessageSquare className="w-3 h-3 mr-1.5" /> Replies ({logs.length})
                </TabsTrigger>
                <TabsTrigger value="posts" className="text-xs h-8 rounded-md data-[state=active]:bg-purple-500/10 data-[state=active]:text-purple-400">
                  <Pencil className="w-3 h-3 mr-1.5" /> Original Posts ({posts.length})
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="replies" className="m-0">
              <div className="h-[420px] overflow-y-auto px-6 py-4 space-y-4">
                {logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
                    <MessageSquare className="w-8 h-8 opacity-20" />
                    <p className="text-sm">No replies logged yet.</p>
                  </div>
                ) : (
                  logs.map((log) => {
                    const isPending = log.status === 'pending_manual';
                    return (
                      <div key={log.id} className={`relative pl-4 border-l-2 transition-colors pb-1 ${isPending ? 'border-amber-500/60 hover:border-amber-500' : 'border-border hover:border-primary/50'}`}>
                        <div className={`absolute w-2 h-2 rounded-full -left-[5px] top-1.5 ${isPending ? 'bg-amber-500' : 'bg-primary'}`} />
                        <div className="flex justify-between items-start mb-1">
                          <span className="text-xs font-semibold text-primary">@{log.tweetAuthor}</span>
                          <div className="flex items-center gap-2">
                            {log.status === 'posted' ? (
                              <Badge variant="success" className="text-[10px] px-1.5 py-0 h-4">Posted</Badge>
                            ) : log.status === 'failed' ? (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4">Failed</Badge>
                            ) : isPending ? (
                              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-amber-500/20 text-amber-400 border-amber-500/30">Ready to Post</Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">Pending</Badge>
                            )}
                            <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              {log.createdAt ? format(parseISO(log.createdAt), 'HH:mm') : ''}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground italic mb-2 leading-relaxed">
                          "{truncate(log.tweetContent, 80)}"
                        </p>
                        <div className={`rounded-md p-2.5 border ${isPending ? 'bg-amber-500/5 border-amber-500/20' : 'bg-secondary/50 border-border/50'}`}>
                          <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap">
                            {isPending ? log.replyContent : truncate(log.replyContent, 100)}
                          </p>
                        </div>
                        {isPending && awaitingUrlId !== log.id && (
                          <div className="mt-2 flex gap-2">
                            <Button
                              size="sm"
                              className="h-7 text-[11px] gap-1.5 bg-amber-500 hover:bg-amber-600 text-white"
                              onClick={() => handleOpenAndCopy(log.id, (log as any).tweetUrl, log.replyContent)}
                            >
                              <Copy className="w-3 h-3" /> Copy & Open Tweet <ExternalLink className="w-3 h-3" />
                            </Button>
                          </div>
                        )}
                        {awaitingUrlId === log.id && (
                          <div className="mt-2 space-y-1.5 p-2.5 rounded-md bg-secondary/40 border border-border/60">
                            <p className="text-[11px] text-muted-foreground">
                              After posting, paste your tweet URL below to track replies in Conversations:
                            </p>
                            <div className="flex gap-2">
                              <Input
                                className="h-7 text-xs flex-1"
                                placeholder="https://x.com/yourname/status/123..."
                                value={postedUrlInput}
                                onChange={(e) => setPostedUrlInput(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") handleSavePostedUrl(log.id); }}
                                autoFocus
                              />
                              <Button
                                size="sm"
                                className="h-7 text-[11px] px-3"
                                onClick={() => handleSavePostedUrl(log.id)}
                                disabled={savingUrlId === log.id}
                              >
                                {savingUrlId === log.id ? "Saving..." : "Save"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-[11px] px-2 text-muted-foreground"
                                onClick={() => { setAwaitingUrlId(null); setPostedUrlInput(""); }}
                              >
                                Skip
                              </Button>
                            </div>
                          </div>
                        )}
                        {!isPending && (log as any).ourReplyTweetId && (
                          <p className="text-[10px] text-green-400/70 mt-1 flex items-center gap-1">
                            <CheckCircle2 className="w-2.5 h-2.5" /> Reply tracking active
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </TabsContent>

            <TabsContent value="posts" className="m-0">
              <div className="h-[420px] overflow-y-auto px-6 py-4 space-y-4">
                {posts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-3">
                    <Pencil className="w-8 h-8 opacity-20" />
                    <p className="text-sm text-center">No original posts yet.</p>
                    <p className="text-xs text-center max-w-[260px]">When a tweet gets 20+ replies, the engine automatically posts original thought leadership content.</p>
                  </div>
                ) : (
                  posts.map((post) => (
                    <div key={post.id} className="relative pl-4 border-l-2 border-purple-500/40 hover:border-purple-500/70 transition-colors pb-1">
                      <div className="absolute w-2 h-2 rounded-full bg-purple-500 -left-[5px] top-1.5" />
                      <div className="flex justify-between items-start mb-2">
                        <Badge className="text-[10px] px-1.5 py-0 h-4 bg-purple-500/20 text-purple-400 border-purple-500/20">
                          <Zap className="w-2.5 h-2.5 mr-0.5" /> Viral Trigger
                        </Badge>
                        <div className="flex items-center gap-2">
                          {post.status === 'posted' ? (
                            <Badge variant="success" className="text-[10px] px-1.5 py-0 h-4">Posted</Badge>
                          ) : (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4">Failed</Badge>
                          )}
                          <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {post.createdAt ? format(parseISO(post.createdAt), 'MMM d HH:mm') : ''}
                          </span>
                        </div>
                      </div>
                      {post.triggerContext && (
                        <p className="text-[10px] text-muted-foreground italic mb-2 bg-secondary/30 rounded px-2 py-1">
                          Triggered by: "{truncate(post.triggerContext, 80)}"
                        </p>
                      )}
                      <div className="bg-purple-500/5 border border-purple-500/20 rounded-md p-3">
                        <p className="text-xs text-foreground leading-relaxed whitespace-pre-line">
                          {post.content}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

    </motion.div>
  );
}
