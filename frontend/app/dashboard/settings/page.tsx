"use client";

import * as React from "react";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { Select } from "@/components/ui/select";

export default function SettingsPage() {
  const [prefs, setPrefs] = React.useState({
    notify_email: true,
    notify_push: true,
    notify_weekly_digest: false,
    language: "en",
    theme: "system",
  });

  return (
    <>
      <PageHeader title="Settings" description="Notifications, theme, and account preferences." />

      <div className="space-y-6">
        <SectionCard title="Notifications" description="Choose what we email or push you about.">
          <ul className="space-y-3">
            {[
              { k: "notify_email", label: "Email me about new orders" },
              { k: "notify_push", label: "Browser push on new messages" },
              { k: "notify_weekly_digest", label: "Send weekly performance digest" },
            ].map((p) => (
              <li
                key={p.k}
                className="flex items-center justify-between rounded-lg border border-border p-3"
              >
                <span className="text-sm">{p.label}</span>
                <Switch
                  checked={(prefs as any)[p.k]}
                  onChange={(v) => setPrefs({ ...prefs, [p.k]: v })}
                />
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Localization" description="Language and timezone.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="language">Language</Label>
              <Select id="language" value={prefs.language} onChange={(e) => setPrefs({ ...prefs, language: e.target.value })} className="mt-1">
                <option value="en">English</option>
                <option value="bn">Bangla</option>
                <option value="hi">Hindi</option>
                <option value="ar">Arabic</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="theme">Theme</Label>
              <Select id="theme" value={prefs.theme} onChange={(e) => setPrefs({ ...prefs, theme: e.target.value })} className="mt-1">
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </Select>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Danger zone" description="Irreversible account actions.">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
            <div>
              <p className="font-semibold text-destructive">Delete account</p>
              <p className="text-sm text-muted-foreground">
                Permanently delete your account and all associated data.
              </p>
            </div>
            <Button variant="destructive" onClick={() => toast.error("Contact support to delete your account.")}>
              Request deletion
            </Button>
          </div>
        </SectionCard>

        <div className="flex justify-end">
          <Button onClick={() => toast.success("Settings saved.")}>Save changes</Button>
        </div>
      </div>
    </>
  );
}
