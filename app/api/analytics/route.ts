import { NextResponse } from "next/server";
import { rateLimit, clientIp, readJsonCapped } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const rateLimited = rateLimit(`analytics:${clientIp(request)}`, {
    maxRequests: 30,
    windowMs: 60_000,
  });
  if (rateLimited) return rateLimited;

  const body = await readJsonCapped<Record<string, unknown>>(request, 8_000);
  if (!body) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });

  const { event, properties, timestamp } = body;
  if (!event || typeof event !== "string" || event.length > 100) {
    return NextResponse.json({ error: "Missing event name" }, { status: 400 });
  }

  // Log analytics events to server console
  console.log("[ANALYTICS]", { event, properties, timestamp });

  return NextResponse.json({ ok: true });
}
