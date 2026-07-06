"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { Sparkles, Bot, Zap, BookOpen, Save, MessageSquare, MessagesSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type Tone = "friendly" | "professional" | "sales" | "short" | "long";

type Schedule = { day: number; open: string; close: string };

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const TONE_OPTIONS: { id: Tone; name: string; desc: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "friendly", name: "Friendly", desc: "Warm and conversational", icon: Sparkles },
  { id: "professional", name: "Professional", desc: "Polished and corporate", icon: Bot },
  { id: "sales", name: "Sales", desc: "Energetic, closing-oriented", icon: Zap },
  { id: "short", name: "Short", desc: "1-2 sentences max", icon: Sparkles },
  { id: "long", name: "Long", desc: "Detailed and explanatory", icon: BookOpen },
];

type FormState = {
  business_name: string;
  business_description: string;
  language: string;
  tone: Tone;
  emoji_enabled: boolean;
  business_hours_enabled: boolean;
  business_hours_tz: string;
  business_hours_schedule: Schedule[];
  holiday_mode: boolean;
  holiday_message: string;
  auto_reply_messenger: boolean;
  auto_reply_comments: boolean;
  fallback_message: string;
  reply_delay_ms: number;
  typing_indicator: boolean;
  human_handoff_keywords: string;
  min_confidence: number;
};

const DEFAULT_FORM: FormState = {
  business_name: "",
  business_description: "",
  language: "en",
  tone: "friendly",
  emoji_enabled: true,
  business_hours_enabled: false,
  business_hours_tz: "UTC",
  business_hours_schedule: DAY_LABELS.map((_, i) => ({ day: i, open: "09:00", close: "18:00" })),
  holiday_mode: false,
  holiday_message: "Happy holidays! We're away for a bit.",
  auto_reply_messenger: true,
  auto_reply_comments: true,
  fallback_message: "Thanks! A teammate will reply shortly.",
  reply_delay_ms: 1200,
  typing_indicator: true,
  human_handoff_keywords: "",
  min_confidence: 0.55,
};

