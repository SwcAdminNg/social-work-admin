"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/client";
import { getGovernanceSettings, updateGovernanceSettings } from "@/lib/api/governance-client";
import { ConfirmDialog } from "@/components/ui/overlays";
import { Switch } from "@/components/ui/primitives";
import { DashboardCard, relativeTime } from "./GovernanceUtils";

export const governanceSettingsKey = ["governance-settings"] as const;

export function useGovernanceSettings(enabled = true) {
  return useQuery({ queryKey: governanceSettingsKey, queryFn: getGovernanceSettings, staleTime: 30_000, enabled });
}

/** The switch between "a different person approves each stage" and "one person may approve everything". */
export function ApprovalModeCard({ onAssignApprover }: { onAssignApprover: () => void }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useGovernanceSettings();
  const [confirming, setConfirming] = useState(false);

  const update = useMutation({
    mutationFn: ({ on, reason }: { on: boolean; reason?: string }) => updateGovernanceSettings({ allow_single_approver: on, reason }),
    onSuccess: (next) => {
      queryClient.setQueryData(governanceSettingsKey, next);
      queryClient.invalidateQueries({ queryKey: ["approval-centre"] });
      toast.success(
        next.allow_single_approver ? "One person can now approve everything." : "Each stage needs a different person again.",
      );
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn't change the setting."),
  });

  if (isLoading) {
    return <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/60" aria-busy="true" aria-label="Loading approval setting" />;
  }
  if (isError || !data) {
    return (
      <DashboardCard className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-slate-600 dark:text-slate-300">
        The approval setting couldn&apos;t be loaded.
        <button type="button" onClick={() => refetch()} className="font-bold text-brand-600 dark:text-brand-400">
          Try again
        </button>
      </DashboardCard>
    );
  }

  const on = data.allow_single_approver;
  const approvers = data.full_approvers;

  return (
    <DashboardCard className="p-5">
      <Switch
        checked={on}
        disabled={update.isPending}
        onChange={(next) => (next ? setConfirming(true) : update.mutate({ on: false }))}
        label={<span className="font-display text-base font-bold text-slate-900 dark:text-white">Let one person approve everything</span>}
        description={
          <span className="block max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
            {on
              ? "On. One person can approve every stage, including their own work, if they hold the roles for it."
              : "Off. Each approval stage needs a different person, and nobody can approve their own work."}
          </span>
        }
      />

      {on && (
        <div className="mt-4 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-600 dark:border-ink-line dark:text-slate-300">
          {approvers.length > 0 ? (
            <p>
              Can approve every stage alone:{" "}
              <strong className="font-semibold text-slate-900 dark:text-white">{approvers.map((p) => p.name).join(", ")}</strong>
            </p>
          ) : (
            <p className="text-amber-700 dark:text-amber-300">Nobody holds all the approval roles yet, so no one can approve every stage alone.</p>
          )}
          <button type="button" onClick={onAssignApprover} className="mt-1 font-bold text-brand-600 hover:underline dark:text-brand-400">
            {approvers.length > 0 ? "Give someone else all approval roles" : "Give someone all approval roles"}
          </button>
        </div>
      )}

      {!data.governance_enabled && (
        <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">
          The approval workflow is turned off on this server, so this setting has no effect until it&apos;s turned on.
        </p>
      )}
      {data.updated_by && (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Last changed by {data.updated_by.name} {relativeTime(data.updated_at)}
        </p>
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        tone="warning"
        title="Let one person approve everything?"
        description="This applies to every course review and essay mark, straight away."
        confirmLabel="Turn on"
        reason={{ label: "Reason", placeholder: "e.g. Only one approver is available this month" }}
        onConfirm={(reason) => update.mutateAsync({ on: true, reason: reason || undefined })}
      >
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
          <li>People can approve work they wrote or edited, and approve more than one stage.</li>
          <li>They still need the role for each stage.</li>
          <li>The audit trail marks every decision made without a second person.</li>
          <li>If you turn it off later, stages already approved stay approved.</li>
        </ul>
      </ConfirmDialog>
    </DashboardCard>
  );
}
