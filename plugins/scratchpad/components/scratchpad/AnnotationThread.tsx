import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatAnchorLabel } from "@/lib/format";
import type { AnnotationAnchor, ScratchpadAnnotation } from "@/lib/schema";

export interface AnnotationComposerState {
  blockId: string;
  anchor?: AnnotationAnchor;
}

interface AnnotationThreadProps {
  annotations: ScratchpadAnnotation[];
  showResolved: boolean;
  onResolve: (annotationId: string, resolved: boolean) => void;
  onDelete: (annotationId: string) => void;
  composingAnchor?: AnnotationAnchor | null;
  onCancelCompose?: () => void;
  onSubmitCompose?: (body: string, anchor?: AnnotationAnchor) => Promise<void>;
}

export function AnnotationThread({
  annotations,
  showResolved,
  onResolve,
  onDelete,
  composingAnchor,
  onCancelCompose,
  onSubmitCompose,
}: AnnotationThreadProps) {
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lineStart, setLineStart] = useState<number>(1);
  const [lineEnd, setLineEnd] = useState<number>(1);

  useEffect(() => {
    if (composingAnchor?.kind === "lines") {
      setLineStart(composingAnchor.start);
      setLineEnd(composingAnchor.end);
    }
  }, [composingAnchor]);

  const visible = annotations.filter((a) => showResolved || !a.resolved);
  const isComposing = composingAnchor !== undefined && composingAnchor !== null;

  if (visible.length === 0 && !isComposing) return null;

  async function handleSubmit() {
    const trimmed = draft.trim();
    if (!trimmed || !onSubmitCompose) return;
    setSubmitting(true);
    try {
      const resolvedAnchor: AnnotationAnchor | undefined =
        composingAnchor?.kind === "lines"
          ? {
              kind: "lines",
              start: Math.max(1, Math.min(lineStart, lineEnd)),
              end: Math.max(1, Math.max(lineStart, lineEnd)),
            }
          : composingAnchor ?? undefined;
      await onSubmitCompose(trimmed, resolvedAnchor);
      setDraft("");
      onCancelCompose?.();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="border-t border-border/60 bg-muted/30 px-3 py-2 space-y-2">
      {visible.map((note) => {
        const anchorLabel = formatAnchorLabel(note.anchor);
        return (
          <div
            key={note.id}
            className={`group flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
              note.resolved
                ? "border-border/40 bg-background/40 text-muted-foreground opacity-75"
                : note.author === "agent"
                  ? "border-primary/30 bg-primary/5 text-foreground"
                  : "border-border bg-background text-foreground"
            }`}
          >
            <Icon
              name={note.author === "agent" ? "Bot" : "MessageSquare"}
              className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
            />
            <div className="min-w-0 flex-1 space-y-0.5">
              {anchorLabel && (
                <div className="truncate font-mono text-[11px] text-muted-foreground">
                  {anchorLabel}
                </div>
              )}
              <div className="whitespace-pre-wrap break-words leading-relaxed">
                {note.body}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label={note.resolved ? "Reopen note" : "Resolve note"}
                onClick={() => onResolve(note.id, !note.resolved)}
              >
                <Icon
                  name={note.resolved ? "RotateCcw" : "Check"}
                  className="size-3"
                />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6 text-muted-foreground hover:text-destructive"
                aria-label="Delete note"
                onClick={() => onDelete(note.id)}
              >
                <Icon name="Trash2" className="size-3" />
              </Button>
            </div>
          </div>
        );
      })}

      {isComposing && (
        <div className="space-y-1.5 rounded-md border border-primary/40 bg-background p-2">
          {composingAnchor.kind === "lines" ? (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
              <Icon name="Pin" className="size-3 shrink-0" />
              <span>Lines</span>
              <input
                type="number"
                min={1}
                value={lineStart}
                onChange={(e) => setLineStart(Math.max(1, Number(e.target.value) || 1))}
                aria-label="Start line"
                className="h-5 w-14 rounded border border-input bg-transparent px-1 text-center text-[11px] text-foreground"
              />
              <span>–</span>
              <input
                type="number"
                min={1}
                value={lineEnd}
                onChange={(e) => setLineEnd(Math.max(1, Number(e.target.value) || 1))}
                aria-label="End line"
                className="h-5 w-14 rounded border border-input bg-transparent px-1 text-center text-[11px] text-foreground"
              />
            </div>
          ) : (
            formatAnchorLabel(composingAnchor) && (
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                <Icon name="Pin" className="size-3 shrink-0" />
                <span className="truncate">
                  {formatAnchorLabel(composingAnchor)}
                </span>
              </div>
            )
          )}
          <textarea
            autoFocus
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onCancelCompose?.();
              }
            }}
            placeholder="Add a note… (⌘Enter to save)"
            className="w-full resize-none rounded border border-input bg-transparent px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => {
                setDraft("");
                onCancelCompose?.();
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-6 px-2.5 text-xs"
              disabled={submitting || !draft.trim()}
              onClick={() => void handleSubmit()}
            >
              Save note
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
