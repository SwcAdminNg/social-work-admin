"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CornerUpLeft, MessageSquareWarning, PencilLine, Rocket, Send, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/client";
import {
  approveEssayMark,
  disputeEssayMark,
  getEssayMark,
  moderateEssayMark,
  publishEssayMarks,
  submitEssayMark,
} from "@/lib/api/governance-client";
import type { EssayMark, MarkAction } from "@/lib/api/governance.types";
import { Dialog } from "@/components/ui/overlays";
import { Button, Callout, Checkbox, Field, Input, Textarea } from "@/components/ui/primitives";
import { Badge, DashboardCard, formatDate, humanize } from "./GovernanceUtils";

type MarkDialogAction = "MODERATE_APPROVE" | "MODERATE_AMEND" | "MODERATE_RETURN" | "DISPUTE" | "APPROVE";

export function EssayMarkReview({ markId }: { markId: string }) {
  const [mark, setMark] = useState<EssayMark | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);
  const [dialog, setDialog] = useState<MarkDialogAction | null>(null);

  async function load() {
    setLoading(true);
    try {
      setMark(await getEssayMark(markId));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Failed to load essay mark.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mark detail initial load
  }, [markId]);

  async function run(action: string, fn: () => Promise<unknown>, success: string) {
    setActing(action);
    try {
      await fn();
      await load();
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Action failed.");
    } finally {
      setActing(null);
    }
  }

  const actions = useMemo(() => new Set<MarkAction>(mark?.available_actions ?? []), [mark]);

  if (loading && !mark) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading essay mark...</p>;
  if (!mark) return <p className="text-sm text-slate-500 dark:text-slate-400">Essay mark unavailable.</p>;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/dashboard/approval-centre" className="text-sm font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 no-underline">
          ← Back to Approval Centre
        </Link>
      </div>

      <DashboardCard className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={mark.status === "PUBLISHED" || mark.status === "APPROVED" ? "green" : "amber"}>{humanize(mark.status)}</Badge>
              {mark.disputed && <Badge tone="red">Disputed</Badge>}
              {mark.recommendation && <Badge tone={mark.recommendation === "PASS" ? "green" : "red"}>{humanize(mark.recommendation)}</Badge>}
            </div>
            <h1 className="font-display mt-3 text-xl font-extrabold text-slate-900 dark:text-white">{mark.learner?.name ?? "Essay mark"}</h1>
            {mark.course_title && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{mark.course_title}</p>}
          </div>
          <div className="flex flex-wrap gap-2 lg:justify-end">
            {actions.has("DISPUTE") && (
              <Button variant="outline" icon={MessageSquareWarning} onClick={() => setDialog("DISPUTE")}>
                Dispute
              </Button>
            )}
            {actions.has("MODERATE") && (
              <>
                <Button variant="outline" icon={CornerUpLeft} onClick={() => setDialog("MODERATE_RETURN")}>
                  Return to marker
                </Button>
                <Button variant="outline" icon={PencilLine} onClick={() => setDialog("MODERATE_AMEND")}>
                  Change the mark
                </Button>
                <Button icon={CheckCircle2} onClick={() => setDialog("MODERATE_APPROVE")}>
                  Agree with the mark
                </Button>
              </>
            )}
            {actions.has("SUBMIT_FOR_MODERATION") && (
              <Button icon={Send} loading={acting === "SUBMIT"} onClick={() => run("SUBMIT", () => submitEssayMark(markId), "Sent for moderation.")}>
                Send for moderation
              </Button>
            )}
            {actions.has("APPROVE") && (
              <Button icon={CheckCircle2} onClick={() => setDialog("APPROVE")}>
                Approve result
              </Button>
            )}
            {actions.has("PUBLISH") && mark.item_id && (
              <Button
                icon={Rocket}
                loading={acting === "PUBLISH"}
                onClick={() =>
                  run("PUBLISH", () => publishEssayMarks(mark.item_id as string, { mark_ids: [markId] }), "Result published. The learner can see it now.")
                }
              >
                Publish result
              </Button>
            )}
          </div>
        </div>
      </DashboardCard>

      <div className="grid gap-4 lg:grid-cols-3">
        <InfoCard title="Marker" person={mark.marker?.name} score={mark.score} feedback={mark.feedback} date={mark.submitted_for_moderation_at} dateLabel="Sent for moderation" />
        <InfoCard
          title="Moderator"
          person={mark.moderator?.name}
          score={mark.moderated_score}
          feedback={mark.moderated_feedback}
          note={mark.moderation_note}
          date={mark.moderated_at}
          dateLabel="Moderated"
        />
        <InfoCard
          title="Approver"
          person={mark.approved_by?.name}
          score={mark.final_score}
          feedback={mark.final_feedback}
          note={mark.approval_note}
          date={mark.approved_at}
          dateLabel="Approved"
        />
      </div>

      {mark.disputed && mark.dispute_note && (
        <Callout tone="warning" icon={MessageSquareWarning} title="The marker disputed the moderated mark">
          {mark.dispute_note}
        </Callout>
      )}
      {mark.published_at && <p className="text-sm text-slate-500 dark:text-slate-400">Published {formatDate(mark.published_at)}</p>}

      {dialog && (
        <MarkActionDialog
          key={dialog}
          action={dialog}
          mark={mark}
          onClose={() => setDialog(null)}
          onDone={async (message) => {
            toast.success(message);
            await load();
          }}
        />
      )}
    </div>
  );
}

