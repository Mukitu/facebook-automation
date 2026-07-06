"use client";

import * as React from "react";
import { Bell, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type Notification = {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
};

const seed: Notification[] = [
  {
    id: "1",
    title: "New message from Sarah",
    body: "Hi! Is the blue Panjabi still available?",
    time: "2m ago",
    read: false,
  },
  {
    id: "2",
    title: "AI replied to 14 comments",
    body: "Your AI handled 14 comment threads in the last hour.",
    time: "1h ago",
    read: false,
  },
  {
    id: "3",
    title: "Subscription renewed",
    body: "Your Pro plan was renewed successfully.",
    time: "Yesterday",
    read: true,
  },
];

export function NotificationDropdown() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState(seed);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  const unread = items.filter((i) => !i.read).length;
  const markAll = () => setItems((p) => p.map((i) => ({ ...i, read: true })));

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative grid h-9 w-9 place-items-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-accent"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
            {unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-border p-3">
              <h4 className="text-sm font-semibold">Notifications</h4>
              <button
                onClick={markAll}
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <Check className="h-3 w-3" /> Mark all read
              </button>
            </div>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto scrollbar-thin">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`flex flex-col gap-1 p-3 text-sm ${!n.read ? "bg-primary/5" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{n.title}</span>
                    <span className="text-xs text-muted-foreground">{n.time}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{n.body}</p>
                </li>
              ))}
            </ul>
            <div className="border-t border-border p-2 text-center">
              <button className="text-xs text-primary hover:underline">
                View all activity
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
