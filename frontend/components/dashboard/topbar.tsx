"use client";

import { Menu } from "lucide-react";
import { ThemeToggle } from "@/components/providers/theme-provider";
import { NotificationDropdown } from "./notification-dropdown";
import { UserMenu } from "./user-menu";

interface TopbarProps {
  onMenuClick: () => void;
  email?: string | null;
  name?: string | null;
  avatar?: string | null;
}

export function Topbar({ onMenuClick, email, name, avatar }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur md:px-6">
      <button
        onClick={onMenuClick}
        className="grid h-9 w-9 place-items-center rounded-md border border-border md:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-4 w-4" />
      </button>
      <div className="flex-1" />
      <ThemeToggle />
      <NotificationDropdown />
      <UserMenu email={email} name={name} avatar={avatar} />
    </header>
  );
}
