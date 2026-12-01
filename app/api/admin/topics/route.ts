import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const topics = await prisma.topic.findMany({
    orderBy: { order: "asc" },
    include: { subtopics: { orderBy: { order: "asc" }, select: { id: true, name: true } } },
  });
  return NextResponse.json({ topics });
}
