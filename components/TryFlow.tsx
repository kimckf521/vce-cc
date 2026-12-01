"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, ArrowRight } from "lucide-react";
import type { QuestionGroupData } from "@/lib/question-groups";

// Statically imported so the questions are in the first HTML. It used to be
// ssr:false, which shipped a blank page until ~115 KB of JS + KaTeX loaded;
// QuestionGroup already server-renders fine on the paper and question pages.
// For anon users it shows the question + worked solution but no save buttons.
import QuestionGroup from "@/components/QuestionGroup";

type Props = {
  groups: QuestionGroupData[];
  subjectName: string;
};

/**
 * Anonymous "taste": renders a handful of free Algebra questions for a
 * logged-out visitor — answer + reveal solutions, but no saving (saving is the
 * reason to register). Then a wall inviting a free account. No load-more, no DB
 * writes; reuses QuestionGroup exactly as a free user sees it on the topic page.
 */
export default function TryFlow({ groups, subjectName }: Props) {
  // Locked save buttons send the visitor to signup and back here, instead of
  // a silent dead tap.
  const pathname = usePathname();
  return (
    <div className="space-y-4 lg:space-y-5">
      {groups.map((group, i) => (
        <QuestionGroup
          key={group.key}
          year={group.year}
          examType={group.examType}
          sectionLabel={group.sectionLabel}
          questionIndex={i + 1}
          frequency={group.frequency}
          topic={group.topicName}
          subtopics={group.subtopics}
          calculatorAllowed={group.calculatorAllowed}
          parts={group.parts}
          isAdmin={false}
          canTrackProgress={false}
          lockedCtaHref={`/signup?next=${encodeURIComponent(pathname)}`}
          lockedTitle="Sign up free to save your progress"
          hideTopicBadge
        />
      ))}

      {/* Register wall — honest about the free tier: a free account keeps you
          practising + saves progress; paid unlocks the other topics. */}
      <div className="rounded-2xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/40 p-6 text-center lg:p-8">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 dark:bg-brand-900">
          <Sparkles className="h-5 w-5 text-brand-600 dark:text-brand-400" />
        </div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 lg:text-xl">
          That&apos;s the free Algebra set for {subjectName}
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-gray-600 dark:text-gray-400 lg:text-base">
          Create a <strong>free account</strong> to keep practising and{" "}
          <strong>save your progress</strong> — no card needed. Unlock every
          topic and timed exams across all 4 subjects with VCE Maths.
        </p>
        <Link
          href="/signup"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-700 lg:text-base"
        >
          Create your free account
          <ArrowRight className="h-4 w-4" />
        </Link>
        <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
          Already have one?{" "}
          <Link
            href="/login"
            className="underline hover:text-brand-600 dark:hover:text-brand-400"
          >
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
