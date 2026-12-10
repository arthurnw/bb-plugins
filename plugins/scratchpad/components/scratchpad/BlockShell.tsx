import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type {
  AnnotationAnchor,
  ScratchpadAnnotation,
  ScratchpadBlock,
} from "@/lib/schema";
import { AnnotationThread } from "./AnnotationThread";

interface BlockShellProps {
  block: ScratchpadBlock;
  annotations: ScratchpadAnnotation[];
  showResolved: boolean;
  composingAnchor: AnnotationAnchor | null;
  onStartAnnotate: (anchor?: AnnotationAnchor) => void;
  onCancelAnnotate: () => void;
  onSubmitAnnotate: (body: string, anchor?: AnnotationAnchor) => Promise<void>;
  onResolveAnnotation: (annotationId: string, resolved: boolean) => void;
  onDeleteAnnotation: (annotationId: string) => void;
  headerActions?: ReactNode;
  flushBody?: boolean;
  children: ReactNode;
}

export function BlockShell({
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
  children,
}: BlockShellProps) {
  const unresolvedCount = annotations.filter((a) => !a.resolved).length;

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

      <AnnotationThread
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
