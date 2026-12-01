import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { isAdminRole } from "@/lib/utils";
import { hasActiveSubscription } from "@/lib/subscription";

/**
 * Returns true when the current user is allowed to access paid practice modes
 * (exam2a, exam2b, exam2ab). Admins and active paid subscribers pass; everyone
 * else is gated. Used by per-page gates so /practice/exam1 stays free.
 */
export async function canAccessPaidPractice(): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true },
  });
  if (isAdminRole(dbUser?.role)) return true;

  return hasActiveSubscription(user.id);
}

/**
 * Item types a FREE practice mode can serve for a subject. Mirrors the free
 * modes in practice/session/page.tsx (getPaperStructure): Exam 1 is free for
 * every subject, and all of Foundation's practice is free.
 *   Methods / Specialist : Exam 1 = SHORT_ANSWER + EXTENDED_ANSWER
 *   General              : Exam 1 = MCQ
 *   Foundation           : everything (MCQ + EXTENDED_ANSWER sections)
 * Keep in sync with getPaperStructure if a paper's shape changes.
 */
const FREE_PRACTICE_ITEM_TYPES: Record<string, ReadonlySet<string> | "all"> = {
  "mathematical-methods": new Set(["SHORT_ANSWER", "EXTENDED_ANSWER"]),
  "vce-specialist": new Set(["SHORT_ANSWER", "EXTENDED_ANSWER"]),
  "vce-general": new Set(["MCQ"]),
  "vce-foundation": "all",
};

export function isFreePracticeItemType(subjectSlug: string, itemType: string): boolean {
  const allowed = FREE_PRACTICE_ITEM_TYPES[subjectSlug];
  if (!allowed) return false;
  return allowed === "all" || allowed.has(itemType);
}
