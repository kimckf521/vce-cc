import { timingSafeEqual } from "crypto";

/**
 * Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Fails closed when
 * the secret is unset (it used to skip the check entirely), and compares in
 * constant time.
 */
export function isAuthorizedCron(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
