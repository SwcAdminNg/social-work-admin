"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/client";
import {
  getCourseGovernance,
  listCourseVersions,
  openCourseRevision,
  rollbackCourseVersion,
  withdrawRevision,
} from "@/lib/api/governance-client";
import { ConfirmDialog } from "@/components/ui/overlays";
import { RevisionActionDialog } from "@/components/governance/RevisionActionDialog";
import type { CourseDetail } from "@/lib/api/courses.types";
import type { CourseVersion } from "@/lib/api/governance.types";
import { IconSpinner } from "@/components/dashboard/icons";
import { Badge, DashboardCard, formatDate, humanize, riskTone } from "@/components/governance/GovernanceUtils";

export function CourseGovernanceTab({
  course,
  onRefresh,
}: {
  course: CourseDetail;
  onRefresh: () => void;
}) {
  const [versions, setVersions] = useState<CourseVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [rollback, setRollback] = useState<CourseVersion | null>(null);
  const governance = course.governance;
  const openRevision = governance?.open_revision;

  async function loadVersions(showLoading = true) {
    if (showLoading) setLoading(true);
    try {
      setVersions(await listCourseVersions(course.id));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Failed to load version history.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    listCourseVersions(course.id)
      .then((items) => {
        if (!cancelled) setVersions(items);
      })
      .catch((error) => {
        if (!cancelled) toast.error(error instanceof ApiError ? error.message : "Failed to load version history.");
      });
    return () => {
      cancelled = true;
    };
  }, [course.id]);

  async function run(action: string, fn: () => Promise<unknown>, success: string) {
    setActing(action);
    try {
      await fn();
      toast.success(success);
      onRefresh();
      await loadVersions(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Action failed.");
    } finally {
      setActing(null);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
      {submitting && openRevision && (
        <RevisionActionDialog
          action="SUBMIT"
          revision={{ id: openRevision.id }}
          onClose={() => setSubmitting(false)}
          onDone={(_, message) => {
            toast.success(message);
            onRefresh();
          }}
        />
      )}
      <ConfirmDialog
        open={!!rollback}
        onOpenChange={(open) => !open && setRollback(null)}
        title={`Go back to version ${rollback?.version_label ?? rollback?.label ?? ""}?`}
        description="This starts a new revision with that version's content. Learners see it once it's approved and published."
        confirmLabel="Start rollback"
        reason={{ label: "Reason" }}
        onConfirm={(reason) => {
          const version = rollback;
          if (version) return run(`rollback-${version.id}`, () => rollbackCourseVersion(course.id, version.id, reason), "Rollback revision created.");
        }}
      />
      <div className="flex flex-col gap-5">
        <DashboardCard className="p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={governance?.governance_enabled ? "green" : "gray"}>
                  Governance {governance?.governance_enabled ? "on" : "off"}
                </Badge>
                <Badge tone={course.governance_status === "ARCHIVED" ? "red" : "blue"}>
                  {humanize(course.governance_status ?? governance?.lifecycle)}
                </Badge>
                {(course.current_version_label ?? governance?.current_version_label) && (
                  <Badge tone="gray">v{course.current_version_label ?? governance?.current_version_label}</Badge>
                )}
              </div>
              <h3 className="font-display mt-3 text-sm font-bold text-slate-900 dark:text-white">Course lifecycle</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Draft edits on published courses are held in a working copy until review and publish.
              </p>
            </div>
            <button
              type="button"
              disabled={!!acting}
              onClick={() => run("refresh", () => getCourseGovernance(course.id), "Governance refreshed.")}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 dark:border-ink-line dark:text-slate-200"
            >
              Refresh
            </button>
          </div>
        </DashboardCard>

        <DashboardCard className="p-5">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Open revision</h3>
          {openRevision ? (
            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{humanize(openRevision.kind)}</Badge>
                <Badge tone="amber">{humanize(openRevision.status)}</Badge>
                {openRevision.is_editable !== undefined && (
                  <Badge tone={openRevision.is_editable ? "green" : "red"}>
                    {openRevision.is_editable ? "Editable" : "Locked"}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/dashboard/approval-centre/revisions/${openRevision.id}`} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white no-underline">
                  Open review
                </Link>
                {openRevision.status === "DRAFT" && (
                  <button
                    type="button"
                    disabled={!!acting}
                    onClick={() => setSubmitting(true)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold dark:border-ink-line"
                  >
                    Submit for review
                  </button>
                )}
                {openRevision.status !== "DRAFT" && openRevision.status !== "PUBLISHED" && (
                  <button
                    type="button"
                    disabled={!!acting}
                    onClick={() => run("withdraw", () => withdrawRevision(openRevision.id), "Revision withdrawn.")}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold dark:border-ink-line"
                  >
                    Withdraw
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">No open revision for this course.</p>
              <button
                type="button"
                disabled={!!acting}
                onClick={() => run("open", () => openCourseRevision(course.id), "Working copy opened.")}
                className="mt-3 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold dark:border-ink-line"
              >
                Open working copy
              </button>
            </div>
          )}
        </DashboardCard>
      </div>

      <DashboardCard>
        <div className="border-b border-slate-200 p-4 dark:border-ink-line">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Version history</h3>
        </div>
        {loading ? (
          <p className="p-4 text-sm text-slate-500">Loading versions...</p>
        ) : versions.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No versions recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-ink-line">
            {versions.map((version) => {
              const label = version.version_label ?? version.label ?? version.id;
              return (
                <div key={version.id} className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">v{label}</span>
                        {version.is_current && <Badge tone="green">Current</Badge>}
                        {version.risk_level && <Badge tone={riskTone(version.risk_level)}>{humanize(version.risk_level)}</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(version.published_at ?? version.approved_at)}</p>
                    </div>
                    {!version.is_current && version.has_snapshot && (
                      <button
                        type="button"
                        disabled={!!acting}
                        onClick={() => setRollback(version)}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold dark:border-ink-line"
                      >
                        {acting === `rollback-${version.id}` && <IconSpinner />}
                        Rollback
                      </button>
                    )}
                  </div>
                  {version.reason && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{version.reason}</p>}
                </div>
              );
            })}
          </div>
        )}
      </DashboardCard>
    </div>
  );
}
