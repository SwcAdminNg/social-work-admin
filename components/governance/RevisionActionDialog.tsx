"use client";

import { useState } from "react";
import {
  ArrowUpCircle,
  CheckCircle2,
  CornerUpLeft,
  ListChecks,
  Plus,
  Rocket,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Undo2,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { ApiError } from "@/lib/api/client";
import {
  decideRevision,
  discardRevision,
  forceApproveRevision,
  overrideRevisionRisk,
  publishRevision,
  submitRevision,
  withdrawRevision,
} from "@/lib/api/governance-client";
import type { GovernanceRevision, RevisionAction, RiskLevel } from "@/lib/api/governance.types";
import { Dialog } from "@/components/ui/overlays";
import { Button, Callout, Checkbox, Field, Input, Segmented, Textarea } from "@/components/ui/primitives";
import { STAGE } from "@/lib/studio/labels";
import type { Stage } from "@/lib/studio/types";
import { humanize } from "./GovernanceUtils";

export type RevisionDialogAction = Exclude<RevisionAction, "EDIT" | "CLAIM" | "ASSIGN_REVIEWER" | "COMMENT" | "ATTACH_EVIDENCE">;

const RISKS: RiskLevel[] = ["LOW", "MEDIUM", "HIGH"];

const META: Record<
  RevisionDialogAction,
  { title: string; description: string; icon: LucideIcon; tone: "brand" | "danger" | "warning" | "violet"; cta: string }
> = {
  SUBMIT: { title: "Submit for review", description: "Reviewers are told, and the content is locked until they decide.", icon: Send, tone: "brand", cta: "Submit" },
  WITHDRAW: { title: "Withdraw from review?", description: "It goes back to draft. Review starts again when it's resubmitted.", icon: Undo2, tone: "warning", cta: "Withdraw" },
  DISCARD: { title: "Discard this revision?", description: "The draft changes are thrown away. This can't be undone.", icon: Trash2, tone: "danger", cta: "Discard" },
  APPROVE: { title: "Approve this stage", description: "It moves to the next stage, or is ready to publish if this is the last one.", icon: CheckCircle2, tone: "brand", cta: "Approve" },
  APPROVE_WITH_MINOR_CHANGES: { title: "Approve with minor changes", description: "It moves on, and the next stage confirms your changes were made.", icon: ListChecks, tone: "brand", cta: "Approve with changes" },
  RETURN_FOR_REVISION: { title: "Return for changes", description: "Whoever you send it to sees your comment first.", icon: CornerUpLeft, tone: "warning", cta: "Return" },
  REJECT: { title: "Reject this revision?", description: "This closes the revision for good. A live course keeps its live version.", icon: XCircle, tone: "danger", cta: "Reject" },
  ESCALATE: { title: "Escalate for a fuller review", description: "Raises the risk level, which adds the extra review stages.", icon: ArrowUpCircle, tone: "violet", cta: "Escalate" },
  FORCE_APPROVE: { title: "Force approve?", description: "Skips every remaining stage. Authors are notified and it's recorded in the audit trail.", icon: ShieldAlert, tone: "danger", cta: "Force approve" },
  OVERRIDE_RISK: { title: "Change the risk level", description: "Stages that are no longer needed are skipped, and new ones are added.", icon: ShieldCheck, tone: "violet", cta: "Change risk" },
  PUBLISH: { title: "Publish this version?", description: "Learners see it immediately. Their progress is kept.", icon: Rocket, tone: "brand", cta: "Publish now" },
};

export function stageName(stage?: string | null): string {
  return stage ? (STAGE[stage as Stage]?.label ?? humanize(stage)) : "";
}

function conditionText(condition: unknown): string {
  if (typeof condition === "string") return condition;
  return condition && typeof condition === "object" && "text" in condition ? String((condition as { text?: unknown }).text ?? "") : "";
}

/**
 * One dialog per decision on a revision. Mount it with a `key` of the action so each opens clean.
 * An API refusal is shown inside the dialog, so nothing typed is lost.
 */
export function RevisionActionDialog({
  action,
  revision,
  onClose,
  onDone,
}: {
  action: RevisionDialogAction;
  /** The course page only has the summary of its open revision, so most fields are optional. */
  revision: Pick<GovernanceRevision, "id"> & Partial<GovernanceRevision>;
  onClose: () => void;
  onDone: (updated: GovernanceRevision, message: string) => void;
}) {
  const meta = META[action];
  const risk = revision.effective_risk ?? revision.risk ?? revision.risk_level ?? null;
  const higher = RISKS.filter((r) => !risk || RISKS.indexOf(r) > RISKS.indexOf(risk));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [summary, setSummary] = useState(revision.change_summary ?? "");
  const [declared, setDeclared] = useState<RiskLevel>("LOW");
  const [conditions, setConditions] = useState<string[]>([""]);
  const [confirmed, setConfirmed] = useState(false);
  const [level, setLevel] = useState<RiskLevel | "">(action === "ESCALATE" ? (higher[0] ?? "") : "");
  const [returnTo, setReturnTo] = useState<"PREVIOUS_REVIEWER" | "AUTHOR">(revision.previous_stage ? "PREVIOUS_REVIEWER" : "AUTHOR");

  const text = comment.trim();
  const listed = conditions.map((c) => c.trim()).filter(Boolean);
  const openConditions = (revision.open_conditions ?? []).map(conditionText).filter(Boolean);
  const approving = action === "APPROVE" || action === "APPROVE_WITH_MINOR_CHANGES";
  const flagged = (revision.risk_flags ?? []).length > 0;

  const valid =
    (!approving || !openConditions.length || confirmed) &&
    (action !== "APPROVE_WITH_MINOR_CHANGES" || listed.length > 0) &&
    (!["RETURN_FOR_REVISION", "REJECT", "ESCALATE"].includes(action) || !!text) &&
    (action !== "ESCALATE" || !!level) &&
    (action !== "SUBMIT" || !!summary.trim()) &&
    (action !== "FORCE_APPROVE" || text.length >= 20) &&
    (action !== "OVERRIDE_RISK" || (!!level && text.length >= 10));

  function run(): Promise<GovernanceRevision> {
    const id = revision.id;
    const note = text || undefined;
    switch (action) {
      case "SUBMIT":
        return submitRevision(id, { change_summary: summary.trim(), reason: note, declared_risk: declared });
      case "WITHDRAW":
        return withdrawRevision(id);
      case "DISCARD":
        return discardRevision(id);
      case "APPROVE":
        return decideRevision(id, { decision: "APPROVED", comment: note });
      case "APPROVE_WITH_MINOR_CHANGES":
        return decideRevision(id, { decision: "APPROVED_WITH_MINOR_CHANGES", comment: note, conditions: listed });
      case "RETURN_FOR_REVISION":
        return decideRevision(id, { decision: "RETURNED_FOR_REVISION", comment: note, return_to: returnTo });
      case "REJECT":
        return decideRevision(id, { decision: "REJECTED", comment: note });
      case "ESCALATE":
        return decideRevision(id, { decision: "ESCALATED", comment: note, escalate_to: level || undefined });
      case "FORCE_APPROVE":
        return forceApproveRevision(id, text);
      case "OVERRIDE_RISK":
        return overrideRevisionRisk(id, level as RiskLevel, text);
      case "PUBLISH":
        return publishRevision(id);
    }
  }

  function message(updated: GovernanceRevision): string {
    switch (action) {
      case "SUBMIT":
        return "Submitted for review.";
      case "WITHDRAW":
        return "Withdrawn. It's back in draft.";
      case "DISCARD":
        return "Revision discarded.";
      case "APPROVE":
      case "APPROVE_WITH_MINOR_CHANGES":
        return updated?.current_stage ? `Approved. Next: ${stageName(updated.current_stage)}.` : "Approved. It's ready to publish.";
      case "RETURN_FOR_REVISION":
        return returnTo === "AUTHOR" ? "Returned to the author." : "Sent back to the previous stage.";
      case "REJECT":
        return "Revision rejected.";
      case "ESCALATE":
        return "Escalated. Extra review stages were added.";
      case "FORCE_APPROVE":
        return "Force approved. It's ready to publish.";
      case "OVERRIDE_RISK":
        return "Risk level changed.";
      case "PUBLISH":
        return "Published. Learners can see it now.";
    }
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const updated = await run();
      onDone(updated, message(updated));
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const commentField = (label: string, placeholder: string, options: { required?: boolean; min?: number } = {}) => (
    <Field
      label={label}
      required={options.required}
      optional={!options.required}
      htmlFor="revision-comment"
      hint={options.min && text.length < options.min ? `At least ${options.min} characters (${text.length} so far).` : undefined}
    >
      <Textarea id="revision-comment" autoFocus={action !== "SUBMIT" && action !== "APPROVE_WITH_MINOR_CHANGES"} rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={placeholder} />
    </Field>
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      dismissible={!busy}
      icon={meta.icon}
      iconTone={meta.tone}
      title={action === "APPROVE" && revision.current_stage ? `Approve ${stageName(revision.current_stage).toLowerCase()}` : meta.title}
      description={meta.description}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={meta.tone === "danger" ? "danger" : "primary"} loading={busy} disabled={!valid} onClick={confirm}>
            {meta.cta}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 empty:hidden">
        {error && (
          <Callout tone="danger" title="That didn't go through">
            {error}
          </Callout>
        )}

        {approving && openConditions.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-500/25 dark:bg-amber-500/[0.06]">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Changes asked for at an earlier stage</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
              {openConditions.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
            <Checkbox className="mt-3" checked={confirmed} onChange={setConfirmed} label="I've checked these were made" />
          </div>
        )}

        {action === "SUBMIT" && (
          <>
            <Field label="What changed?" required htmlFor="revision-summary">
              <Textarea id="revision-summary" autoFocus rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="e.g. Updated Module 2 and added a quiz" />
            </Field>
            {commentField("Why?", "Anything reviewers should know")}
            <Field label="How risky is this change?" hint="The system works this out too, and the higher of the two is used.">
              <Segmented value={declared} onChange={setDeclared} options={RISKS.map((r) => ({ key: r, label: humanize(r) }))} />
            </Field>
          </>
        )}

        {action === "APPROVE" && commentField("Comment", "Anything the author or next stage should know?")}

        {action === "APPROVE_WITH_MINOR_CHANGES" && (
          <>
            <Field label="Changes the next stage must confirm" required>
              <div className="flex flex-col gap-2">
                {conditions.map((value, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      aria-label={`Change ${i + 1}`}
                      value={value}
                      onChange={(e) => setConditions((cur) => cur.map((c, ci) => (ci === i ? e.target.value : c)))}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        setConditions((cur) => [...cur, ""]);
                      }}
                      placeholder={i === 0 ? "e.g. Add feedback to question 3" : "Another change"}
                      autoFocus={i === conditions.length - 1}
                    />
                    {conditions.length > 1 && (
                      <Button variant="ghost" iconOnly icon={Trash2} aria-label={`Remove change ${i + 1}`} onClick={() => setConditions((cur) => cur.filter((_, ci) => ci !== i))} />
                    )}
                  </div>
                ))}
                <Button size="sm" variant="ghost" icon={Plus} className="self-start" onClick={() => setConditions((cur) => [...cur, ""])}>
                  Add another
                </Button>
              </div>
            </Field>
            {commentField("Comment", "Overall feedback")}
          </>
        )}

        {action === "RETURN_FOR_REVISION" && (
          <>
            {revision.previous_stage && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-[13px] font-semibold text-slate-700 dark:text-slate-200">Send it back to</legend>
                {(
                  [
                    [
                      "PREVIOUS_REVIEWER",
                      `${stageName(revision.previous_stage)}${revision.previous_reviewer?.name ? ` (${revision.previous_reviewer.name})` : ""}`,
                      "They can approve it again or return it to the author.",
                    ],
                    ["AUTHOR", "The author", "Ends this round. The author edits and submits again."],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label key={value} className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-sm dark:border-ink-line">
                    <input type="radio" name="return-to" checked={returnTo === value} onChange={() => setReturnTo(value)} className="mt-1 accent-brand-600 dark:accent-brand-400" />
                    <span>
                      <span className="block font-semibold text-slate-800 dark:text-slate-100">{label}</span>
                      <span className="block text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {commentField("What needs to change?", "Be specific, so it only has to come back once", { required: true })}
          </>
        )}

        {action === "REJECT" && commentField("Why is it being rejected?", "The author sees this", { required: true })}

        {action === "ESCALATE" &&
          (higher.length > 0 ? (
            <>
              <Field label="Raise the risk to">
                <Segmented value={level} onChange={setLevel} options={higher.map((r) => ({ key: r as RiskLevel | "", label: humanize(r) }))} />
              </Field>
              {commentField("Why?", "e.g. Module 3 now covers safeguarding thresholds", { required: true })}
            </>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">This is already at the highest risk level, so every stage already applies.</p>
          ))}

        {action === "FORCE_APPROVE" && commentField("Why can't this wait for the normal review?", "This is kept in the audit trail", { required: true, min: 20 })}

        {action === "OVERRIDE_RISK" && (
          <>
            <Field label="New level" required hint={flagged ? "This revision is flagged, so it must stay high risk." : risk ? `Currently ${risk.toLowerCase()}.` : undefined}>
              <Segmented
                value={level}
                onChange={setLevel}
                options={RISKS.filter((r) => (flagged ? r === "HIGH" : r !== risk)).map((r) => ({ key: r as RiskLevel | "", label: humanize(r) }))}
              />
            </Field>
            {commentField("Reason", "Why is the current level wrong?", { required: true, min: 10 })}
          </>
        )}
      </div>
    </Dialog>
  );
}
