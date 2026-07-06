"use client";

import * as React from "react";
import { Workflow, Zap, MessageSquare, MessagesSquare, ShoppingCart, Tag } from "lucide-react";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";

interface Rule {
  id: string;
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  enabled: boolean;
}

const defaultRules: Rule[] = [
  {
    id: "auto_reply_dm",
    name: "Auto-reply to Messenger DMs",
    description: "Reply to every inbound message using AI.",
    icon: MessageSquare,
    enabled: true,
  },
  {
    id: "auto_reply_comments",
    name: "Auto-reply to comments",
    description: "Reply to comments on your latest posts.",
    icon: MessagesSquare,
    enabled: true,
  },
  {
    id: "order_capture",
    name: "Detect and capture orders",
    description: "Parse orders from messages and push to Google Sheets.",
    icon: ShoppingCart,
    enabled: false,
  },
  {
    id: "spam_hide",
    name: "Hide spam comments",
    description: "Auto-hide obvious spam or scam comments.",
    icon: Tag,
    enabled: true,
  },
  {
    id: "fa_pin",
    name: "Pin top FAQs as replies",
    description: "Use FAQ library when intent matches.",
    icon: Zap,
    enabled: true,
  },
];

export default function AutomationPage() {
  const [rules, setRules] = React.useState<Rule[]>(defaultRules);
  const [loading, setLoading] = React.useState(true);
  const supabase = createClient();

  React.useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("profiles")
        .select("automation_rules")
        .eq("id", user.id)
        .single();
      if ((data as any)?.automation_rules) {
        setRules((data as any).automation_rules);
      }
      setLoading(false);
    })();
  }, [supabase]);

  const toggle = async (id: string) => {
    const next = rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    setRules(next);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("profiles")
      .update({ automation_rules: next })
      .eq("id", user.id);
    toast.success("Automation rules updated.");
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <>
      <PageHeader
        title="Automation"
        description="Rules that govern how your AI behaves across channels."
      />

      <SectionCard
        title="Active rules"
        description="Toggle automation on or off per workflow."
      >
        <ul className="divide-y divide-border">
          {rules.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-3 py-4"
            >
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary/15 text-primary">
                  <r.icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-medium">{r.name}</p>
                  <p className="text-sm text-muted-foreground">{r.description}</p>
                </div>
              </div>
              <Switch checked={r.enabled} onChange={() => toggle(r.id)} />
            </li>
          ))}
        </ul>
      </SectionCard>

      <div className="mt-6 rounded-xl border border-dashed border-border p-6 text-center">
        <Workflow className="mx-auto h-8 w-8 text-muted-foreground" />
        <h3 className="mt-3 font-semibold">Need custom workflows?</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Upgrade to Business for advanced if-this-then-that automations.
        </p>
        <Button asChild className="mt-4" variant="outline">
          <a href="/dashboard/subscription">View plans</a>
        </Button>
      </div>
    </>
  );
}
