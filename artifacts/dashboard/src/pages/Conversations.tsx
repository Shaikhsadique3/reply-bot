import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { MessageSquareReply, User, CheckCircle2, XCircle, RefreshCw, MessagesSquare, Copy, ExternalLink, ClipboardCheck, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

type ConversationEntry = {
  id: number;
  tweetId: string;
  tweetAuthor: string;
  tweetContent: string;
  replyContent: string;
  status: string;
  errorMessage?: string;
  postedAt?: string;
  ourReplyTweetId?: string;
  tweetUrl?: string;
  source: string;
  createdAt?: string;
};

function useGetConversations() {
  return useQuery<{ conversations: ConversationEntry[]; total: number }>({
    queryKey: ["conversations"],
    queryFn: async () => {
      const res = await fetch("/api/automation/conversations?limit=100");
      if (!res.ok) throw new Error("Failed to fetch conversations");
      return res.json();
    },
    refetchInterval: 30000,
  });
}

function TimeAgo({ dateStr }: { dateStr?: string }) {
  if (!dateStr) return <span className="text-muted-foreground text-xs">—</span>;
  try {
    return (
      <span className="text-xs text-muted-foreground font-mono">
        {format(parseISO(dateStr), "dd MMM, HH:mm")}
      </span>
    );
  } catch {
    return <span className="text-muted-foreground text-xs">—</span>;
  }
}

export default function Conversations() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, refetch, isFetching } = useGetConversations();
  const conversations = data?.conversations ?? [];
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const handleOpenAndCopy = useCallback(async (id: number, tweetUrl: string | null | undefined, replyContent: string) => {
    try {
      await navigator.clipboard.writeText(replyContent);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 3000);
    } catch {
      toast({ title: "Could not copy", description: "Please copy the reply text manually.", variant: "destructive" });
    }
    if (tweetUrl) {
      window.open(tweetUrl, "_blank", "noopener,noreferrer");
    }
    try {
      await fetch(`/api/automation/logs/${id}/mark-posted`, { method: "POST" });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    } catch {
      // Non-fatal
    }
  }, [queryClient, toast]);

  const pendingCount = conversations.filter((c) => c.status === "pending_manual").length;
  const postedCount = conversations.filter((c) => c.status === "posted").length;
  const failedCount = conversations.filter((c) => c.status === "failed").length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold font-display text-foreground flex items-center gap-2">
            <MessagesSquare className="w-6 h-6 text-primary" />
            Reply-Back Conversations
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Conversations where someone replied to our tweet — review and post manually
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="bg-card/60 border-border backdrop-blur-sm">
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Total</p>
            <p className="text-3xl font-bold text-primary font-mono">{conversations.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-amber-500/5 border-amber-500/20 backdrop-blur-sm">
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Ready to Post</p>
            <p className="text-3xl font-bold text-amber-400 font-mono">{pendingCount}</p>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border backdrop-blur-sm">
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Posted</p>
            <p className="text-3xl font-bold text-green-500 font-mono">{postedCount}</p>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border backdrop-blur-sm">
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Failed</p>
            <p className="text-3xl font-bold text-red-500 font-mono">{failedCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Conversation List */}
      <div className="space-y-3">
        {isLoading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-40 rounded-xl bg-card/40 border border-border animate-pulse" />
            ))}
          </div>
        )}

        {!isLoading && conversations.length === 0 && (
          <Card className="bg-card/50 border-border backdrop-blur-sm">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center gap-4">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <MessageSquareReply className="w-8 h-8 text-primary/60" />
              </div>
              <div>
                <p className="text-foreground font-medium mb-1">No reply-back conversations yet</p>
                <p className="text-sm text-muted-foreground max-w-sm">
                  When someone replies to a tweet that our system has responded to,
                  the conversation will appear here ready for you to post manually.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {conversations.map((conv) => {
          const isPending = conv.status === "pending_manual";
          const wasCopied = copiedId === conv.id;
          return (
            <Card
              key={conv.id}
              className={`backdrop-blur-sm transition-colors ${isPending ? 'bg-amber-500/5 border-amber-500/30 hover:border-amber-500/60' : 'bg-card/60 border-border hover:border-primary/30'}`}
            >
              <CardContent className="pt-4 pb-4 space-y-3">
                {/* Header row */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                    <span className="font-semibold text-sm text-foreground font-mono">
                      @{conv.tweetAuthor}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isPending ? (
                      <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 gap-1 text-xs">
                        Ready to Post
                      </Badge>
                    ) : conv.status === "posted" ? (
                      <Badge className="bg-green-500/15 text-green-400 border-green-500/20 gap-1 text-xs">
                        <CheckCircle2 className="w-3 h-3" /> Posted
                      </Badge>
                    ) : (
                      <Badge className="bg-red-500/15 text-red-400 border-red-500/20 gap-1 text-xs">
                        <XCircle className="w-3 h-3" /> Failed
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3" />
                      <TimeAgo dateStr={conv.postedAt ?? conv.createdAt} />
                    </span>
                  </div>
                </div>

                {/* Their reply to our tweet */}
                <div className="rounded-lg bg-secondary/50 border border-border px-3 py-2.5">
                  <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                    <MessageSquareReply className="w-3 h-3" />
                    They replied to our tweet:
                  </p>
                  <p className="text-sm text-foreground leading-relaxed">{conv.tweetContent}</p>
                </div>

                {/* Our reply-back */}
                <div className={`rounded-lg border px-3 py-2.5 ${isPending ? 'bg-amber-500/5 border-amber-500/20' : 'bg-primary/5 border-primary/20'}`}>
                  <p className={`text-xs mb-1 flex items-center gap-1 ${isPending ? 'text-amber-400/70' : 'text-primary/70'}`}>
                    <MessageSquareReply className="w-3 h-3" />
                    {isPending ? "Generated reply (not posted yet):" : "Our reply-back:"}
                  </p>
                  <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{conv.replyContent}</p>
                </div>

                {/* Manual post button */}
                {isPending && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="h-8 text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-white"
                      onClick={() => handleOpenAndCopy(conv.id, conv.tweetUrl, conv.replyContent)}
                    >
                      {wasCopied ? (
                        <><ClipboardCheck className="w-3.5 h-3.5" /> Copied! Open Tweet</>
                      ) : (
                        <><Copy className="w-3.5 h-3.5" /> Copy & Open Tweet <ExternalLink className="w-3.5 h-3.5" /></>
                      )}
                    </Button>
                  </div>
                )}

                {conv.status === "failed" && conv.errorMessage && (
                  <p className="text-xs text-red-400 font-mono">{conv.errorMessage}</p>
                )}

                {conv.ourReplyTweetId && (
                  <p className="text-xs text-muted-foreground font-mono">
                    Tweet ID:{" "}
                    <a
                      href={`https://x.com/i/web/status/${conv.ourReplyTweetId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      {conv.ourReplyTweetId}
                    </a>
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
