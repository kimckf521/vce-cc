import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
import { sendEmail } from "@/lib/email";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { ACCESS_GRANTING_STATUSES } from "@/lib/subscription";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALERT_TO_EMAIL =
  process.env.ADMIN_NOTIFICATION_EMAIL ??
  process.env.REPORT_TO_EMAIL ??
  "support@atarhero.com.au";

/**
 * GET /api/cron/reconcile-subscriptions — daily safety net for missed or
 * failed Stripe webhooks.
 *
 * Every enrolment row that still GRANTS access (tier PAID, or an access
 * status) is checked against the subscription's live state in Stripe. Stripe
 * is the source of truth: drifted rows are corrected (status, tier, period
 * end, cancel flag) and the team gets one email listing what changed.
 *
 * Deliberately conservative: a subscription Stripe can't return (wrong mode,
 * deleted, API error) is reported, never modified. Rows are only ever moved to
 * match a subscription object Stripe actually returned.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await prisma.subjectEnrolment.findMany({
    where: {
      stripeSubscriptionId: { not: null },
      OR: [
        { tier: "PAID" },
        { subscriptionStatus: { in: [...ACCESS_GRANTING_STATUSES] } },
      ],
    },
    select: {
      stripeSubscriptionId: true,
      tier: true,
      subscriptionStatus: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
      user: { select: { email: true } },
    },
  });

  const bySub = new Map<string, typeof rows>();
  for (const r of rows) {
    const id = r.stripeSubscriptionId!;
    bySub.set(id, [...(bySub.get(id) ?? []), r]);
  }

  const stripe = getStripe();
  const fixed: string[] = [];
  const problems: string[] = [];

  for (const [subId, subRows] of Array.from(bySub.entries())) {
    let sub;
    try {
      sub = await stripe.subscriptions.retrieve(subId);
    } catch (err) {
      problems.push(`${subId} (${subRows[0].user.email}): ${(err as Error).message}`);
      continue;
    }

    const hasAccess = (ACCESS_GRANTING_STATUSES as readonly string[]).includes(sub.status);
    const tier = hasAccess ? "PAID" : "FREE";
    const periodEndSeconds = sub.items.data[0]?.current_period_end ?? 0;
    const currentPeriodEnd = periodEndSeconds ? new Date(periodEndSeconds * 1000) : null;

    const drifted = subRows.some(
      (r) =>
        r.tier !== tier ||
        r.subscriptionStatus !== sub.status ||
        r.cancelAtPeriodEnd !== sub.cancel_at_period_end ||
        (currentPeriodEnd !== null &&
          r.currentPeriodEnd?.getTime() !== currentPeriodEnd.getTime())
    );
    if (!drifted) continue;

    await prisma.subjectEnrolment.updateMany({
      where: { stripeSubscriptionId: subId },
      data: {
        tier,
        subscriptionStatus: sub.status,
        cancelAtPeriodEnd: sub.cancel_at_period_end,
        ...(currentPeriodEnd ? { currentPeriodEnd } : {}),
      },
    });
    const before = subRows[0];
    fixed.push(
      `${subRows[0].user.email} (${subId}): ${before.tier}/${before.subscriptionStatus} → ${tier}/${sub.status}`
    );
  }

  let emailed = false;
  if (fixed.length > 0 || problems.length > 0) {
    const text = [
      "Daily Stripe reconciliation found enrolments that didn't match Stripe.",
      "",
      fixed.length ? `Corrected to match Stripe (${fixed.length}):` : "",
      ...fixed.map((l) => `  • ${l}`),
      "",
      problems.length ? `Could not check — left unchanged (${problems.length}):` : "",
      ...problems.map((l) => `  • ${l}`),
      "",
      "Usually this means a webhook was missed. Check the Stripe webhook log if it repeats.",
    ]
      .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
      .join("\n");
    const res = await sendEmail({
      to: ALERT_TO_EMAIL,
      subject: `[ATAR Hero] Subscription reconciliation: ${fixed.length} fixed, ${problems.length} unchecked`,
      text,
    });
    emailed = res.ok;
  }

  console.log("[cron-reconcile] done", {
    checked: bySub.size,
    fixed: fixed.length,
    problems: problems.length,
  });
  return NextResponse.json({
    ok: true,
    checked: bySub.size,
    fixed: fixed.length,
    problems: problems.length,
    emailed,
  });
}
