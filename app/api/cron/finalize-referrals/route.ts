import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";

/**
 * GET /api/cron/finalize-referrals
 *
 * Daily job: finalize referrals whose 30-day hold has expired AND whose
 * referee is still subscribed. Each finalized referral:
 *   - Flips status PENDING_HOLD → CONVERTED
 *   - Stamps `finalizedAt`
 *   - For STUDENT_REFERRAL: increments the affiliate's `creditBalance`
 *     and pushes a Stripe customer balance credit
 *   - For TUTOR/INFLUENCER: leaves rewardPaid=false; the admin payout flow
 *     picks it up from CONVERTED status via the regular payout path
 *
 * Idempotent — uses status guard so reruns don't double-pay.
 *
 * Safety: gated by `CRON_SECRET` env var via Bearer token. Vercel Cron sends
 * this header automatically when configured in `vercel.json`.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  // Auth — accept either Vercel's cron header or a manual Bearer token
  // Fail closed: without CRON_SECRET anyone could trigger this job.
  if (!isAuthorizedCron(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const summary = {
    inspected: 0,
    finalized: 0,
    stillActive: 0,
    skippedNotPaid: 0,
    errors: [] as string[],
  };

  // Find all referrals whose hold has expired
  const ripe = await prisma.referral.findMany({
    where: {
      status: "PENDING_HOLD",
      commissionLocksAt: { lte: now },
    },
    include: {
      affiliate: {
        select: {
          id: true,
          type: true,
          user: { select: { stripeCustomerId: true } },
        },
      },
      referredUser: {
        select: {
          id: true,
          email: true,
          enrolments: {
            where: { subject: { slug: "mathematical-methods" } },
            select: { tier: true, subscriptionStatus: true, cancelAtPeriodEnd: true },
            take: 1,
          },
        },
      },
    },
  });

  summary.inspected = ripe.length;
  const stripe = getStripe();

  for (const r of ripe) {
    const enrol = r.referredUser.enrolments[0];
    // SECURITY: a referee with `cancelAtPeriodEnd === true` is on their way
    // out — they'll never pay a second cycle. We must NOT finalize commission
    // for them, even though their subscription is technically still "active"
    // until the period ends. Without this check, an attacker could:
    //   1. Subscribe with the 50% off coupon (pay $4.99)
    //   2. Immediately set cancel_at_period_end via Stripe billing portal
    //   3. Wait 30 days — status stays "active" until period closes
    //   4. Cron finalizes commission → attacker nets $5–$10 per fake account.
    const stillActive =
      enrol?.tier === "PAID" &&
      (enrol.subscriptionStatus === "active" ||
        enrol.subscriptionStatus === "trialing") &&
      enrol.cancelAtPeriodEnd !== true;

    if (!stillActive) {
      // Subscription lapsed (or scheduled to end) before hold expired — skip
      // and downgrade status (treat as churned, unless already terminal).
      try {
        await prisma.referral.update({
          where: { id: r.id, status: "PENDING_HOLD" },
          data: { status: "CHURNED_NO_COMMISSION" },
        });
        summary.skippedNotPaid++;
      } catch (err) {
        summary.errors.push(`churn ${r.id}: ${(err as Error).message}`);
      }
      continue;
    }

    // Hold passed AND referee is still subscribed — finalize the commission
    const isStudent = r.affiliate.type === "STUDENT_REFERRAL";
    const isInfluencer = r.affiliate.type === "INFLUENCER_AFFILIATE";
    try {
      const claimed = await prisma.$transaction(async (tx) => {
        // Atomic claim: the status guard is part of the UPDATE itself, so two
        // overlapping runs can't both flip (and both credit) the same row. A
        // read-then-update could, since both reads see PENDING_HOLD.
        const { count } = await tx.referral.updateMany({
          where: { id: r.id, status: "PENDING_HOLD" },
          data: { status: "CONVERTED", finalizedAt: now },
        });
        if (count === 0) return false;

        // Auto-increment creditBalance:
        //   - STUDENT: source of platform credit (also pushed to Stripe below)
        //   - INFLUENCER: source of "Available for payout" — admin's payout
        //                 panel reads this directly. Without this increment,
        //                 finalized commissions wouldn't show up.
        // TUTOR: skip — their "Available for payout" calc still uses
        //        sum(CONVERTED) - sum(paid-out) so it picks up the new row.
        if (isStudent || isInfluencer) {
          await tx.affiliate.update({
            where: { id: r.affiliateId },
            data: { creditBalance: { increment: r.rewardAmount } },
          });
        }
        return true;
      });
      if (!claimed) continue; // another run already finalized it

      // Push Stripe customer balance credit (students only — tutors/influencers
      // get cash payouts via the existing admin flow).
      if (isStudent && r.affiliate.user.stripeCustomerId) {
        try {
          await stripe.customers.createBalanceTransaction(
            r.affiliate.user.stripeCustomerId,
            {
              amount: -r.rewardAmount,
              currency: "aud",
              description: `Referral reward (hold finalized) — referral ${r.id}`,
              metadata: {
                referralId: r.id,
                affiliateId: r.affiliateId,
                type: "STUDENT_REFERRAL_CREDIT",
              },
            },
            // Stripe dedupes retries of the same credit for 24h.
            { idempotencyKey: `referral-credit-${r.id}` }
          );
        } catch (err) {
          summary.errors.push(`stripe ${r.id}: ${(err as Error).message}`);
        }
      }

      summary.finalized++;
      summary.stillActive++;
      console.log(
        `[cron-finalize] Referral ${r.id} finalized (${r.rewardAmount}c, ${r.affiliate.type})`
      );
    } catch (err) {
      summary.errors.push(`finalize ${r.id}: ${(err as Error).message}`);
    }
  }

  console.log(`[cron-finalize] Done`, summary);
  return NextResponse.json({ ok: true, ...summary });
}
