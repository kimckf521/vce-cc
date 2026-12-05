/**
 * Mark / bookmark buttons on the public content pages (past papers + question
 * pages).
 *
 * They follow the same rule as /api/attempts — "save what you can access"
 * (lib/subscription.ts canAccessTopic): a free account saves on its subject's
 * free preview topic only, VCE Maths saves everywhere. So a locked button must
 * point where a click can actually be honoured. Before this, every locked
 * button on a past paper said "Sign up free to save your progress" — but a
 * free account then got a 403 on any question outside the preview topic, which
 * is most of every paper.
 *
 * Pure (no DB) so it can be unit-tested; callers resolve the user's access.
 */

export type ProgressLockProps =
  | Record<string, never>
  | { canTrackProgress: false; lockedCtaHref: string; lockedTitle: string };

export function progressLockProps(opts: {
  /** A logged-in user. */
  signedIn: boolean;
  /** Admin, or an active VCE Maths subscriber for this subject. */
  savesEverywhere: boolean;
  /** The question's topic slug (the group leader's, as the question page uses). */
  topicSlug: string;
  /** FREE_PREVIEW_TOPIC_BY_SUBJECT[dbSubjectSlug], or null if the subject has none. */
  freeTopicSlug: string | null;
  /** Where signup should return the visitor to. */
  returnPath: string;
}): ProgressLockProps {
  const onFreeTopic = opts.freeTopicSlug !== null && opts.topicSlug === opts.freeTopicSlug;

  if (opts.signedIn && (opts.savesEverywhere || onFreeTopic)) return {};

  if (!opts.signedIn && onFreeTopic) {
    return {
      canTrackProgress: false,
      lockedCtaHref: `/signup?next=${encodeURIComponent(opts.returnPath)}`,
      lockedTitle: "Sign up free to save your progress",
    };
  }

  return {
    canTrackProgress: false,
    lockedCtaHref: "/pricing",
    lockedTitle: opts.signedIn
      ? "Upgrade to save your progress"
      : "Saving progress on this topic is part of VCE Maths",
  };
}
