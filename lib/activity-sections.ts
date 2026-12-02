import { isKnownSubject } from "@/lib/subject-context";

/**
 * Maps a URL path to a coarse "section" for usage analytics (UserActivity).
 * Computed server-side from the path so the client can't invent sections.
 *
 * Subject routes look like /{curriculum}/{subject}/... e.g. /vce/methods/topics/calculus.
 * When adding a new top-level area, add a branch here and a label in
 * ACTIVITY_SECTION_LABELS — anything unmatched lands in "other".
 */
export const ACTIVITY_SECTION_LABELS = {
  onboarding: "Onboarding",
  dashboard: "Dashboard",
  subject_home: "Subject home",
  topics: "Topics",
  past_papers: "Past papers",
  past_paper_questions: "Past-paper questions",
  question_sets: "Question sets",
  practice: "Practice",
  practice_exam: "Practice exams",
  history: "History",
  bookmarks: "Bookmarks",
  search: "Search",
  profile: "Profile & billing",
  referrals: "Referrals",
  teacher: "Teacher tools",
  admin: "Admin",
  marketing: "Marketing pages",
  other: "Other",
} as const;

export type ActivitySection = keyof typeof ACTIVITY_SECTION_LABELS;

export function sectionLabel(section: string): string {
  return ACTIVITY_SECTION_LABELS[section as ActivitySection] ?? section;
}

export function classifyPath(path: string): {
  section: ActivitySection;
  subjectSlug: string | null;
} {
  const segs = path.split("?")[0].split("/").filter(Boolean);
  const first = segs[0] ?? "";

  switch (first) {
    case "":
      return { section: "marketing", subjectSlug: null };
    case "welcome":
      return { section: "onboarding", subjectSlug: null };
    case "dashboard":
      return { section: "dashboard", subjectSlug: null };
    case "history":
      return { section: "history", subjectSlug: null };
    case "search":
      return { section: "search", subjectSlug: null };
    case "profile":
      return { section: "profile", subjectSlug: null };
    case "referrals":
      return { section: "referrals", subjectSlug: null };
    case "teacher":
      return { section: "teacher", subjectSlug: null };
    case "print":
      return { section: "teacher", subjectSlug: null };
    case "admin":
      return { section: "admin", subjectSlug: null };
    case "pricing":
    case "about":
    case "faqs":
    case "tools":
    case "try":
    case "methods":
    case "specialist":
    case "general":
    case "foundation":
    case "teachers":
    case "privacy":
    case "terms":
      return { section: "marketing", subjectSlug: null };
  }

  // /{curriculum}/{subject}/...
  const subject = segs[1];
  if (segs.length >= 2 && subject && isKnownSubject(subject)) {
    const area = segs[2];
    const sub = segs[3];
    let section: ActivitySection;
    if (!area) section = "subject_home";
    else if (area === "topics") section = "topics";
    else if (area === "exams") section = "past_papers";
    else if (area === "questions") section = sub === "set" ? "question_sets" : "past_paper_questions";
    else if (area === "practice") {
      section = sub && sub.toLowerCase().startsWith("exam") ? "practice_exam" : "practice";
    } else if (area === "history") section = "history";
    else if (area === "bookmark") section = "bookmarks";
    else section = "other";
    return { section, subjectSlug: subject };
  }

  return { section: "other", subjectSlug: null };
}
