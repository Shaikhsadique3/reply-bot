import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { format, parseISO } from "date-fns";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer 
} from "recharts";
import { 
  Play, Square, Settings2, RefreshCw, MessageSquare, Target, AlertTriangle, Activity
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
import { useToast } from "@/hooks/use-toast";
import { truncate } from "@/lib/utils";

const configSchema = z.object({
  dailyReplyLimit: z.coerce.number().min(1).max(100),
  minDelayMinutes: z.coerce.number().min(1).max(120),
  maxDelayMinutes: z.coerce.number().min(1).max(180),
  searchQueries: z.string().min(1, "At least one query is required"),
});

export default function Dashboard() {
  const { toast } = useToast();
  const [showConfig, setShowConfig] = useState(false);

  // Data Hooks
  const { data: statusData, refetch: refetchStatus } = useGetAutomationStatus({ 
    query: { refetchInterval: 10000 } 
  });
  const { data: logsData } = useGetReplyLogs({ limit: 20 }, { 
    query: { refetchInterval: 10000 } 
  });
  const { data: statsData } = useGetDailyStats();
  const { data: configData } = useGetConfig();

  // Mutations
  const startEngine = useStartAutomation();
  const stopEngine = useStopAutomation();
  const updateConfig = useUpdateConfig();

  // Config Form
  const form = useForm<z.infer<typeof configSchema>>({
    resolver: zodResolver(configSchema),
    defaultValues: {
      dailyReplyLimit: 30,
      minDelayMinutes: 10,
      maxDelayMinutes: 25,
      searchQueries: "SaaS churn\nstartup founder",
    }
  });

  // Sync config form when data arrives
  useEffect(() => {
    if (configData) {
      form.reset({
        dailyReplyLimit: configData.dailyReplyLimit || 30,
        minDelayMinutes: configData.minDelayMinutes || 10,
        maxDelayMinutes: configData.maxDelayMinutes || 25,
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
          searchQueries: values.searchQueries.split("\n").map(s => s.trim()).filter(Boolean),
        }
      });
      toast({ title: "Configuration Saved", description: "Engine will use new parameters." });
      setShowConfig(false);
    } catch (e: any) {
      toast({ title: "Failed to save", description: e.message, variant: "destructive" });
    }
  };

  const engineStatus = statusData?.engineStatus || "idle";
  const todayStats = statusData?.todayStats || { repliesPosted: 0, tweetsScanned: 0, errorsCount: 0 };
  const logs = logsData?.logs || [];
  
  // Format chart data (reverse to show chronological order left to right if it came descending)
  const chartData = [...(statsData?.stats || [])].reverse().map(s => ({
    name: s.date ? format(parseISO(s.date), 'MMM d') : '',
    replies: s.repliesPosted || 0
  }));

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8 pb-10">
      
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-card/40 border border-border p-5 rounded-2xl backdrop-blur-sm">
        <div>
          <h2 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            System Status
            {engineStatus === "running" ? (
              <Badge variant="running" className="px-3 py-1 text-sm"><RefreshCw className="w-3 h-3 mr-1 animate-spin"/> Running</Badge>
            ) : engineStatus === "error" ? (
              <Badge variant="destructive" className="px-3 py-1 text-sm">Error</Badge>
            ) : (
              <Badge variant="secondary" className="px-3 py-1 text-sm">Idle</Badge>
            )}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Engine evaluates tweets automatically in the background.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            onClick={() => setShowConfig(!showConfig)}
            className="bg-card hover:bg-secondary"
          >
            <Settings2 className="w-4 h-4 mr-2" />
            Config
          </Button>

          {engineStatus === "running" ? (
            <Button variant="destructive" onClick={handleStop} isLoading={stopEngine.isPending}>
              <Square className="w-4 h-4 mr-2" /> Stop Engine
            </Button>
          ) : (
            <Button variant="success" onClick={handleStart} isLoading={startEngine.isPending}>
              <Play className="w-4 h-4 mr-2 fill-current" /> Start Engine
            </Button>
          )}
        </div>
      </div>

      {/* Config Panel Dropdown */}
      <AnimatePresence>
        {showConfig && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <Card className="border-primary/30 shadow-primary/5">
              <CardHeader>
                <CardTitle className="text-lg">Engine Configuration</CardTitle>
                <CardDescription>Adjust behavioral limits and targeting. Changes apply on the next cycle.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={form.handleSubmit(onSaveConfig)} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">Daily Reply Limit</label>
                      <Input type="number" {...form.register("dailyReplyLimit")} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium mb-1.5 block">Min Delay (min)</label>
                        <Input type="number" {...form.register("minDelayMinutes")} />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-1.5 block">Max Delay (min)</label>
                        <Input type="number" {...form.register("maxDelayMinutes")} />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="h-full flex flex-col">
                      <label className="text-sm font-medium mb-1.5 block">Search Queries (One per line)</label>
                      <Textarea 
                        className="flex-1 font-mono text-sm leading-relaxed" 
                        {...form.register("searchQueries")} 
                      />
                    </div>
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-gradient-to-br from-card to-card hover:from-card hover:to-primary/10 transition-colors duration-500">
          <CardContent className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">Replies Posted</p>
                <h3 className="text-4xl font-display font-bold text-foreground">{todayStats.repliesPosted}</h3>
              </div>
              <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                <MessageSquare className="w-6 h-6" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-4 border-t border-border pt-4">Target: {configData?.dailyReplyLimit || 30} per day</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">Tweets Scanned</p>
                <h3 className="text-4xl font-display font-bold text-foreground">{todayStats.tweetsScanned}</h3>
              </div>
              <div className="w-12 h-12 rounded-full bg-accent/20 flex items-center justify-center text-accent">
                <Target className="w-6 h-6" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-4 border-t border-border pt-4">Searching for high-intent signals</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">Errors Today</p>
                <h3 className="text-4xl font-display font-bold text-foreground">{todayStats.errorsCount}</h3>
              </div>
              <div className="w-12 h-12 rounded-full bg-destructive/20 flex items-center justify-center text-destructive">
                <AlertTriangle className="w-6 h-6" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-4 border-t border-border pt-4">Failed posts or search errors</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        
        {/* Activity Chart */}
        <Card className="xl:col-span-2 flex flex-col">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              30-Day Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 min-h-[300px]">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis 
                    dataKey="name" 
                    stroke="hsl(var(--muted-foreground))" 
                    fontSize={12} 
                    tickLine={false} 
                    axisLine={false} 
                    dy={10}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))" 
                    fontSize={12} 
                    tickLine={false} 
                    axisLine={false} 
                  />
                  <RechartsTooltip 
                    cursor={{fill: 'hsl(var(--secondary))'}}
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }}
                    itemStyle={{ color: 'hsl(var(--primary))', fontWeight: 'bold' }}
                  />
                  <Bar dataKey="replies" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                No activity data yet.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Logs List */}
        <Card className="xl:col-span-1 flex flex-col">
          <CardHeader>
            <CardTitle className="text-lg">Recent Actions</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-hidden p-0">
            <div className="h-[300px] overflow-y-auto px-6 pb-6 space-y-4 pr-4">
              {logs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center mt-10">No replies logged yet.</p>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="relative pl-4 border-l-2 border-border pb-1">
                    <div className="absolute w-2 h-2 rounded-full bg-primary -left-[5px] top-1.5" />
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-xs font-medium text-primary">@{log.tweetAuthor}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {log.createdAt ? format(parseISO(log.createdAt), 'HH:mm') : ''}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground italic mb-2 leading-relaxed">
                      "{truncate(log.tweetContent, 60)}"
                    </p>
                    <div className="bg-secondary/50 rounded-md p-2 border border-border">
                      <p className="text-xs text-foreground leading-relaxed">
                        {truncate(log.replyContent, 80)}
                      </p>
                      <div className="mt-2 flex justify-end">
                        {log.status === 'posted' ? (
                          <Badge variant="success" className="text-[10px] px-1.5 py-0 h-4">Posted</Badge>
                        ) : log.status === 'failed' ? (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4">Failed</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">Pending</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

    </motion.div>
  );
}
