import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { blockLabel } from "@/lib/format";
import type {
  AnnotationAnchor,
  ScratchpadAnnotation,
  ScratchpadBlock,
} from "@/lib/schema";
import { AnnotationThread } from "./AnnotationThread";

interface BlockShellProps {
  threadId: string;
  block: ScratchpadBlock;
  annotations: ScratchpadAnnotation[];
  showResolved: boolean;
  composingAnchor: AnnotationAnchor | null;
  onStartAnnotate: (anchor?: AnnotationAnchor) => void;
  onCancelAnnotate: () => void;
  onSubmitAnnotate: (
    body: string,
    anchor?: AnnotationAnchor,
    images?: string[],
  ) => Promise<void>;
  onResolveAnnotation: (annotationId: string, resolved: boolean) => void;
  onDeleteAnnotation: (annotationId: string) => void;
  headerActions?: ReactNode;
  flushBody?: boolean;
  variant?: "card" | "compact";
  /** True when the block renders its own Note button in its internal toolbar */
  hasInternalNoteButton?: boolean;
  children: ReactNode;
}

export function BlockShell({
  threadId,
  block,
  annotations,
  showResolved,
  composingAnchor,
  onStartAnnotate,
  onCancelAnnotate,
  onSubmitAnnotate,
  onResolveAnnotation,
  onDeleteAnnotation,
  headerActions,
  flushBody = false,
  variant = "card",
  hasInternalNoteButton = false,
  children,
}: BlockShellProps) {
  const unresolvedCount = annotations.filter((a) => !a.resolved).length;
  const scopeLabel = blockLabel(block, block.id);

  if (variant === "compact") {
    const showTopRow = Boolean(block.title || unresolvedCount > 0 || headerActions);

    return (
      <section
        data-scratchpad-block={block.id}
        className="group/block relative rounded-md"
      >
        {showTopRow && (
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {block.title && (
                <h3 className="truncate text-xs font-semibold text-foreground">
                  {block.title}
                </h3>
              )}
              {unresolvedCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                  <Icon name="MessageSquare" className="size-2.5" />
                  {unresolvedCount}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {headerActions}
              {!hasInternalNoteButton && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-5 gap-1 px-1.5 text-[11px] text-muted-foreground opacity-60 transition-opacity hover:text-foreground group-hover/block:opacity-100"
                  aria-label="Add note to this block"
                  onClick={() => onStartAnnotate({ kind: "block" })}
                >
                  <Icon name="MessageSquarePlus" className="size-3" />
                  <span>Note</span>
                </Button>
              )}
            </div>
          </div>
        )}

        <div
          className={
            flushBody
              ? "overflow-hidden rounded-md border border-border/60 bg-card"
              : ""
          }
        >
          {children}
        </div>

        {/* Non-overlapping footer note trigger for untitled blocks without their own toolbar */}
        {!showTopRow && !hasInternalNoteButton && (
          <div className="mt-1 flex justify-end opacity-0 transition-opacity group-hover/block:opacity-100 focus-within:opacity-100">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-5 gap-1 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
              aria-label={`Add note to ${scopeLabel}`}
              onClick={() => onStartAnnotate({ kind: "block" })}
            >
              <Icon name="MessageSquarePlus" className="size-3" />
              <span>Note</span>
            </Button>
          </div>
        )}

        <AnnotationThread
          threadId={threadId}
          scopeLabel={scopeLabel}
          annotations={annotations}
          showResolved={showResolved}
          onResolve={onResolveAnnotation}
          onDelete={onDeleteAnnotation}
          composingAnchor={composingAnchor}
          onCancelCompose={onCancelAnnotate}
          onSubmitCompose={onSubmitAnnotate}
        />
      </section>
    );
  }

  return (
    <section
      data-scratchpad-block={block.id}
      className="group/block overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-2xs"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/20 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          {block.title ? (
            <h3 className="truncate text-xs font-semibold text-foreground">
              {block.title}
            </h3>
          ) : (
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {block.type}
            </span>
          )}
          {unresolvedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
              <Icon name="MessageSquare" className="size-2.5" />
              {unresolvedCount}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {headerActions}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground opacity-60 transition-opacity hover:text-foreground group-hover/block:opacity-100"
            aria-label="Add note to this block"
            onClick={() => onStartAnnotate({ kind: "block" })}
          >
            <Icon name="MessageSquarePlus" className="size-3" />
            <span className="hidden sm:inline">Note</span>
          </Button>
        </div>
      </div>

      <div className={flushBody ? "" : "p-3"}>{children}</div>

      <div className="px-3 pb-2">
        <AnnotationThread
          threadId={threadId}
          scopeLabel={scopeLabel}
          annotations={annotations}
          showResolved={showResolved}
          onResolve={onResolveAnnotation}
          onDelete={onDeleteAnnotation}
          composingAnchor={composingAnchor}
          onCancelCompose={onCancelAnnotate}
          onSubmitCompose={onSubmitAnnotate}
        />
      </div>
    </section>
  );
}
