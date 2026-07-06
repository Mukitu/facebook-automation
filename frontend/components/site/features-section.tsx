"use client";

import { motion } from "framer-motion";
import {
  MessageSquare,
  MessagesSquare,
  ShoppingCart,
  Sparkles,
  CalendarClock,
  BarChart3,
  BookOpen,
  Globe2,
  ShieldCheck,
} from "lucide-react";

const features = [
  {
    icon: MessageSquare,
    title: "Smart Messenger replies",
    desc: "Auto-reply to DMs with human-like AI trained on your products.",
  },
  {
    icon: MessagesSquare,
    title: "Comment moderation",
    desc: "Reply to comments, hide spam and pin FAQs automatically.",
  },
  {
    icon: ShoppingCart,
    title: "Order capture",
    desc: "Detect orders, validate addresses and push to Google Sheets.",
  },
  {
    icon: Sparkles,
    title: "Trained on your data",
    desc: "Bring your own knowledge — products, FAQs, PDFs, URLs.",
  },
  {
    icon: CalendarClock,
    title: "Smart scheduler",
    desc: "Schedule posts and replies in your timezone.",
  },
  {
    icon: BarChart3,
    title: "Conversion analytics",
    desc: "Track replies, orders and revenue per page in real time.",
  },
  {
    icon: BookOpen,
    title: "Knowledge base",
    desc: "Centralized knowledge that the AI consults on every reply.",
  },
  {
    icon: Globe2,
    title: "Multi-page support",
    desc: "Connect unlimited Facebook pages from one dashboard.",
  },
  {
    icon: ShieldCheck,
    title: "Secure by default",
    desc: "Row-level security and Supabase Auth from day one.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="container py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
          Everything you need to run a smart Facebook shop
        </h2>
        <p className="mt-3 text-muted-foreground">
          From auto-replies to analytics — the entire stack, ready out of the box.
        </p>
      </div>
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ delay: i * 0.04 }}
            className="group rounded-xl border border-border bg-card p-6 transition-shadow hover:shadow-lg"
          >
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/15 text-primary">
              <f.icon className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
