"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Boxes, CalendarDays, Check, ChevronDown, ClipboardCheck, Eye, FileText, Layers, Link2, PlayCircle, type LucideIcon } from "lucide-react";
import { Badge, Button, Callout, Checkbox, EmptyState, Skeleton, cn } from "@/components/ui/primitives";
import type { GovernanceRevision } from "@/lib/api/governance.types";
import { studioApi } from "@/lib/studio/api";
import { ASSESSMENT_TYPE_LABELS, CATEGORY_LABELS, ITEM_TYPE_LABELS, LEVEL_LABELS, formatDateTime, formatMinutes } from "@/lib/studio/labels";
import type { AssessmentType, CourseCategory, CourseLevel, ItemType } from "@/lib/studio/types";
import { LessonText, LessonViewer } from "./LessonViewer";

/* The preview endpoint mirrors what a learner gets, so every field is treated as optional. */
type PreviewQuestion = { id?: string; text?: string; options?: { id?: string; text?: string; is_correct?: boolean }[] };

export type PreviewAssessment = {
  assessment_type?: string;
  is_final_assessment?: boolean;
  quiz?: { pass_mark_percentage?: number; max_attempts?: number | null; questions?: PreviewQuestion[] } | null;
  essay?: { question?: string; description?: string; pass_mark_percentage?: number } | null;
  quiz_group?: {
    pass_mark_percentage?: number;
    time_limit_seconds?: number | null;
    sections?: { id?: string; title?: string; question_count?: number; questions_to_ask?: number | null; questions?: PreviewQuestion[] }[];
  } | null;
};

export type PreviewItem = {
  id: string;
  title?: string;
  item_type?: string;
  order_index?: number;
  is_preview?: boolean;
  estimated_minutes?: number | null;
  item_description?: string | null;
  video?: { duration_seconds?: number | null; status?: string; playback_url?: string | null } | null;
  document?: { file_name?: string; mime_type?: string | null; file_size_bytes?: number | null } | null;
  link?: { url?: string; label?: string | null; description?: string | null } | null;
  scorm?: { status?: string } | null;
  live_session?: { scheduled_start_at?: string; duration_minutes?: number; guest_name?: string | null; guest_title?: string | null } | null;
  assessment?: PreviewAssessment | null;
};

type PreviewSection = {
  id: string;
  title?: string;
  order_index?: number;
  items?: PreviewItem[];
  guest_instructors?: { name?: string }[];
};

const ITEM_ICONS: Record<ItemType, LucideIcon> = {
  VIDEO: PlayCircle,
  DOCUMENT: FileText,
  LINKS: Link2,
  LIVE_SESSION: CalendarDays,
  ASSESSMENT: ClipboardCheck,
  SCORM: Boxes,
};

const card = "rounded-2xl border border-slate-200 bg-white dark:border-ink-line dark:bg-ink-surface";

function asSections(data: unknown): PreviewSection[] {
  const list = Array.isArray(data) ? data : ((data as { sections?: unknown } | null)?.sections ?? []);
  return byOrder(list as PreviewSection[]);
}

