"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/client";
import { grantStaffRoles, listStaffRoles } from "@/lib/api/governance-client";
import type { GovernanceRole } from "@/lib/api/governance.types";
import { IconSpinner, IconX } from "@/components/dashboard/icons";
import { governanceSettingsKey, useGovernanceSettings } from "./ApprovalModeCard";
import { approvalRoles, humanize, isActiveGrant, listNames, roleDetails, roleOptions, Segmented } from "./GovernanceUtils";
import { CourseSearchSelect, UserSearchSelect, type SelectedCourse, type SelectedUser } from "./SearchSelects";
import { DatePicker, formatValue } from "@/components/ui/date-picker";

const roleGroups = ["Authoring", "Review", "Approval"] as const;

const roleSets: { label: string; hint: string; roles: GovernanceRole[] }[] = [
  { label: "All approval roles", hint: "Every review stage, up to final approval", roles: approvalRoles },
  { label: "Reviewer", hint: "Academic, assessment and quality review", roles: ["ACADEMIC_REVIEWER", "ASSESSMENT_MODERATOR", "QA_REVIEWER"] },
  { label: "Course owner", hint: "Writes the course and gives course lead approval", roles: ["CONTENT_DEVELOPER", "COURSE_LEAD"] },
];

const expiryPresets = [
  { key: "never", label: "No expiry", days: null },
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
  { key: "365", label: "1 year", days: 365 },
  { key: "custom", label: "Custom", days: null },
] as const;

type ExpiryKey = (typeof expiryPresets)[number]["key"];

function expiresAt(expiry: ExpiryKey, custom: string): string | null {
  const choice = expiryPresets.find((p) => p.key === expiry);
  if (choice?.days) return new Date(Date.now() + choice.days * 86_400_000).toISOString();
  return expiry === "custom" && custom ? new Date(custom).toISOString() : null;
}

export interface GrantPreset {
  user?: SelectedUser | null;
  course?: SelectedCourse | null;
  roles?: GovernanceRole[];
}

