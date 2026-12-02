import { ExternalLink, FileText } from "lucide-react";
import { vcaaHomeHref } from "@/lib/vcaa-status";

/**
 * Shown in place of the usual VCAA copyright notice on a solutions-only paper
 * (see lib/solutions-only.ts).
 *
 * The usual notice says "exam questions on this page are reproduced from past
 * VCAA examinations" — false here, because the questions are deliberately left
 * out. And because the page carries solutions without the questions they answer,
 * a student who lands from search has to be told, prominently, to open the
 * official paper beside it. A footnote-sized line would leave them looking at
 * answers to questions they cannot see.
 */
interface SolutionsOnlyNoticeProps {
  year: number;
  examLabel: string;
  subjectDisplayName: string;
  /** VCAA's own PDF of this paper once published, else null. */
  paperUrl: string | null;
}

/**
 * Fallback only. The notice appears once a paper has questions, by which point
 * `pdfUrl` should already hold VCAA's own PDF link — and it must be VCAA's URL,
 * never a copy re-hosted in our storage, which would republish the whole paper.
 * VCAA moves its past-exam pages around (several plausible paths 404'd on
 * 2026-10-14), so the fallback is the homepage, which is stable.
 */


export default function SolutionsOnlyNotice({
  year,
  examLabel,
  subjectDisplayName,
  paperUrl,
}: SolutionsOnlyNoticeProps) {
  return (
    <div className="mb-8 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40 lg:p-6">
      <div className="flex items-start gap-3">
        <FileText
          className="mt-0.5 h-5 w-5 shrink-0 text-brand-600 dark:text-brand-400"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 dark:text-gray-100">
            Open the {year} {examLabel} paper alongside this page
          </p>
          <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We don&rsquo;t reproduce VCAA&rsquo;s {year} questions. Every worked solution
            below is our own, numbered to match the official {subjectDisplayName} paper.
          </p>
          <a
            href={paperUrl ?? vcaaHomeHref()}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:text-brand-300"
          >
            {paperUrl ? `Open the ${year} paper on the VCAA site` : "Find the paper on the VCAA site"}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
            ATAR Hero is not affiliated with, endorsed by or associated with the Victorian
            Curriculum and Assessment Authority (VCAA).
          </p>
        </div>
      </div>
    </div>
  );
}