function byOrder<T extends { order_index?: number }>(list?: T[]): T[] {
  return [...(list ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
}

function count(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function itemMinutes(item: PreviewItem): number {
  if (item.estimated_minutes) return item.estimated_minutes;
  if (item.video?.duration_seconds) return Math.round(item.video.duration_seconds / 60);
  return item.live_session?.duration_minutes ?? 0;
}

function sectionMinutes(section: PreviewSection): number {
  return (section.items ?? []).reduce((total, item) => total + itemMinutes(item), 0);
}

/** The revision as a learner will see it once it's published, with every lesson openable. */
export function RevisionPreview({ revision }: { revision: GovernanceRevision }) {
  const revisionId = revision.id;
  // A finished revision has no draft of its own; "auto" could show a newer one's details.
  const layer = ["PUBLISHED", "REJECTED", "WITHDRAWN"].includes(revision.status) ? "live" : "auto";
  const [showAnswers, setShowAnswers] = useState(false);
  const sections = useQuery({
    queryKey: ["revision-preview", revisionId],
    queryFn: async () => asSections(await studioApi.getPreview(revisionId)),
    staleTime: 30_000,
  });
  // Course details live outside the revision's lessons; without them the lessons still show.
  const course = useQuery({
    queryKey: ["revision-preview-course", revision.course_id, layer],
    queryFn: () => studioApi.getCourse(revision.course_id, layer),
    staleTime: 30_000,
    retry: false,
  });
  // Learners are never sent the answers, so reviewers get them from the editor's copy.
  const answers = useQuery({
    queryKey: ["revision-preview-answers", revisionId],
    queryFn: async () =>
      new Map(asSections(await studioApi.getTree(revisionId)).flatMap((s) => (s.items ?? []).map((item) => [item.id, item.assessment] as const))),
    enabled: showAnswers,
    staleTime: 30_000,
  });

  if (sections.isPending || course.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading preview">
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }
  if (sections.isError) {
    return (
      <Callout
        tone="danger"
        title="The preview didn't load"
        actions={
          <Button size="sm" variant="outline" onClick={() => sections.refetch()}>
            Try again
          </Button>
        }
      >
        {sections.error instanceof Error ? sections.error.message : "Try again in a moment."}
      </Callout>
    );
  }

  const modules = sections.data;
  const items = modules.flatMap((m) => m.items ?? []);
  const minutes = modules.reduce((total, m) => total + sectionMinutes(m), 0);
  const details = course.data;
  const facts = [
    details?.category ? (CATEGORY_LABELS[details.category as CourseCategory] ?? details.category) : null,
    details?.level ? (LEVEL_LABELS[details.level as CourseLevel] ?? details.level) : null,
    count(modules.length, "module"),
    count(items.length, "lesson"),
    minutes > 0 ? formatMinutes(minutes) : null,
    details?.certificate_enabled ? "Certificate" : null,
  ].filter(Boolean);
  const teachers = (details?.instructors ?? []).map((p) => p.name).filter(Boolean);
  const lists = [
    { title: "What you'll learn", entries: details?.what_you_will_learn ?? [] },
    { title: "Requirements", entries: [details?.prerequisite, ...(details?.requirements ?? [])].filter((r): r is string => !!r) },
    { title: "This course includes", entries: details?.material_includes ?? [] },
  ].filter((list) => list.entries.length > 0);
  const hasQuestions = items.some((i) => i.assessment?.quiz || i.assessment?.quiz_group);

  return (
    <div className="flex flex-col gap-5">
      <section className={cn(card, "overflow-hidden")}>
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-extrabold leading-tight text-slate-900 dark:text-white">{details?.title || revision.course_title || "Untitled course"}</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{facts.join(" · ")}</p>
            {details?.description && (
              <p className="mt-4 max-w-[68ch] whitespace-pre-line text-sm leading-6 text-slate-700 dark:text-slate-300">{details.description}</p>
            )}
            {teachers.length > 0 && <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">Taught by {teachers.join(", ")}</p>}
          </div>
          {details?.thumbnail_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={details.thumbnail_url} alt="" className="aspect-video w-full rounded-xl object-cover" />
          )}
        </div>
        {lists.length > 0 && (
          <div className="grid gap-6 border-t border-slate-100 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3 dark:border-ink-line">
            {lists.map((list) => (
              <div key={list.title}>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{list.title}</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700 marker:text-slate-400 dark:text-slate-300">
                  {list.entries.map((entry, i) => (
                    <li key={i}>{entry}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Course content</h3>
          {hasQuestions && <Checkbox checked={showAnswers} onChange={setShowAnswers} label="Show correct answers" />}
        </div>
        {showAnswers && answers.isError && (
          <Callout tone="danger" className="mb-3">
            The answers couldn&apos;t be loaded.
          </Callout>
        )}
        {modules.length === 0 ? (
          <EmptyState compact icon={Layers} title="No modules yet" description="Modules and lessons appear here once they're added." />
        ) : (
          <div className={cn(card, "divide-y divide-slate-200 overflow-hidden dark:divide-ink-line")}>
            {modules.map((module, index) => (
              <ModuleBlock key={module.id} module={module} number={index + 1} revisionId={revisionId} answers={showAnswers ? answers.data : undefined} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

type Answers = Map<string, PreviewAssessment | null | undefined>;

function ModuleBlock({ module, number, revisionId, answers }: { module: PreviewSection; number: number; revisionId: string; answers?: Answers }) {
  const [open, setOpen] = useState(true);
  const items = byOrder(module.items);
  const minutes = sectionMinutes(module);
  const guests = (module.guest_instructors ?? []).map((g) => g.name).filter(Boolean);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 bg-slate-50 px-4 py-3.5 text-left hover:bg-slate-100 sm:px-5 dark:bg-white/[0.02] dark:hover:bg-white/[0.04]"
      >
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition-transform", !open && "-rotate-90")} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900 dark:text-white">
            {number}. {module.title || "Untitled module"}
          </span>
          {guests.length > 0 && <span className="block text-xs text-slate-500 dark:text-slate-400">With {guests.join(", ")}</span>}
        </span>
        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
          {count(items.length, "lesson")}
          {minutes > 0 && ` · ${formatMinutes(minutes)}`}
        </span>
      </button>
      {open && (
        <ul className="divide-y divide-slate-100 border-t border-slate-200 dark:divide-ink-line dark:border-ink-line">
          {items.length === 0 && <li className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400">This module is empty.</li>}
          {items.map((item) => (
            <LessonRow key={item.id} item={item} revisionId={revisionId} assessment={answers?.get(item.id) ?? item.assessment} />
          ))}
        </ul>
      )}
    </div>
  );
}

function LessonRow({ item, revisionId, assessment }: { item: PreviewItem; revisionId: string; assessment?: PreviewAssessment | null }) {
  const [viewing, setViewing] = useState(false);
  const type = (item.item_type ?? "DOCUMENT") as ItemType;
  const Icon = ITEM_ICONS[type] ?? FileText;
  const minutes = itemMinutes(item);
  const title = item.link?.label || item.title || "Untitled lesson";
  const kind =
    type === "ASSESSMENT"
      ? (ASSESSMENT_TYPE_LABELS[item.assessment?.assessment_type as AssessmentType] ?? "Assessment")
      : (ITEM_TYPE_LABELS[type] ?? "Lesson");
  const facts = [
    kind,
    type === "LIVE_SESSION" ? formatDateTime(item.live_session?.scheduled_start_at) : null,
    minutes > 0 ? formatMinutes(minutes) : null,
  ].filter(Boolean);

  return (
    <li className="px-4 py-3.5 sm:px-5">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" strokeWidth={1.8} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-900 dark:text-white">{title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {facts.join(" · ")}
            {item.assessment?.is_final_assessment && (
              <Badge size="xs" tone="violet">
                Final assessment
              </Badge>
            )}
            {item.is_preview && (
              <Badge size="xs" tone="warning">
                Free preview
              </Badge>
            )}
          </p>
        </div>
        {type !== "ASSESSMENT" && (
          <Button size="sm" variant="outline" icon={Eye} onClick={() => setViewing(true)} aria-label={`Open ${title}`}>
            Open
          </Button>
        )}
      </div>
      {(item.item_description?.trim() || assessment) && (
        <div className="mt-3 space-y-4 sm:pl-8">
          <LessonText text={item.item_description} />
          {assessment && <AssessmentView assessment={assessment} />}
        </div>
      )}
      {viewing && <LessonViewer revisionId={revisionId} item={item} title={title} kind={kind} onClose={() => setViewing(false)} />}
    </li>
  );
}

function AssessmentView({ assessment }: { assessment: PreviewAssessment }) {
  const { essay, quiz, quiz_group: group } = assessment;
  if (essay) {
    return (
      <div className="max-w-[68ch] text-sm leading-6">
        <p className="whitespace-pre-wrap font-medium text-slate-900 dark:text-white">{essay.question || "No question yet."}</p>
        {essay.description && <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{essay.description}</p>}
        {essay.pass_mark_percentage != null && <Rules parts={[`Pass mark ${essay.pass_mark_percentage}%`]} />}
      </div>
    );
  }
  if (quiz) {
    return (
      <div>
        <Rules
          parts={[
            count(quiz.questions?.length ?? 0, "question"),
            quiz.pass_mark_percentage != null ? `Pass mark ${quiz.pass_mark_percentage}%` : null,
            quiz.max_attempts ? count(quiz.max_attempts, "attempt") : "Unlimited attempts",
          ]}
        />
        <Questions questions={quiz.questions} />
      </div>
    );
  }
  if (group) {
    return (
      <div>
        <Rules
          parts={[
            "Questions are picked at random for each attempt",
            group.pass_mark_percentage != null ? `Pass mark ${group.pass_mark_percentage}%` : null,
            group.time_limit_seconds ? `${Math.round(group.time_limit_seconds / 60)} minute limit` : null,
          ]}
        />
        {(group.sections ?? []).map((section, i) => (
          <div key={section.id ?? i} className="mt-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {section.title}{" "}
              <span className="font-normal text-slate-500 dark:text-slate-400">
                {count(section.questions_to_ask ?? section.question_count ?? section.questions?.length ?? 0, "question")}
              </span>
            </p>
            <Questions questions={section.questions} />
          </div>
        ))}
      </div>
    );
  }
  return null;
}

function Rules({ parts }: { parts: (string | null)[] }) {
  return <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{parts.filter(Boolean).join(" · ")}</p>;
}

function Questions({ questions }: { questions?: PreviewQuestion[] }) {
  if (!questions?.length) return null;
  return (
    <ol className="mt-3 space-y-4">
      {questions.map((question, i) => (
        <li key={question.id ?? i} className="text-sm">
          <p className="font-medium leading-6 text-slate-900 dark:text-white">
            {i + 1}. {question.text}
          </p>
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {(question.options ?? []).map((option, oi) => (
              <li
                key={option.id ?? oi}
                className={cn(
                  "flex items-start justify-between gap-2 rounded-lg border px-3 py-2 leading-5",
                  option.is_correct
                    ? "border-brand-600 bg-brand-600/5 text-slate-900 dark:border-brand-400 dark:bg-brand-400/10 dark:text-white"
                    : "border-slate-200 text-slate-700 dark:border-ink-line dark:text-slate-300",
                )}
              >
                {option.text}
                {option.is_correct && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300">
                    <Check className="h-3.5 w-3.5" /> Correct
                  </span>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