const META: Record<MarkDialogAction, { title: string; description: string; icon: LucideIcon; tone: "brand" | "warning"; cta: string; done: string }> = {
  MODERATE_APPROVE: { title: "Agree with the mark", description: "The marker's score goes forward for final approval.", icon: CheckCircle2, tone: "brand", cta: "Agree", done: "Mark moderated." },
  MODERATE_AMEND: { title: "Change the mark", description: "Your score goes forward for final approval. The marker is told why.", icon: PencilLine, tone: "brand", cta: "Save new mark", done: "Mark changed." },
  MODERATE_RETURN: { title: "Return to the marker", description: "The marker changes the mark and sends it back.", icon: CornerUpLeft, tone: "warning", cta: "Return", done: "Returned to the marker." },
  DISPUTE: { title: "Dispute the moderated mark", description: "The approver sees your reason and sets the final score.", icon: MessageSquareWarning, tone: "warning", cta: "Dispute", done: "Dispute sent." },
  APPROVE: { title: "Approve this result", description: "This is the final score the learner gets.", icon: CheckCircle2, tone: "brand", cta: "Approve", done: "Result approved." },
};

function MarkActionDialog({
  action,
  mark,
  onClose,
  onDone,
}: {
  action: MarkDialogAction;
  mark: EssayMark;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}) {
  const meta = META[action];
  const current = mark.moderated_score ?? mark.score;
  const asksScore = action === "MODERATE_AMEND" || action === "APPROVE";
  const mustSetScore = action === "MODERATE_AMEND" || !!mark.disputed;
  // The API wants a few words, not just a character, for a dispute.
  const noteMin = action === "DISPUTE" ? 5 : action === "MODERATE_AMEND" || action === "MODERATE_RETURN" ? 1 : 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState(mustSetScore || current == null ? "" : String(current));
  const [feedback, setFeedback] = useState(mark.moderated_feedback ?? mark.feedback ?? "");
  const [note, setNote] = useState("");
  const [publish, setPublish] = useState(true);

  const value = score.trim() === "" ? undefined : Number(score);
  const outOfRange = value !== undefined && !(value >= 0 && value <= 100);
  const valid = (!asksScore || (value !== undefined && !outOfRange)) && note.trim().length >= noteMin;

  async function confirm() {
    setBusy(true);
    setError(null);
    const reason = note.trim() || undefined;
    const learnerFeedback = feedback.trim() || undefined;
    try {
      if (action === "DISPUTE") await disputeEssayMark(mark.id, note.trim());
      else if (action === "APPROVE") await approveEssayMark(mark.id, { final_score: value, final_feedback: learnerFeedback, note: reason, publish });
      else if (action === "MODERATE_AMEND") await moderateEssayMark(mark.id, { action: "AMEND", score: value, feedback: learnerFeedback, note: reason });
      else await moderateEssayMark(mark.id, { action: action === "MODERATE_RETURN" ? "RETURN" : "APPROVE", note: reason });
      onClose();
      await onDone(action === "APPROVE" && publish ? "Result approved and published." : meta.done);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      dismissible={!busy}
      icon={meta.icon}
      iconTone={meta.tone}
      title={meta.title}
      description={meta.description}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!valid} onClick={confirm}>
            {action === "APPROVE" && publish ? "Approve and publish" : meta.cta}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && (
          <Callout tone="danger" title="That didn't go through">
            {error}
          </Callout>
        )}
        {asksScore && (
          <>
            <Field
              label={action === "APPROVE" ? "Final score" : "New score"}
              required
              htmlFor="mark-score"
              hint={
                action === "APPROVE" && mark.disputed
                  ? "This mark is disputed, so you need to set the final score."
                  : current != null
                    ? `Currently ${current}.`
                    : undefined
              }
              error={outOfRange ? "Enter a number from 0 to 100." : null}
            >
              <Input id="mark-score" autoFocus type="number" inputMode="decimal" min={0} max={100} step="any" value={score} onChange={(e) => setScore(e.target.value)} invalid={outOfRange} />
            </Field>
            <Field label="Feedback for the learner" optional htmlFor="mark-feedback">
              <Textarea id="mark-feedback" rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
            </Field>
          </>
        )}
        <Field
          label={action === "MODERATE_RETURN" ? "What should the marker change?" : noteMin ? "Why?" : "Note for staff"}
          required={noteMin > 0}
          optional={noteMin === 0}
          htmlFor="mark-note"
        >
          <Textarea id="mark-note" autoFocus={!asksScore} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {action === "APPROVE" && (
          <Checkbox checked={publish} onChange={setPublish} label="Publish it now" description="The learner sees the score and feedback straight away. Untick to publish later." />
        )}
      </div>
    </Dialog>
  );
}

function InfoCard({
  title,
  person,
  score,
  feedback,
  note,
  date,
  dateLabel,
}: {
  title: string;
  person?: string | null;
  score?: number | null;
  feedback?: string | null;
  note?: string | null;
  date?: string | null;
  dateLabel: string;
}) {
  return (
    <DashboardCard className="p-5">
      <div className="text-sm font-semibold text-slate-500 dark:text-slate-400">{title}</div>
      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{person ?? "Not yet"}</div>
      <div className="mt-3 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{score ?? "-"}</div>
      {feedback && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{feedback}</p>}
      {note && (
        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
          <span className="font-semibold">Staff note:</span> {note}
        </p>
      )}
      {date && (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          {dateLabel} {formatDate(date)}
        </p>
      )}
    </DashboardCard>
  );
}
