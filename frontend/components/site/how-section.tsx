"use client";

import { motion } from "framer-motion";
import { Link, Upload, Sparkles, ShoppingBag } from "lucide-react";

const steps = [
  {
    icon: Link,
    title: "1. Connect",
    desc: "Link your Facebook Page in one click via official OAuth.",
  },
  {
    icon: Upload,
    title: "2. Upload knowledge",
    desc: "Drop your product catalog, FAQs, or any URL. We index it instantly.",
  },
  {
    icon: Sparkles,
    title: "3. Tune the AI",
    desc: "Pick tone, language and rules — Sales, Support, or Custom.",
  },
  {
    icon: ShoppingBag,
    title: "4. Get paid",
    desc: "Sit back. SellMind handles replies, captures orders and tracks sales.",
  },
];

export function HowSection() {
  return (
    <section id="how" className="border-y border-border bg-card/40">
      <div className="container py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            How SellMind works
          </h2>
          <p className="mt-3 text-muted-foreground">
            From setup to first sale in under 5 minutes.
          </p>
        </div>
        <div className="relative mt-12 grid gap-6 md:grid-cols-4">
          {steps.map((s, i) => (
            <motion.div
              key={s.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className="relative rounded-xl border border-border bg-card p-6"
            >
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/15 text-primary">
                <s.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
