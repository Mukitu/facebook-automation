"use client";

import { motion } from "framer-motion";
import { Star } from "lucide-react";

const testimonials = [
  {
    name: "Sarah K.",
    role: "Owner, TrendyApparel",
    body: "We doubled our reply speed and tripled orders. The AI sounds just like me.",
  },
  {
    name: "Mohammed R.",
    role: "Founder, GadgetBD",
    body: "Set up in 10 minutes, saw ROI in week one. Best $29 we spend each month.",
  },
  {
    name: "Aisha L.",
    role: "Marketing Lead, LuxeBeauty",
    body: "The comment moderation alone saved us 20+ hours a week. Game-changer.",
  },
  {
    name: "David O.",
    role: "Owner, FreshMart",
    body: "Customers think they're chatting with a real person. We never reveal the AI.",
  },
  {
    name: "Priya S.",
    role: "CEO, StyleHub",
    body: "Beautiful dashboard. I run 4 pages from one screen. Finally.",
  },
  {
    name: "Carlos M.",
    role: "E-com Manager, UrbanWear",
    body: "Knowledge base training is ridiculously good. It knows our full catalog.",
  },
];

export function TestimonialsSection() {
  return (
    <section className="container py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
          Loved by sellers worldwide
        </h2>
        <p className="mt-3 text-muted-foreground">
          Don't take our word for it — see what real customers say.
        </p>
      </div>
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {testimonials.map((t, i) => (
          <motion.figure
            key={t.name}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.05 }}
            className="rounded-xl border border-border bg-card p-6"
          >
            <div className="flex items-center gap-1 text-amber-500">
              {Array.from({ length: 5 }).map((_, j) => (
                <Star key={j} className="h-4 w-4 fill-current" />
              ))}
            </div>
            <blockquote className="mt-3 text-sm">"{t.body}"</blockquote>
            <figcaption className="mt-4 text-sm">
              <span className="font-semibold">{t.name}</span>
              <span className="text-muted-foreground"> · {t.role}</span>
            </figcaption>
          </motion.figure>
        ))}
      </div>
    </section>
  );
}
