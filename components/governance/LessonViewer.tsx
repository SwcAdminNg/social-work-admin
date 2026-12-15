"use client";

// One lesson opened from the review preview: the file, video, package, link or live session.
// Files and packages come from revision-scoped endpoints, so a reviewer doesn't need to be
// enrolled or to own the course.

import { Fragment, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink } from "lucide-react";
import { HlsVideoPlayer } from "@/components/learning/HlsVideoPlayer";
import { Sheet } from "@/components/ui/overlays";
import { Button, Callout, Skeleton } from "@/components/ui/primitives";
import { studioApi } from "@/lib/studio/api";
import { formatBytes, formatDateTime, formatMinutes } from "@/lib/studio/labels";
import type { PreviewItem } from "./RevisionPreview";

const frame = "h-[75vh] w-full rounded-xl border border-slate-200 bg-white dark:border-ink-line";
const linkButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 no-underline hover:bg-slate-50 dark:border-ink-line dark:bg-ink-surface dark:text-slate-200 dark:hover:bg-white/5";

export function LessonViewer({
  revisionId,
  item,
  title,
  kind,
  onClose,
}: {
  revisionId: string;
  item: PreviewItem;
  title: string;
  kind: string;
  onClose: () => void;
}) {
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()} width="max-w-4xl" title={title} description={kind}>
      <Body revisionId={revisionId} item={item} title={title} />
    </Sheet>
  );
}

