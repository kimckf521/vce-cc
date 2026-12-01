# Stale PAID enrolments downgraded — 2026-12-02

5 accounts had SubjectEnrolment rows at tier=PAID / status=active with no paying
live Stripe subscription. Downgraded to tier=FREE, subscriptionStatus=canceled.

| Account | Reason |
|---|---|
| chuajustin1@gmail.com (INFLUENCER) | live sub_1TW5jd… canceled ~2026-10-04; founder chose not to keep comp access |
| test-paid-1@example.com | live sub canceled ~2026-09-07 (test account) |
| freetiertest@vcemethods.local | live sub ended ~2026-06 (test account) |
| dicksonly@hotmail.com | only a sandbox subscription (never paid live) |
| chiuoiping@outlook.com | only a sandbox subscription (never paid live) |

Root cause for the live ones: legacy subscriptions carry metadata
subjectSlug=mathematical-methods only, so the cancel webhook updated the Methods
row but left the Specialist/Foundation/General rows (added 2026-05-24) at PAID.

Rollback: restore each row in rollback.json by id (tier, subscriptionStatus).