export default function AiSettingsPage() {
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState<FormState>(DEFAULT_FORM);
  const supabase = createClient();

  React.useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setLoading(false);
      const { data } = await supabase
        .from("ai_settings")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) {
        const row = data as any;
        setForm({
          business_name: row.business_name ?? "",
          business_description: row.business_description ?? "",
          language: row.language ?? "en",
          tone: (row.tone ?? "friendly") as Tone,
          emoji_enabled: row.emoji_enabled ?? true,
          business_hours_enabled: row.business_hours?.enabled ?? false,
          business_hours_tz: row.business_hours?.tz ?? "UTC",
          business_hours_schedule: Array.isArray(row.business_hours?.schedule)
            ? row.business_hours.schedule
            : DEFAULT_FORM.business_hours_schedule,
          holiday_mode: row.holiday_mode ?? false,
          holiday_message: row.holiday_message ?? DEFAULT_FORM.holiday_message,
          auto_reply_messenger: row.auto_reply_messenger ?? true,
          auto_reply_comments: row.auto_reply_comments ?? true,
          fallback_message: row.fallback_message ?? DEFAULT_FORM.fallback_message,
          reply_delay_ms: row.reply_delay_ms ?? 1200,
          typing_indicator: row.typing_indicator ?? true,
          human_handoff_keywords: (row.human_handoff_keywords ?? []).join(", "),
          min_confidence: Number(row.min_confidence ?? 0.55),
        });
      } else {
        // fallback to profile.ai_settings if exists
        const { data: prof } = await supabase
          .from("profiles")
          .select("full_name, ai_settings")
          .eq("id", user.id)
          .single();
        const a = (prof as any)?.ai_settings;
        if (a) {
          setForm((p) => ({
            ...p,
            business_name: a.business_name ?? (prof as any)?.full_name ?? "",
            business_description: a.business_description ?? "",
            language: a.language ?? "en",
            tone: (a.tone ?? "friendly") as Tone,
            emoji_enabled: a.emoji_enabled ?? true,
            fallback_message: a.fallback_message ?? DEFAULT_FORM.fallback_message,
          }));
        } else if ((prof as any)?.full_name) {
          setForm((p) => ({ ...p, business_name: (prof as any).full_name }));
        }
      }
      setLoading(false);
    })();
  }, [supabase]);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const payload = {
        user_id: user.id,
        business_name: form.business_name || null,
        business_description: form.business_description || null,
        language: form.language,
        tone: form.tone,
        emoji_enabled: form.emoji_enabled,
        business_hours: {
          enabled: form.business_hours_enabled,
          tz: form.business_hours_tz,
          schedule: form.business_hours_enabled ? form.business_hours_schedule : [],
        },
        holiday_mode: form.holiday_mode,
        holiday_message: form.holiday_message,
        auto_reply_messenger: form.auto_reply_messenger,
        auto_reply_comments: form.auto_reply_comments,
        fallback_message: form.fallback_message,
        reply_delay_ms: form.reply_delay_ms,
        typing_indicator: form.typing_indicator,
        human_handoff_keywords: form.human_handoff_keywords
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean),
        min_confidence: form.min_confidence,
      };

      const { error } = await supabase
        .from("ai_settings")
        .upsert(payload, { onConflict: "user_id" });
      if (error) throw error;
      toast.success("AI settings saved.");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <>
      <PageHeader
        title="AI Settings"
        description="Tune the persona, model and rules used by your AI."
      />

      <form onSubmit={onSave} className="space-y-6">
        <SectionCard
          title="Business identity"
          description="Used in every prompt to ground the AI in your brand."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="business_name">Business name</Label>
              <Input
                id="business_name"
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                className="mt-1"
                placeholder="Acme Fashion"
              />
            </div>
            <div>
              <Label htmlFor="language">Reply language</Label>
              <Select
                id="language"
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="mt-1"
              >
                <option value="en">English</option>
                <option value="bn">Bangla</option>
                <option value="hi">Hindi</option>
                <option value="ar">Arabic</option>
                <option value="es">Spanish</option>
                <option value="pt">Portuguese</option>
                <option value="fr">French</option>
                <option value="de">German</option>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="business_description">Business description</Label>
              <Textarea
                id="business_description"
                value={form.business_description}
                onChange={(e) => setForm({ ...form, business_description: e.target.value })}
                placeholder="What you sell, who you serve, what makes you different."
                className="mt-1 min-h-[100px]"
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Reply tone" description="How the AI talks to your customers.">
          <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-5">
            {TONE_OPTIONS.map((t) => {
              const active = form.tone === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setForm({ ...form, tone: t.id })}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    active ? "border-primary bg-primary/10" : "border-border hover:bg-muted"
                  }`}
                >
                  <t.icon className="h-5 w-5 text-primary" />
                  <p className="mt-2 font-semibold">{t.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t.desc}</p>
                </button>
              );
            })}
          </div>
          <label className="mt-4 flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="font-medium">Use emoji</p>
              <p className="text-xs text-muted-foreground">Off = no emoji in replies.</p>
            </div>
            <Switch
              checked={form.emoji_enabled}
              onChange={(v) => setForm({ ...form, emoji_enabled: v })}
            />
          </label>
        </SectionCard>

        <SectionCard
          title="Business hours"
          description="Outside hours, the AI will send your fallback message."
        >
          <label className="mb-4 flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="font-medium">Enable business hours</p>
              <p className="text-xs text-muted-foreground">Replies outside hours use the fallback message.</p>
            </div>
            <Switch
              checked={form.business_hours_enabled}
              onChange={(v) => setForm({ ...form, business_hours_enabled: v })}
            />
          </label>
          {form.business_hours_enabled && (
            <div className="space-y-3">
              <div>
                <Label htmlFor="tz">Timezone</Label>
                <Input
                  id="tz"
                  value={form.business_hours_tz}
                  onChange={(e) => setForm({ ...form, business_hours_tz: e.target.value })}
                  placeholder="Asia/Dhaka"
                  className="mt-1"
                />
              </div>
              <div className="space-y-2">
                {form.business_hours_schedule.map((s, i) => (
                  <div key={s.day} className="grid grid-cols-3 items-center gap-3">
                    <span className="text-sm font-medium">{DAY_LABELS[s.day]}</span>
                    <Input
                      type="time"
                      value={s.open}
                      onChange={(e) => {
                        const next = [...form.business_hours_schedule];
                        next[i] = { ...s, open: e.target.value };
                        setForm({ ...form, business_hours_schedule: next });
                      }}
                    />
                    <Input
                      type="time"
                      value={s.close}
                      onChange={(e) => {
                        const next = [...form.business_hours_schedule];
                        next[i] = { ...s, close: e.target.value };
                        setForm({ ...form, business_hours_schedule: next });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Holiday mode"
          description="Send a holiday greeting and route chats to a human."
        >
          <label className="mb-4 flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="font-medium">Holiday mode</p>
              <p className="text-xs text-muted-foreground">When on, AI greets with the holiday message.</p>
            </div>
            <Switch
              checked={form.holiday_mode}
              onChange={(v) => setForm({ ...form, holiday_mode: v })}
            />
          </label>
          <Label htmlFor="holiday_message">Holiday message</Label>
          <Textarea
            id="holiday_message"
            value={form.holiday_message}
            onChange={(e) => setForm({ ...form, holiday_message: e.target.value })}
            className="mt-1"
          />
        </SectionCard>

        <SectionCard title="Auto reply" description="Master toggles for Messenger and Comments.">
          <div className="space-y-3">
            <label className="flex items-center justify-between rounded-lg border border-border p-3">
              <div className="flex items-center gap-3">
                <MessageSquare className="h-4 w-4 text-primary" />
                <div>
                  <p className="font-medium">Messenger auto-reply</p>
                  <p className="text-xs text-muted-foreground">Reply to inbound DM conversations.</p>
                </div>
              </div>
              <Switch
                checked={form.auto_reply_messenger}
                onChange={(v) => setForm({ ...form, auto_reply_messenger: v })}
              />
            </label>
            <label className="flex items-center justify-between rounded-lg border border-border p-3">
              <div className="flex items-center gap-3">
                <MessagesSquare className="h-4 w-4 text-primary" />
                <div>
                  <p className="font-medium">Comments auto-reply</p>
                  <p className="text-xs text-muted-foreground">Reply to post comments automatically.</p>
                </div>
              </div>
              <Switch
                checked={form.auto_reply_comments}
                onChange={(v) => setForm({ ...form, auto_reply_comments: v })}
              />
            </label>
          </div>
        </SectionCard>

        <SectionCard title="Behavior" description="Reply speed, typing indicator, confidence threshold.">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="fallback">Fallback message</Label>
              <Textarea
                id="fallback"
                value={form.fallback_message}
                onChange={(e) => setForm({ ...form, fallback_message: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="handoff">Handoff keywords (comma separated)</Label>
              <Input
                id="handoff"
                value={form.human_handoff_keywords}
                onChange={(e) => setForm({ ...form, human_handoff_keywords: e.target.value })}
                placeholder="human, agent, real person"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="delay">Reply delay (ms) — {form.reply_delay_ms}ms</Label>
              <input
                id="delay"
                type="range"
                min={0}
                max={5000}
                step={100}
                value={form.reply_delay_ms}
                onChange={(e) => setForm({ ...form, reply_delay_ms: Number(e.target.value) })}
                className="mt-2 w-full"
              />
            </div>
            <div>
              <Label htmlFor="confidence">Min confidence — {form.min_confidence.toFixed(2)}</Label>
              <input
                id="confidence"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={form.min_confidence}
                onChange={(e) => setForm({ ...form, min_confidence: Number(e.target.value) })}
                className="mt-2 w-full"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Below this, the AI uses the fallback message instead.
              </p>
            </div>
            <label className="flex items-center justify-between rounded-lg border border-border p-3 md:col-span-2">
              <div>
                <p className="font-medium">Typing indicator</p>
                <p className="text-xs text-muted-foreground">Show "typing…" before replying.</p>
              </div>
              <Switch
                checked={form.typing_indicator}
                onChange={(v) => setForm({ ...form, typing_indicator: v })}
              />
            </label>
          </div>
        </SectionCard>

        <div className="flex items-center justify-between">
          <Badge variant="secondary">Stored in ai_settings table</Badge>
          <Button type="submit" loading={saving} size="lg">
            <Save className="h-4 w-4" /> Save AI settings
          </Button>
        </div>
      </form>
    </>
  );
}
