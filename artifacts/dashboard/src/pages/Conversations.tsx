import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { MessageSquareReply, User, CheckCircle2, XCircle, RefreshCw, MessagesSquare } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const { data, isLoading, refetch, isFetching } = useGetConversations();
  const conversations = data?.conversations ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold font-display text-foreground flex items-center gap-2">
            <MessagesSquare className="w-6 h-6 text-primary" />
            Reply-Back Conversations
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Conversations where someone replied to our tweet and we replied back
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
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <Card className="bg-card/60 border-border backdrop-blur-sm">
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Total Reply-Backs</p>
            <p className="text-3xl font-bold text-primary font-mono">{conversations.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border backdrop-blur-sm">
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Successful</p>
            <p className="text-3xl font-bold text-green-500 font-mono">
              {conversations.filter((c) => c.status === "posted").length}
            </p>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border backdrop-blur-sm">
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Failed</p>
            <p className="text-3xl font-bold text-red-500 font-mono">
              {conversations.filter((c) => c.status === "failed").length}
            </p>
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
                  When someone replies to a tweet that our system has responded to, and we reply back,
                  the conversation will appear here.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {conversations.map((conv) => (
          <Card
            key={conv.id}
            className="bg-card/60 border-border backdrop-blur-sm hover:border-primary/30 transition-colors"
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
                  {conv.status === "posted" ? (
                    <Badge className="bg-green-500/15 text-green-400 border-green-500/20 gap-1 text-xs">
                      <CheckCircle2 className="w-3 h-3" /> Replied
                    </Badge>
                  ) : (
                    <Badge className="bg-red-500/15 text-red-400 border-red-500/20 gap-1 text-xs">
                      <XCircle className="w-3 h-3" /> Failed
                    </Badge>
                  )}
                  <TimeAgo dateStr={conv.postedAt ?? conv.createdAt} />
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
              <div className="rounded-lg bg-primary/5 border border-primary/20 px-3 py-2.5">
                <p className="text-xs text-primary/70 mb-1 flex items-center gap-1">
                  <MessageSquareReply className="w-3 h-3" />
                  Our reply-back:
                </p>
                <p className="text-sm text-foreground leading-relaxed">{conv.replyContent}</p>
              </div>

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
        ))}
      </div>
    </div>
  );
}
