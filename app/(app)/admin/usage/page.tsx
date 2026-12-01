import Link from "next/link";
import { Prisma } from "@prisma/client";
import { ArrowLeft, Activity } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { ACCESS_GRANTING_STATUSES } from "@/lib/subscription";
import { sectionLabel } from "@/lib/activity-sections";
import { getSubjectMetadata } from "@/lib/subject-context";

export const dynamic = "force-dynamic";

// Admin access is enforced by app/(app)/admin/layout.tsx.

type Range = 7 | 30;
type Who = "all" | "paid";

const TZ = "Australia/Melbourne";
const STAFF_ROLES = ["ADMIN", "SUPER_ADMIN"];

function formatDuration(seconds: number): string {
  if (seconds < 60) return seconds > 0 ? "<1m" : "0m";
  const mins = Math.round(seconds / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatLastActive(d: Date | null): string {
  if (!d) return "Never";
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return mins <= 1 ? "Just now" : `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days}d ago`;
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: TZ });
}

type UserRow = {
  userId: string;
  totalSeconds: number;
  activeDays: number;
  lastActive: Date | null;
};

type SectionRow = { section: string; totalSeconds: number; users: number };
type UserSectionRow = { userId: string; section: string; totalSeconds: number };
type SubjectRow = { subjectSlug: string; totalSeconds: number; users: number };

