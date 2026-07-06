"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Bot, Sparkles, Star } from "lucide-react";
import { Button } from "@/components/ui/button";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 bg-hero-pattern" />
      <div className="container relative flex min-h-[80vh] flex-col items-center justify-center py-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs backdrop-blur"
        >
          <Sparkles className="h-3 w-3 text-primary" />
          AI-powered Facebook automation
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, duration: 0.5 }}
          className="max-w-4xl text-balance text-5xl font-bold tracking-tight md:text-7xl"
        >
          Sell more on Facebook <span className="gradient-text">on autopilot</span>.
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.5 }}
          className="mt-6 max-w-2xl text-balance text-lg text-muted-foreground"
        >
          SellMind AI replies to messages and comments 24/7, trained on your products and
          brand voice. Convert chats into orders without lifting a finger.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5 }}
          className="mt-8 flex flex-col items-center gap-3 sm:flex-row"
        >
          <Button asChild size="xl" variant="gradient">
            <Link href="/signup">
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="xl" variant="outline">
            <Link href="/#how">See how it works</Link>
          </Button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25, duration: 0.6 }}
          className="mt-12 flex flex-col items-center gap-3 text-sm text-muted-foreground"
        >
          <div className="flex items-center gap-1 text-amber-500">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} className="h-4 w-4 fill-current" />
            ))}
          </div>
          <p>Trusted by 5,000+ sellers across the world</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.6 }}
          className="relative mt-16 w-full max-w-4xl"
        >
          <div className="rounded-2xl border border-border bg-card p-3 shadow-2xl">
            <div className="rounded-xl bg-gradient-to-br from-indigo-500/20 via-purple-500/10 to-pink-500/20 p-8">
              <div className="flex items-start gap-3 rounded-xl bg-card p-4 shadow">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold">SellMind AI</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Hi! 👋 Yes, the blue Panjabi is in stock. Price ৳800, sizes M / L / XL.
                    Should I save your order?
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
