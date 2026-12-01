/**
 * Payout proofs (bank-transfer screenshots/receipts) live in the PRIVATE
 * `payout-proofs` Supabase bucket. Pages never link to the storage object
 * directly; they link to /api/payouts/[id]/proof, which checks who is asking
 * and redirects to a short-lived signed URL.
 *
 * `Payout.proofUrl` keeps whatever the upload route stored (historically the
 * bucket's public URL). It is only used to know a proof exists, its file type,
 * and — via proofStoragePath — where the object is.
 */
export const PAYOUT_PROOF_BUCKET = "payout-proofs";

export function proofViewHref(payoutId: string): string {
  return `/api/payouts/${encodeURIComponent(payoutId)}/proof`;
}

export function proofIsPdf(stored: string | null | undefined): boolean {
  return !!stored && /\.pdf(\?|$)/i.test(stored);
}

/** Object path inside the bucket, from either a stored public URL or a bare path. */
export function proofStoragePath(stored: string): string | null {
  const marker = `/${PAYOUT_PROOF_BUCKET}/`;
  const i = stored.indexOf(marker);
  const path = i >= 0 ? stored.slice(i + marker.length) : stored;
  const clean = path.split("?")[0];
  if (!clean || clean.includes("..") || clean.startsWith("/") || /^[a-z]+:/i.test(clean)) {
    return null;
  }
  return decodeURIComponent(clean);
}
