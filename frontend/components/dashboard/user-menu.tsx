"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, User, Settings, CreditCard } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

interface UserMenuProps {
  email?: string | null;
  name?: string | null;
  avatar?: string | null;
}

export function UserMenu({ email, name, avatar }: UserMenuProps) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const { signOut } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  const initials = (name || email || "U")
    .split(/\s|@/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || "")
    .join("");

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full border border-border bg-card p-1 pl-3 text-sm transition-colors hover:bg-accent"
      >
        <span className="hidden sm:block">{name || email || "Account"}</span>
        <span
          className={cn(
            "grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-bold text-white",
          )}
        >
          {avatar ? (
            <img
              src={avatar}
              alt={name || "User"}
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            initials
          )}
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-border bg-card shadow-xl"
          >
            <div className="border-b border-border p-3">
              <p className="text-sm font-semibold">{name || "Account"}</p>
              <p className="truncate text-xs text-muted-foreground">{email}</p>
            </div>
            <ul className="py-1 text-sm">
              <li>
                <Link
                  href="/dashboard/profile"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-muted"
                >
                  <User className="h-4 w-4" /> Profile
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard/settings"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-muted"
                >
                  <Settings className="h-4 w-4" /> Settings
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard/billing"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-muted"
                >
                  <CreditCard className="h-4 w-4" /> Billing
                </Link>
              </li>
              <li>
                <button
                  onClick={async () => {
                    await signOut();
                    router.push("/login");
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
