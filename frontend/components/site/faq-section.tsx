"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const faqs = [
  {
    q: "How does SellMind handle messages?",
    a: "SellMind reads incoming Messenger messages, looks up your knowledge base and FAQ, and replies using the AI model you've enabled (Gemini or Groq). You stay in full control with custom rules.",
  },
  {
    q: "Does it work with multiple Facebook pages?",
    a: "Yes. Connect as many pages as you want. Each page has its own AI persona, knowledge base, and schedule.",
  },
  {
    q: "Where is my data stored?",
    a: "All data is stored in your own Supabase project. Row-level security ensures only you can read your messages and orders.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. All plans are month-to-month with no commitments. Cancel from your billing page in one click.",
  },
  {
    q: "Will it replace my human agents?",
    a: "For 80%+ of messages — yes. The AI hands over to a human whenever a query is too complex or the customer asks.",
  },
];

export function FaqSection() {
  const [open, setOpen] = React.useState<number | null>(0);
  return (
    <section id="faq" className="border-t border-border bg-card/40">
      <div className="container max-w-3xl py-20">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Frequently asked questions
          </h2>
          <p className="mt-3 text-muted-foreground">
            Need more? Reach out below.
          </p>
        </div>
        <div className="mt-10 space-y-3">
          {faqs.map((f, i) => (
            <div
              key={f.q}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="flex w-full items-center justify-between gap-4 p-5 text-left font-medium"
                aria-expanded={open === i}
              >
                {f.q}
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform",
                    open === i && "rotate-180",
                  )}
                />
              </button>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="px-5 pb-5 text-sm text-muted-foreground">{f.a}</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
