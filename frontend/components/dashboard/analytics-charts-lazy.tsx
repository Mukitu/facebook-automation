"use client";

import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui/spinner";

/**
 * Lazy-loaded chart bundle. Recharts is ~200KB; deferring it keeps the
 * analytics page light on first paint and improves TTI for the rest of
 * the dashboard shell.
 */
const SpinnerFallback = () => (
  <div className="flex h-72 items-center justify-center">
    <Spinner className="h-8 w-8 text-primary" />
  </div>
);

export const MessagesLineChart = dynamic(
  () => import("./analytics-charts").then((m) => m.MessagesLineChart),
  { ssr: false, loading: SpinnerFallback },
);

export const LatencyAreaChart = dynamic(
  () => import("./analytics-charts").then((m) => m.LatencyAreaChart),
  { ssr: false, loading: SpinnerFallback },
);

export const ChannelPieChart = dynamic(
  () => import("./analytics-charts").then((m) => m.ChannelPieChart),
  { ssr: false, loading: SpinnerFallback },
);

export const TopProductsBarChart = dynamic(
  () => import("./analytics-charts").then((m) => m.TopProductsBarChart),
  { ssr: false, loading: SpinnerFallback },
);