export function GrantRoleDrawer({
  open,
  onOpenChange,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preset?: GrantPreset;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] data-[state=open]:animate-[fadeIn_150ms_ease-out]" />
        <Dialog.Content
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-white shadow-2xl outline-none dark:bg-ink-surface data-[state=open]:animate-[slideInRight_220ms_cubic-bezier(0.16,1,0.3,1)]"
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-ink-line">
            <div>
              <Dialog.Title className="font-display text-lg font-bold text-slate-900 dark:text-white">Assign roles</Dialog.Title>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Pick as many as you need. They apply straight away.</p>
            </div>
            <Dialog.Close className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label="Close">
              <IconX size={18} />
            </Dialog.Close>
          </div>

          <GrantRoleForm preset={preset} onDone={() => onOpenChange(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Mounted fresh each time the drawer opens, so the form always starts clean (or from the preset). */
function GrantRoleForm({ preset, onDone }: { preset?: GrantPreset; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<SelectedUser | null>(preset?.user ?? null);
  const [picked, setPicked] = useState<GovernanceRole[]>(preset?.roles ?? []);
  const [scope, setScope] = useState<"platform" | "course">(preset?.course ? "course" : "platform");
  const [courses, setCourses] = useState<SelectedCourse[]>(preset?.course ? [preset.course] : []);
  const [expiry, setExpiry] = useState<ExpiryKey>("never");
  const [customExpiry, setCustomExpiry] = useState("");
  const [reason, setReason] = useState("");
  const settings = useGovernanceSettings();

  const existing = useQuery({
    queryKey: ["staff-roles", "user", user?.id],
    queryFn: () => listStaffRoles({ user_id: user!.id }),
    enabled: !!user,
  });
  const held = user ? (existing.data?.items ?? []).filter(isActiveGrant) : [];
  const loadingHeld = !!user && existing.isLoading;

  /** Whether they already have the role everywhere it's being given, and a note when they have it in part. */
  function heldState(role: GovernanceRole): { complete: boolean; note: string | null } {
    const grants = held.filter((g) => g.role === role);
    const platform = grants.some((g) => !g.course_id);
    if (scope === "platform") {
      if (platform) return { complete: true, note: "Already has it" };
      return { complete: false, note: grants.length ? `Has it on ${grants.length} course${grants.length === 1 ? "" : "s"}` : null };
    }
    if (platform) return { complete: true, note: "Has it on every course" };
    const on = courses.filter((c) => grants.some((g) => g.course_id === c.id)).length;
    if (on && on === courses.length) return { complete: true, note: "Already has it" };
    return { complete: false, note: on ? `Has it on ${on} of ${courses.length} courses` : null };
  }

  const adding = picked.filter((role) => !heldState(role).complete);

  function toggle(role: GovernanceRole) {
    setPicked((cur) => (cur.includes(role) ? cur.filter((r) => r !== role) : [...cur, role]));
  }

  function toggleSet(roles: GovernanceRole[]) {
    const complete = roles.every((r) => picked.includes(r));
    setPicked((cur) => (complete ? cur.filter((r) => !roles.includes(r)) : [...new Set([...cur, ...roles])]));
  }

  const grant = useMutation({
    mutationFn: () =>
      grantStaffRoles({
        user_id: user!.id,
        roles: adding,
        course_ids: scope === "course" ? courses.map((c) => c.id) : [],
        reason: reason.trim() || null,
        expires_at: expiresAt(expiry, customExpiry),
      }),
    onSuccess: () => {
      toast.success(`${user?.name} now has ${adding.length === 1 ? `the ${humanize(adding[0])} role` : `${adding.length} more roles`}.`);
      queryClient.invalidateQueries({ queryKey: ["staff-roles"] });
      queryClient.invalidateQueries({ queryKey: governanceSettingsKey });
      onDone();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn't assign the roles."),
  });

  const missing = !user
    ? "Choose a person to continue."
    : scope === "course" && courses.length === 0
      ? "Choose at least one course."
      : adding.length === 0
        ? "Choose at least one new role."
        : expiry === "custom" && !customExpiry
          ? "Pick an expiry date."
          : null;

  // What they'd hold where these roles apply, to explain what that lets them do alone.
  const approvalAfter = approvalRoles.filter((r) => picked.includes(r) || heldState(r).complete);
  let approvalNote: string | null = null;
  if (settings.data && approvalAfter.length > 1 && adding.some((r) => approvalRoles.includes(r))) {
    if (!settings.data.allow_single_approver) {
      approvalNote =
        "They can hold all of these, but may only approve one stage of each course review. To change that, turn on “Let one person approve everything”.";
    } else if (approvalAfter.length === approvalRoles.length) {
      approvalNote = "They'll be able to approve every stage on their own.";
    }
  }

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (!missing && !loadingHeld) grant.mutate();
      }}
    >
      <div className="flex-1 space-y-7 overflow-y-auto px-4 dark:[color-scheme:dark] py-6 sm:px-6">
        <Step title="Person">
          <UserSearchSelect value={user} onChange={setUser} placeholder="Search by name or email" />
        </Step>

        <Step title="Where">
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { value: "platform", label: "Every course" },
              { value: "course", label: "Chosen courses" },
            ]}
          />
          {scope === "course" && (
            <div className="mt-3 space-y-2">
              {courses.map((course) => (
                <div key={course.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 py-1.5 pl-3.5 pr-1.5 dark:border-ink-line">
                  <span className="min-w-0 truncate text-sm font-semibold text-slate-900 dark:text-white">{course.title}</span>
                  <button
                    type="button"
                    onClick={() => setCourses((cur) => cur.filter((c) => c.id !== course.id))}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    aria-label={`Remove ${course.title}`}
                  >
                    <IconX size={14} />
                  </button>
                </div>
              ))}
              <CourseSearchSelect
                value={null}
                onChange={(course) => course && setCourses((cur) => (cur.some((c) => c.id === course.id) ? cur : [...cur, course]))}
                placeholder={courses.length ? "Add another course" : "Search course title"}
              />
            </div>
          )}
        </Step>

        <Step
          title="Roles"
          aside={
            picked.length > 0 && (
              <button type="button" onClick={() => setPicked([])} className="text-sm font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">
                Clear
              </button>
            )
          }
        >
          <div className="flex flex-wrap gap-1.5">
            {roleSets.map((set) => (
              <Chip key={set.label} active={set.roles.every((r) => picked.includes(r))} onClick={() => toggleSet(set.roles)} title={set.hint}>
                {set.label}
              </Chip>
            ))}
          </div>
          <div className="mt-4 space-y-5">
            {roleGroups.map((group) => (
              <fieldset key={group}>
                <legend className="mb-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400">{group}</legend>
                <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-ink-line dark:border-ink-line">
                  {roleOptions
                    .filter((r) => roleDetails[r].group === group)
                    .map((role) => {
                      const state = heldState(role);
                      const checked = state.complete || picked.includes(role);
                      const tone = state.complete
                        ? "cursor-default bg-slate-50 dark:bg-white/[0.03]"
                        : checked
                          ? "cursor-pointer bg-brand-600/5 dark:bg-brand-400/10"
                          : "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50";
                      return (
                        <label key={role} className={`flex items-start gap-3 px-3.5 py-3 transition-colors ${tone}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={state.complete}
                            onChange={() => toggle(role)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600 dark:accent-brand-400 dark:[color-scheme:dark]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 dark:text-white">{humanize(role)}</span>
                            <span className="block text-xs leading-5 text-slate-500 dark:text-slate-400">{roleDetails[role].description}</span>
                          </span>
                          {state.note && <span className="shrink-0 pt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">{state.note}</span>}
                        </label>
                      );
                    })}
                </div>
              </fieldset>
            ))}
          </div>
          {approvalNote && <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{approvalNote}</p>}
        </Step>

        <Step title="How long">
          <div className="flex flex-wrap gap-1.5">
            {expiryPresets.map((p) => (
              <Chip key={p.key} active={expiry === p.key} onClick={() => setExpiry(p.key)}>
                {p.label}
              </Chip>
            ))}
          </div>
          {expiry === "custom" && (
            <div className="mt-2.5">
              <DatePicker
                mode="datetime"
                title="Roles expire on"
                presets="future"
                min={formatValue(new Date(), "datetime")}
                value={customExpiry}
                onChange={setCustomExpiry}
                aria-label="Custom expiry date"
                placeholder="Choose an expiry date"
              />
            </div>
          )}
        </Step>

        <div>
          <label htmlFor="grant-reason" className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Note <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
          </label>
          <textarea
            id="grant-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="Why are these roles being assigned?"
            className="input mt-1.5 resize-none"
          />
        </div>
      </div>

      <div className="border-t border-slate-200 px-4 py-4 sm:px-6 dark:border-ink-line">
        <p className="mb-3 text-sm leading-6 text-slate-600 dark:text-slate-300" aria-live="polite">
          {missing ?? (
            <>
              <strong className="text-slate-900 dark:text-white">{user?.name}</strong> gets{" "}
              <strong className="text-slate-900 dark:text-white">{listNames(adding.map(humanize))}</strong>{" "}
              {scope === "platform" ? "on every course" : courses.length === 1 ? `on ${courses[0].title}` : `on ${courses.length} courses`}
              {expiry === "never" ? "." : expiry === "custom" ? " until the chosen date." : ` for ${expiryPresets.find((p) => p.key === expiry)?.label}.`}
            </>
          )}
        </p>
        <div className="flex items-center justify-end gap-2">
          <Dialog.Close className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            Cancel
          </Dialog.Close>
          <button
            type="submit"
            disabled={!!missing || loadingHeld || grant.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {grant.isPending && <IconSpinner />}
            {adding.length > 1 ? `Assign ${adding.length} roles` : "Assign role"}
          </button>
        </div>
      </div>
    </form>
  );
}

function Step({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Chip({ active, onClick, title, children }: { active: boolean; onClick: () => void; title?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
        active
          ? "border-brand-600 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-slate-900"
          : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}