function Body({ revisionId, item, title }: { revisionId: string; item: PreviewItem; title: string }) {
  switch (item.item_type) {
    case "DOCUMENT":
      return <DocumentBody revisionId={revisionId} item={item} />;
    case "SCORM":
      return <PackageBody revisionId={revisionId} item={item} title={title} />;
    case "VIDEO":
      return item.video?.playback_url ? (
        <div className="overflow-hidden rounded-xl bg-black">
          <HlsVideoPlayer url={item.video.playback_url} className="aspect-video w-full" />
        </div>
      ) : (
        <Callout tone="warning" title="Video not available">
          {item.video?.status && item.video.status !== "READY"
            ? `This video is still ${item.video.status.toLowerCase().replace(/_/g, " ")}.`
            : "No video has been uploaded for this lesson."}
        </Callout>
      );
    case "LINKS":
      return item.link?.url ? (
        <div className="flex flex-col gap-3 text-sm">
          {item.link.description && <p className="whitespace-pre-wrap leading-6 text-slate-700 dark:text-slate-300">{item.link.description}</p>}
          <a href={item.link.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 break-all font-medium text-brand-700 hover:underline dark:text-brand-300">
            <ExternalLink className="h-4 w-4 shrink-0" />
            {item.link.url}
          </a>
        </div>
      ) : (
        <Callout tone="warning">No link has been added for this lesson.</Callout>
      );
    case "LIVE_SESSION": {
      const session = item.live_session;
      const rows = [
        ["Starts", formatDateTime(session?.scheduled_start_at)],
        ["Length", session?.duration_minutes ? formatMinutes(session.duration_minutes) : null],
        ["Guest", [session?.guest_name, session?.guest_title].filter(Boolean).join(", ")],
      ].filter(([, value]) => value);
      return (
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="font-medium text-slate-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      );
    }
    default:
      return <Callout tone="info">This lesson can&apos;t be shown here.</Callout>;
  }
}

function DocumentBody({ revisionId, item }: { revisionId: string; item: PreviewItem }) {
  // The links expire quickly, so always fetch a new one.
  const doc = useQuery({
    queryKey: ["revision-document", revisionId, item.id],
    queryFn: () => studioApi.getRevisionDocument(revisionId, item.id),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (doc.isPending) return <Skeleton className="h-[70vh] w-full rounded-xl" />;
  if (doc.isError) return <OpenFailed error={doc.error} what="document" onRetry={() => doc.refetch()} />;

  const { view_url, download_url, file_size_bytes } = doc.data;
  const src = view_url || download_url;
  const name = doc.data.file_name || item.document?.file_name || "Document";
  const mime = (doc.data.mime_type || item.document?.mime_type || "").toLowerCase();

  let body: ReactNode;
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/i.test(name)) {
    // eslint-disable-next-line @next/next/no-img-element
    body = <img src={src} alt={name} className="max-h-[75vh] w-full rounded-xl object-contain" />;
  } else if (mime === "application/pdf" || /\.pdf$/i.test(name)) {
    body = <iframe title={name} src={src} className={frame} />;
  } else if (/\.(docx?|pptx?|xlsx?)$/i.test(name)) {
    // Same Office viewer the instructor site uses.
    body = <iframe title={name} src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(download_url)}`} className={frame} />;
  } else {
    body = <Callout tone="info">This type of file can&apos;t be shown here. Open it in a new tab or download it.</Callout>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm text-slate-600 dark:text-slate-300">
          {name}
          {file_size_bytes ? ` · ${formatBytes(file_size_bytes)}` : ""}
        </p>
        <div className="flex gap-2">
          <a href={src} target="_blank" rel="noopener noreferrer" className={linkButton}>
            <ExternalLink className="h-4 w-4" /> New tab
          </a>
          <a href={download_url} target="_blank" rel="noopener noreferrer" className={linkButton}>
            <Download className="h-4 w-4" /> Download
          </a>
        </div>
      </div>
      {body}
    </div>
  );
}

function PackageBody({ revisionId, item, title }: { revisionId: string; item: PreviewItem; title: string }) {
  const ready = item.scorm?.status === "READY";
  const launch = useQuery({
    queryKey: ["revision-scorm", revisionId, item.id],
    queryFn: () => studioApi.getRevisionScorm(revisionId, item.id),
    enabled: ready,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    // A new link would restart the package while it's being looked at.
    refetchOnWindowFocus: false,
  });

  if (!ready) {
    return (
      <Callout tone="warning" title="Package not available">
        {item.scorm?.status === "FAILED" ? "The uploaded package couldn't be unpacked." : "No package is ready for this lesson yet."}
      </Callout>
    );
  }
  if (launch.isPending) return <Skeleton className="aspect-[16/10] w-full rounded-xl" />;
  if (launch.isError) return <OpenFailed error={launch.error} what="package" onRetry={() => launch.refetch()} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-500 dark:text-slate-400">You can click through it. Nothing is saved.</p>
      <iframe src={launch.data.launch_url} title={title} className="aspect-[16/10] w-full rounded-xl border border-slate-200 bg-white dark:border-ink-line" allow="autoplay; fullscreen" allowFullScreen />
    </div>
  );
}

function OpenFailed({ error, what, onRetry }: { error: unknown; what: string; onRetry: () => void }) {
  return (
    <Callout
      tone="danger"
      title={`This ${what} couldn't be opened`}
      actions={
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      }
    >
      {error instanceof Error ? error.message : "Try again in a moment."}
    </Callout>
  );
}

/**
 * A lesson description, formatted as learners see it. It's plain text with a little markup:
 * blank line = new paragraph, "- " = bullet, "## " = heading, **bold**.
 */
export function LessonText({ text }: { text?: string | null }) {
  const blocks = (text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (!blocks.length) return null;

  return (
    <div className="max-w-[68ch] space-y-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.length === 1 && block.startsWith("## ")) {
          return (
            <p key={i} className="font-semibold text-slate-900 dark:text-white">
              {block.slice(3)}
            </p>
          );
        }
        if (lines.every((line) => /^[-•]\s+/.test(line))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-slate-400">
              {lines.map((line, li) => (
                <li key={li}>{withBold(line.replace(/^[-•]\s+/, ""))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {lines.map((line, li) => (
              <Fragment key={li}>
                {li > 0 && <br />}
                {withBold(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function withBold(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? (
      <strong key={i} className="font-semibold text-slate-900 dark:text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}
