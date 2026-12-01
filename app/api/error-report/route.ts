import { NextResponse } from "next/server";
import { rateLimit, clientIp, readJsonCapped } from "@/lib/rate-limit";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);

export async function POST(request: Request) {
  const rateLimited = rateLimit(`error-report:${clientIp(request)}`, {
    maxRequests: 10,
    windowMs: 60_000,
  });
  if (rateLimited) return rateLimited;

  const body = await readJsonCapped<Record<string, unknown>>(request, 16_000);
  if (!body) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });

  // Log to server console for monitoring/alerting
  console.error("[CLIENT ERROR]", {
    message: str(body.message, 500),
    url: str(body.url, 300),
    timestamp: str(body.timestamp, 40),
    stack: str(body.stack, 500),
    componentStack: str(body.componentStack, 500),
  });

  return NextResponse.json({ ok: true });
}
