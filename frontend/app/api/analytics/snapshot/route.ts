import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { computeAnalytics, type AnalyticsRange } from "@/lib/analytics/aggregator";

const VALID_RANGES: AnalyticsRange[] = ["24h", "7d", "30d", "90d"];

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const range = (url.searchParams.get("range") ?? "7d") as AnalyticsRange;
  if (!VALID_RANGES.includes(range)) {
    return NextResponse.json({ error: "Invalid range" }, { status: 400 });
  }
  const snap = await computeAnalytics(supabase, user.id, range);
  return NextResponse.json(snap);
}
