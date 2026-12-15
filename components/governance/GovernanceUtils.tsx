import Link from "next/link";
import type { GovernanceRole, StaffRoleAssignment } from "@/lib/api/governance.types";

export const roleOptions = [
  "INSTRUCTOR",
  "CONTENT_DEVELOPER",
  "ACADEMIC_REVIEWER",
  "ASSESSMENT_MODERATOR",
  "QA_REVIEWER",
  "COURSE_LEAD",
  "LEAD_ASSESSOR",
  "HEAD_OF_LEARNING",
  "PLATFORM_ADMIN",
] as const;

export const roleDetails: Record<(typeof roleOptions)[number], { group: "Authoring" | "Review" | "Approval"; description: string }> = {
  INSTRUCTOR: { group: "Authoring", description: "Teaches and authors course content." },
  CONTENT_DEVELOPER: { group: "Authoring", description: "Builds draft content and submits it for review." },
  ACADEMIC_REVIEWER: { group: "Review", description: "Approves the academic review stage." },
  ASSESSMENT_MODERATOR: { group: "Review", description: "Approves the assessment stage and moderates essay marks." },
  QA_REVIEWER: { group: "Review", description: "Approves the quality review stage and small fixes." },
  COURSE_LEAD: { group: "Approval", description: "Approves the course lead stage and essay results, and can edit the course." },
  LEAD_ASSESSOR: { group: "Approval", description: "Approves final essay results." },
  HEAD_OF_LEARNING: { group: "Approval", description: "Gives final approval, and can force-approve in an emergency." },
  PLATFORM_ADMIN: { group: "Approval", description: "Publishes and archives courses, and manages staff roles. Doesn't approve content." },
};

/** Together these cover every stage of a course review (the API works out the same thing per person). */
export const approvalRoles: GovernanceRole[] = [
  "ACADEMIC_REVIEWER",
  "ASSESSMENT_MODERATOR",
  "QA_REVIEWER",
  "COURSE_LEAD",
  "HEAD_OF_LEARNING",
];

/** A grant that counts today: not revoked and not past its expiry. */
export function isActiveGrant(grant: StaffRoleAssignment): boolean {
  return !grant.revoked_at && !(grant.expires_at && new Date(grant.expires_at).getTime() <= Date.now());
}

/** "A", "A and B", "A, B and C". */
export function listNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const DAY_MS = 86_400_000;

/** Short, human relative time such as "in 3 days", "2 hours ago", "today". */
export function relativeTime(value?: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute");
  if (abs < DAY_MS) return rtf.format(Math.round(diff / 3_600_000), "hour");
  if (abs < 30 * DAY_MS) return rtf.format(Math.round(diff / DAY_MS), "day");
  if (abs < 365 * DAY_MS) return rtf.format(Math.round(diff / (30 * DAY_MS)), "month");
  return rtf.format(Math.round(diff / (365 * DAY_MS)), "year");
}

/** Days until the date (negative when in the past), or null when missing. */
export function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return null;
  return (time - Date.now()) / DAY_MS;
}

export function initialsOf(name?: string | null): string {
  if (!name || typeof name !== "string") return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function Avatar({ name, src, size = "md" }: { name?: string | null; src?: string | null; size?: "sm" | "md" }) {
  const sizes = size === "sm" ? "h-6 w-6 text-[0.6rem]" : "h-9 w-9 text-xs";
  return (
    <span
      className={`${sizes} inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-600/10 font-bold text-brand-600 dark:bg-brand-400/15 dark:text-brand-400`}
      aria-hidden="true"
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-100 dark:divide-ink-line" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
          <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 rounded bg-slate-100 dark:bg-slate-800" />
            <div className="h-3 w-1/5 rounded bg-slate-100 dark:bg-slate-800" />
          </div>
          <div className="hidden h-6 w-24 rounded-full bg-slate-100 sm:block dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

export function humanize(value?: string | null): string {
  if (!value) return "-";
  return String(value)
    .toLowerCase()
    .split("_")
    .map((part) => (part === "qa" ? "QA" : part === "of" ? "of" : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(" ");
}

export function formatDate(value?: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function Badge({
  children,
  tone = "gray",
}: {
  children: React.ReactNode;
  tone?: "gray" | "green" | "amber" | "red" | "blue";
}) {
  const classes = {
    gray: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    red: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300",
    blue: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
  }[tone];

  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${classes}`}>
      {children}
    </span>
  );
}

export function riskTone(risk?: string | null): "gray" | "green" | "amber" | "red" {
  if (risk === "HIGH") return "red";
  if (risk === "MEDIUM") return "amber";
  if (risk === "LOW") return "green";
  return "gray";
}

export function DashboardCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl bg-white dark:bg-ink-surface border border-slate-200 dark:border-ink-line ${className}`}>
      {children}
    </div>
  );
}

export function ItemLink({ kind, id, children }: { kind: string; id: string; children: React.ReactNode }) {
  const href =
    kind === "ESSAY_MARK"
      ? `/dashboard/approval-centre/marks/${id}`
      : `/dashboard/approval-centre/revisions/${id}`;
  return (
    <Link href={href} className="font-semibold text-brand-600 dark:text-brand-400 hover:underline no-underline">
      {children}
    </Link>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: React.ReactNode }[];
}) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/70" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all ${
            value === option.value
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
