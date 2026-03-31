import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Package, Sparkles, Save, ToggleLeft, ToggleRight, Info
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

const productSchema = z.object({
  name: z.string().min(1, "Product name is required"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  benefits: z.string().min(10, "Benefits must be at least 10 characters"),
  useCases: z.string().min(10, "Use cases must be at least 10 characters"),
  targetAudience: z.string().min(5, "Target audience is required"),
  promotionEnabled: z.boolean(),
});

type ProductForm = z.infer<typeof productSchema>;

type ProductProfile = {
  id: number;
  name: string;
  description: string;
  benefits: string;
  useCases: string;
  targetAudience: string;
  promotionEnabled: boolean;
};

async function fetchProductProfile(): Promise<ProductProfile | null> {
  const res = await fetch("/api/automation/product-profile");
  if (!res.ok) throw new Error("Failed to fetch product profile");
  return res.json();
}

async function saveProductProfile(data: ProductForm): Promise<ProductProfile> {
  const res = await fetch("/api/automation/product-profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to save product profile");
  return res.json();
}

export default function MyProduct() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [promotionEnabled, setPromotionEnabled] = useState(true);

  const { data: profile, isLoading } = useQuery<ProductProfile | null>({
    queryKey: ["productProfile"],
    queryFn: fetchProductProfile,
  });

  const mutation = useMutation({
    mutationFn: saveProductProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["productProfile"] });
      toast({ title: "Saved!", description: "Your product profile has been updated." });
    },
    onError: (e: any) => {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    },
  });

  const form = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      description: "",
      benefits: "",
      useCases: "",
      targetAudience: "",
      promotionEnabled: true,
    },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        name: profile.name,
        description: profile.description,
        benefits: profile.benefits,
        useCases: profile.useCases,
        targetAudience: profile.targetAudience,
        promotionEnabled: profile.promotionEnabled ?? true,
      });
      setPromotionEnabled(profile.promotionEnabled ?? true);
    }
  }, [profile, form]);

  const onSubmit = (values: ProductForm) => {
    mutation.mutate({ ...values, promotionEnabled });
  };

  const hasProfile = !!profile;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-card/40 border border-border p-5 rounded-2xl backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/20 to-primary/20 flex items-center justify-center">
            <Package className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <h2 className="text-xl font-display font-bold text-foreground flex items-center gap-2">
              My Product / Service
              {hasProfile && (
                <Badge variant="success" className="text-[10px] px-2 py-0.5">Profile Saved</Badge>
              )}
            </h2>
            <p className="text-muted-foreground text-xs mt-0.5">
              AI uses this to softly promote your product when replies are relevant — no links, always natural
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">Promotion</span>
          <button
            type="button"
            onClick={() => setPromotionEnabled(!promotionEnabled)}
            className="flex items-center gap-1.5 text-sm font-medium transition-colors"
          >
            {promotionEnabled ? (
              <>
                <ToggleRight className="w-6 h-6 text-green-400" />
                <span className="text-green-400">Enabled</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-6 h-6 text-muted-foreground" />
                <span className="text-muted-foreground">Disabled</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* How it works */}
      <Card className="border-violet-500/20 bg-gradient-to-br from-card to-violet-500/5">
        <CardContent className="p-5">
          <div className="flex gap-3">
            <Sparkles className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
            <div className="space-y-1.5 text-xs text-muted-foreground">
              <p className="text-foreground font-medium text-sm">How Smart Promotion Works</p>
              <p>When the AI replies to a tweet, it checks if that tweet's topic is relevant to your product. If there's a match, it naturally weaves in a soft mention — no links, no hard sell.</p>
              <p className="text-violet-300 font-medium">Example output: <span className="italic text-muted-foreground">"Churn is usually an onboarding problem... (Tools like YourProduct help with exactly this — reducing time-to-value for new users.)"</span></p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Form */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Product / Service Details</CardTitle>
          <CardDescription className="text-xs">
            Fill in the details below. The AI uses this context to decide when and how to mention your product.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-12 flex items-center justify-center text-muted-foreground text-sm animate-pulse">
              Loading profile...
            </div>
          ) : (
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="text-sm font-medium mb-1.5 block">Product / Service Name <span className="text-red-400">*</span></label>
                  <Input placeholder="e.g. RetentionKit" {...form.register("name")} />
                  {form.formState.errors.name && (
                    <p className="text-xs text-red-400 mt-1">{form.formState.errors.name.message}</p>
                  )}
                </div>

                <div>
                  <label className="text-sm font-medium mb-1.5 block">Target Audience <span className="text-red-400">*</span></label>
                  <Input placeholder="e.g. SaaS founders, startup teams" {...form.register("targetAudience")} />
                  {form.formState.errors.targetAudience && (
                    <p className="text-xs text-red-400 mt-1">{form.formState.errors.targetAudience.message}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium mb-1.5 block">
                  What It Does <span className="text-red-400">*</span>
                  <span className="text-muted-foreground text-xs ml-2 font-normal">— short description of your product</span>
                </label>
                <Textarea
                  rows={3}
                  placeholder="e.g. RetentionKit is a churn prevention tool that automatically identifies at-risk users and triggers personalized win-back campaigns."
                  {...form.register("description")}
                />
                {form.formState.errors.description && (
                  <p className="text-xs text-red-400 mt-1">{form.formState.errors.description.message}</p>
                )}
              </div>

              <div>
                <label className="text-sm font-medium mb-1.5 block">
                  Key Benefits / Features <span className="text-red-400">*</span>
                  <span className="text-muted-foreground text-xs ml-2 font-normal">— one per line</span>
                </label>
                <Textarea
                  rows={4}
                  className="font-mono text-xs leading-relaxed"
                  placeholder={"Reduces churn by identifying at-risk users early\nAutomates win-back email sequences\nIntegrates with Stripe and Intercom\nGives actionable retention insights"}
                  {...form.register("benefits")}
                />
                {form.formState.errors.benefits && (
                  <p className="text-xs text-red-400 mt-1">{form.formState.errors.benefits.message}</p>
                )}
              </div>

              <div>
                <label className="text-sm font-medium mb-1.5 block">
                  Use Cases / Problems It Solves <span className="text-red-400">*</span>
                  <span className="text-muted-foreground text-xs ml-2 font-normal">— one per line</span>
                </label>
                <Textarea
                  rows={4}
                  className="font-mono text-xs leading-relaxed"
                  placeholder={"Users churning before finding value\nHigh MRR churn eating into growth\nManual retention workflows wasting founder time\nLow D7 retention hurting LTV"}
                  {...form.register("useCases")}
                />
                {form.formState.errors.useCases && (
                  <p className="text-xs text-red-400 mt-1">{form.formState.errors.useCases.message}</p>
                )}
              </div>

              <div className="bg-secondary/30 border border-border/50 rounded-lg p-3 flex gap-2.5 text-xs text-muted-foreground">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>The AI only mentions your product when a tweet is genuinely relevant. It will never include links. Promotion frequency depends on how often relevant tweets appear.</span>
              </div>

              <div className="flex justify-end">
                <Button type="submit" isLoading={mutation.isPending} className="gap-2">
                  <Save className="w-4 h-4" />
                  {hasProfile ? "Update Profile" : "Save Profile"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
