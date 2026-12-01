import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { requireAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdminRole } from "@/lib/utils";
import { PAYOUT_PROOF_BUCKET, proofStoragePath } from "@/lib/payout-proof";

export const dynamic = "force-dynamic";

/**
 * GET /api/payouts/[id]/proof — view a payout's transfer proof.
 *
 * Allowed: admins, and the affiliate the payout belongs to. Redirects to a
 * 5-minute signed URL on the private `payout-proofs` bucket, so the file
 * (which can show bank details) is never reachable by a guessable link.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth.response;

  const { id } = await params;
  const payout = await prisma.payout.findUnique({
    where: { id },
    select: { proofUrl: true, affiliate: { select: { userId: true } } },
  });
  if (!payout?.proofUrl) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const isOwner = payout.affiliate.userId === auth.user.id;
  if (!isOwner && !isAdminRole(auth.dbUser.role)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const path = proofStoragePath(payout.proofUrl);
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!path || !supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "Proof unavailable" }, { status: 500 });
  }

  const admin = createSupabaseAdmin(supabaseUrl, serviceRoleKey);
  const { data, error } = await admin.storage
    .from(PAYOUT_PROOF_BUCKET)
    .createSignedUrl(path, 300);
  if (error || !data?.signedUrl) {
    console.error("[payout-proof] signed URL failed:", error?.message);
    return NextResponse.json({ error: "Proof unavailable" }, { status: 500 });
  }

  const res = NextResponse.redirect(data.signedUrl, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
