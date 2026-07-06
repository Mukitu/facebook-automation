"use client";

import * as React from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/database";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const supabase = createClient();

  React.useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user || !mounted) return;
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      if (mounted) setProfile((data as Profile) ?? null);
    });
    return () => {
      mounted = false;
    };
  }, [supabase]);

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          onMenuClick={() => setOpen(true)}
          email={profile?.email}
          name={profile?.full_name}
          avatar={profile?.avatar_url}
        />
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