export default async function AdminUsagePage({
  searchParams,
}: {
  searchParams: { range?: string; who?: string };
}) {
  const range: Range = searchParams.range === "7" ? 7 : 30;
  const who: Who = searchParams.who === "paid" ? "paid" : "all";
  const since = new Date(Date.now() - range * 24 * 60 * 60 * 1000);

  // Paying students (access-granting status), used for the filter and the Plan column.
  const paidEnrolments = await prisma.subjectEnrolment.findMany({
    where: { tier: "PAID", subscriptionStatus: { in: [...ACCESS_GRANTING_STATUSES] } },
    select: { userId: true },
    distinct: ["userId"],
  });
  const paidIdList = paidEnrolments.map((e) => e.userId);
  const paidIds = new Set(paidIdList);

  const scopeSql =
    who === "paid"
      ? paidIds.size > 0
        ? Prisma.sql`AND a."userId" IN (${Prisma.join(paidIdList)})`
        : Prisma.sql`AND FALSE`
      : Prisma.empty;

  const [userRows, sectionRows, userSectionRows, subjectRows] = await Promise.all([
    prisma.$queryRaw<UserRow[]>`
      SELECT a."userId",
             SUM(a."durationSeconds")::int AS "totalSeconds",
             COUNT(DISTINCT ((a."startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ})::date)::int AS "activeDays",
             MAX(a."startedAt" + make_interval(secs => a."durationSeconds")) AS "lastActive"
      FROM "UserActivity" a JOIN "User" u ON u.id = a."userId"
      WHERE a."startedAt" >= ${since} AND u.role::text NOT IN (${Prisma.join(STAFF_ROLES)}) ${scopeSql}
      GROUP BY a."userId"
      ORDER BY "totalSeconds" DESC`,
    prisma.$queryRaw<SectionRow[]>`
      SELECT a.section,
             SUM(a."durationSeconds")::int AS "totalSeconds",
             COUNT(DISTINCT a."userId")::int AS users
      FROM "UserActivity" a JOIN "User" u ON u.id = a."userId"
      WHERE a."startedAt" >= ${since} AND u.role::text NOT IN (${Prisma.join(STAFF_ROLES)}) ${scopeSql}
      GROUP BY a.section
      ORDER BY "totalSeconds" DESC`,
    prisma.$queryRaw<UserSectionRow[]>`
      SELECT a."userId", a.section, SUM(a."durationSeconds")::int AS "totalSeconds"
      FROM "UserActivity" a JOIN "User" u ON u.id = a."userId"
      WHERE a."startedAt" >= ${since} AND u.role::text NOT IN (${Prisma.join(STAFF_ROLES)}) ${scopeSql}
      GROUP BY a."userId", a.section`,
    prisma.$queryRaw<SubjectRow[]>`
      SELECT a."subjectSlug",
             SUM(a."durationSeconds")::int AS "totalSeconds",
             COUNT(DISTINCT a."userId")::int AS users
      FROM "UserActivity" a JOIN "User" u ON u.id = a."userId"
      WHERE a."startedAt" >= ${since} AND a."subjectSlug" IS NOT NULL
        AND u.role::text NOT IN (${Prisma.join(STAFF_ROLES)}) ${scopeSql}
      GROUP BY a."subjectSlug"
      ORDER BY "totalSeconds" DESC`,
  ]);

  // In "paid" view, list every paying student — including ones with zero
  // activity, since an idle subscriber is exactly who we want to spot.
  const rows: UserRow[] = [...userRows];
  if (who === "paid") {
    const seen = new Set(rows.map((r) => r.userId));
    for (const id of paidIdList) {
      if (!seen.has(id)) rows.push({ userId: id, totalSeconds: 0, activeDays: 0, lastActive: null });
    }
  }

  const userIds = rows.map((r) => r.userId);
  const [users, lastEver] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: userIds }, role: { notIn: ["ADMIN", "SUPER_ADMIN"] } },
      select: { id: true, email: true, name: true, role: true },
    }),
    // For idle paid students: when were they last seen at all (outside the range)?
    prisma.userActivity.groupBy({
      by: ["userId"],
      where: { userId: { in: rows.filter((r) => !r.lastActive).map((r) => r.userId) } },
      _max: { startedAt: true },
    }),
  ]);
  const userById = new Map(users.map((u) => [u.id, u]));
  const lastEverById = new Map(lastEver.map((l) => [l.userId, l._max.startedAt]));

  const sectionsByUser = new Map<string, UserSectionRow[]>();
  for (const r of userSectionRows) {
    const list = sectionsByUser.get(r.userId) ?? [];
    list.push(r);
    sectionsByUser.set(r.userId, list);
  }
  sectionsByUser.forEach((list) => list.sort((a, b) => b.totalSeconds - a.totalSeconds));

  const visibleRows = rows.filter((r) => userById.has(r.userId));
  const totalSeconds = userRows.reduce((sum, r) => sum + r.totalSeconds, 0);
  const activeStudents = userRows.length;
  const avgSeconds = activeStudents ? Math.round(totalSeconds / activeStudents) : 0;
  const sectionMax = sectionRows[0]?.totalSeconds ?? 0;

  const hrefFor = (next: { range?: Range; who?: Who }) => {
    const r = next.range ?? range;
    const w = next.who ?? who;
    return `/admin/usage?range=${r}&who=${w}`;
  };

  return (
    <div>
      <Link
        href="/admin"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-400 mb-4 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to admin
      </Link>

      <div className="mb-5">
        <div className="flex items-center gap-3 mb-1">
          <Activity className="h-6 w-6 lg:h-7 lg:w-7 text-brand-600 dark:text-brand-400" />
          <h1 className="text-2xl lg:text-3xl font-bold text-gray-900 dark:text-gray-100">Usage</h1>
        </div>
        <p className="text-sm lg:text-base text-gray-500 dark:text-gray-400 ml-9">
          Active time per student and section. Counts only time with the tab open and some
          activity in the last 5 minutes. Staff accounts are excluded.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-6">
        <FilterGroup>
          <FilterLink href={hrefFor({ range: 7 })} active={range === 7}>7 days</FilterLink>
          <FilterLink href={hrefFor({ range: 30 })} active={range === 30}>30 days</FilterLink>
        </FilterGroup>
        <FilterGroup>
          <FilterLink href={hrefFor({ who: "all" })} active={who === "all"}>All students</FilterLink>
          <FilterLink href={hrefFor({ who: "paid" })} active={who === "paid"}>
            Paid only ({paidIds.size})
          </FilterLink>
        </FilterGroup>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 mb-6">
        <StatCard label="Active students" value={activeStudents.toLocaleString()} />
        <StatCard label="Total time" value={formatDuration(totalSeconds)} />
        <StatCard label="Avg per active student" value={formatDuration(avgSeconds)} />
        <StatCard
          label="Most-used section"
          value={sectionRows[0] ? sectionLabel(sectionRows[0].section) : "—"}
          small
        />
      </div>

      <div className="grid gap-4 lg:gap-6 lg:grid-cols-2 mb-6">
        {/* Sections */}
        <Panel title="Time by section">
          {sectionRows.length === 0 ? (
            <EmptyNote />
          ) : (
            <ul className="space-y-3">
              {sectionRows.map((s) => (
                <li key={s.section}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-gray-800 dark:text-gray-200 truncate">
                      {sectionLabel(s.section)}
                    </span>
                    <span className="shrink-0 tabular-nums text-gray-500 dark:text-gray-400">
                      {formatDuration(s.totalSeconds)} · {s.users} {s.users === 1 ? "student" : "students"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-500"
                      style={{ width: `${sectionMax ? Math.max(2, (s.totalSeconds / sectionMax) * 100) : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Subjects */}
        <Panel title="Time by subject">
          {subjectRows.length === 0 ? (
            <EmptyNote />
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {subjectRows.map((s) => (
                <li key={s.subjectSlug} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                  <span className="font-medium text-gray-800 dark:text-gray-200">
                    {getSubjectMetadata(s.subjectSlug)?.displayName ?? s.subjectSlug}
                  </span>
                  <span className="tabular-nums text-gray-500 dark:text-gray-400">
                    {formatDuration(s.totalSeconds)} · {s.users} {s.users === 1 ? "student" : "students"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Students */}
      <Panel title={`Students (${visibleRows.length})`} flush>
        {visibleRows.length === 0 ? (
          <div className="p-5">
            <EmptyNote />
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {visibleRows.map((r) => {
              const u = userById.get(r.userId)!;
              const top = (sectionsByUser.get(r.userId) ?? []).slice(0, 3);
              const last = r.lastActive ?? lastEverById.get(r.userId) ?? null;
              const isPaid = paidIds.has(r.userId);
              return (
                <li key={r.userId} className="px-4 py-3.5 lg:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 dark:text-gray-100 truncate">
                        {u.name || u.email}
                      </p>
                      {u.name && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{u.email}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isPaid
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300"
                              : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                          }`}
                        >
                          {isPaid ? "Paid" : "Free"}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          Last active {formatLastActive(last)}
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">
                        {formatDuration(r.totalSeconds)}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {r.activeDays} {r.activeDays === 1 ? "day" : "days"} active
                      </p>
                    </div>
                  </div>
                  {top.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {top.map((s) => (
                        <span
                          key={s.section}
                          className="rounded-md bg-brand-50 dark:bg-brand-950 px-2 py-0.5 text-xs text-brand-700 dark:text-brand-300"
                        >
                          {sectionLabel(s.section)} · {formatDuration(s.totalSeconds)}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function FilterGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-1">
      {children}
    </div>
  );
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "bg-brand-600 text-white"
          : "text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
      }`}
    >
      {children}
    </Link>
  );
}

function StatCard({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 lg:p-5">
      <p
        className={`font-bold text-gray-900 dark:text-gray-100 ${
          small ? "text-base lg:text-lg leading-snug" : "text-2xl"
        }`}
      >
        {value}
      </p>
      <p className="text-xs lg:text-sm text-gray-500 dark:text-gray-400">{label}</p>
    </div>
  );
}

function Panel({
  title,
  children,
  flush,
}: {
  title: string;
  children: React.ReactNode;
  flush?: boolean;
}) {
  return (
    <section className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
      <h2 className="px-4 lg:px-5 pt-4 pb-3 text-sm font-semibold text-gray-900 dark:text-gray-100 border-b border-gray-100 dark:border-gray-800">
        {title}
      </h2>
      <div className={flush ? "" : "p-4 lg:p-5"}>{children}</div>
    </section>
  );
}

function EmptyNote() {
  return (
    <p className="text-sm text-gray-400 dark:text-gray-500">
      No activity recorded in this period yet. Tracking started on 2 Dec 2026.
    </p>
  );
}
