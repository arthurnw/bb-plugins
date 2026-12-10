import {
  experimental_showErrorToast as showErrorToast,
  experimental_useAppPanel as useAppPanel,
  useComposer,
  useRealtime,
  useRealtimeConnectionState,
  useRpc,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatAnnotationsForChat } from "@/lib/format";
import {
  SCRATCHPAD_CHANNEL,
  type AnnotationAnchor,
  type ChecklistStatus,
  type ScratchpadBlock,
  type ScratchpadDocument,
  type ScratchpadUpdateSignal,
} from "@/lib/schema";
import type { rpcContract } from "@/server";
import { AnnotationThread } from "./AnnotationThread";
import { BlockShell } from "./BlockShell";
import {
  HtmlLayoutRenderer,
  extractReferencedBlockIds,
} from "./HtmlLayoutRenderer";
import { ChartBlock } from "./blocks/ChartBlock";
import { ChecklistBlock } from "./blocks/ChecklistBlock";
import { CodeBlock } from "./blocks/CodeBlock";
import { DecisionBlock } from "./blocks/DecisionBlock";
import { DiagramBlock } from "./blocks/DiagramBlock";
import { DiffBlock } from "./blocks/DiffBlock";
import { HtmlBlock } from "./blocks/HtmlBlock";
import { ImageBlock } from "./blocks/ImageBlock";
import { MarkdownBlock } from "./blocks/MarkdownBlock";
import { MetricsBlock } from "./blocks/MetricsBlock";
import { TableBlock } from "./blocks/TableBlock";

export const SCRATCHPAD_TAB = {
  id: "scratchpad",
  context: { kind: "thread" as const },
  availability: "fixed" as const,
};

interface ScratchpadViewProps {
  threadId: string;
}

export function ScratchpadView({ threadId }: ScratchpadViewProps) {
  const rpc = useRpc<typeof rpcContract>();
  const sdk = useSdk();
  const composer = useComposer();
  const panel = useAppPanel();
  const connectionState = useRealtimeConnectionState();

  const [doc, setDoc] = useState<ScratchpadDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [showResolved, setShowResolved] = useState(false);
  const [composing, setComposing] = useState<{
    blockId: string;
    anchor: AnnotationAnchor;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const prevConnRef = useRef(connectionState);

  const load = useCallback(async () => {
    try {
      const next = await rpc.call("get", { threadId });
      setDoc(next);
    } catch (error) {
      showErrorToast({
        error,
        fallbackMessage: "Could not load scratchpad",
      });
    } finally {
      setLoading(false);
    }
  }, [rpc, threadId]);

  useEffect(() => {
    setLoading(true);
    setComposing(null);
    void load();
  }, [load]);

  // Reconcile on realtime reconnect
  useEffect(() => {
    const prev = prevConnRef.current;
    prevConnRef.current = connectionState;
    if (prev !== "connected" && connectionState === "connected") {
      void load();
    }
  }, [connectionState, load]);

  // Live updates from backend
  useRealtime(SCRATCHPAD_CHANNEL, (raw) => {
    const signal = raw as ScratchpadUpdateSignal | null;
    if (!signal || signal.threadId !== threadId) return;
    void load();
    if (signal.source === "agent" && signal.autoOpen) {
      panel.openTab({ tab: SCRATCHPAD_TAB });
    }
  });

  async function handleToggleChecklist(
    blockId: string,
    itemId: string,
    status: ChecklistStatus,
  ) {
    try {
      const next = await rpc.call("toggleChecklistItem", {
        threadId,
        blockId,
        itemId,
        status,
      });
      setDoc(next);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not update item" });
    }
  }

  async function handleUpdateDecision(
    blockId: string,
    patch: {
      weights?: Record<string, number>;
      selectedOptionId?: string | null;
    },
  ) {
    try {
      const next = await rpc.call("updateDecision", {
        threadId,
        blockId,
        ...patch,
      });
      setDoc(next);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not update decision" });
    }
  }

  async function handleUpdateHtmlState(
    blockId: string,
    state: Record<string, unknown>,
  ) {
    try {
      const next = await rpc.call("updateHtmlState", {
        threadId,
        blockId,
        state,
      });
      setDoc(next);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not save widget state" });
    }
  }

  async function handleAddAnnotation(
    blockId: string,
    body: string,
    anchor?: AnnotationAnchor,
    images?: string[],
  ) {
    try {
      const next = await rpc.call("addAnnotation", {
        threadId,
        blockId,
        anchor,
        body,
        images,
      });
      setDoc(next);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not save note" });
    }
  }

  async function handleResolveAnnotation(
    annotationId: string,
    resolved: boolean,
  ) {
    try {
      const next = await rpc.call("resolveAnnotation", {
        threadId,
        annotationId,
        resolved,
      });
      setDoc(next);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not update note" });
    }
  }

  async function handleDeleteAnnotation(annotationId: string) {
    try {
      const next = await rpc.call("deleteAnnotation", {
        threadId,
        annotationId,
      });
      setDoc(next);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not delete note" });
    }
  }

  async function handleClear() {
    try {
      await rpc.call("clear", { threadId });
      setDoc(null);
      toast.success("Cleared scratchpad");
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not clear scratchpad" });
    }
  }

  function handleInsertToComposer(text?: string) {
    if (!doc) return;
    const payload = text ?? formatAnnotationsForChat(doc, true);
    composer.insert(payload, { at: "end", block: true });
    composer.focus();
    toast.success("Inserted into composer");
  }

  async function handleSendToAgent() {
    if (!doc) return;
    setSending(true);
    try {
      const payload = formatAnnotationsForChat(doc, true);
      await sdk.threads.send({
        threadId,
        mode: "auto",
        input: [{ type: "text", text: payload, mentions: [] }],
      });
      toast.success("Sent notes to agent");
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not send notes" });
    } finally {
      setSending(false);
    }
  }

  if (loading && !doc) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-xs text-muted-foreground">
        Loading scratchpad…
      </div>
    );
  }

  if (!doc || (doc.blocks.length === 0 && !doc.layout)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <Icon
          name="NotebookPen"
          className="size-7 text-muted-foreground/60"
        />
        <div className="text-sm font-medium text-foreground">
          Scratchpad is empty
        </div>
        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
          Ask the agent to draw a plan, checklist, table, chart, diagram, diff,
          or interactive HTML widget here. Any notes or toggles you make stay
          synced with the agent.
        </p>
      </div>
    );
  }

  const unresolvedCount = doc.annotations.filter((a) => !a.resolved).length;
  const resolvedCount = doc.annotations.length - unresolvedCount;
  const blockIds = new Set(doc.blocks.map((b) => b.id));
  const canvasAnnotations = doc.annotations.filter(
    (a) => a.blockId === "__canvas__",
  );
  const orphanedAnnotations = doc.annotations.filter(
    (a) => a.blockId !== "__canvas__" && !blockIds.has(a.blockId),
  );
  const hasVisibleOrphans = orphanedAnnotations.some(
    (a) => showResolved || !a.resolved,
  );

  const isFullBleedHtml =
    !doc.layout &&
    doc.blocks.length === 1 &&
    doc.blocks[0].type === "html" &&
    Boolean(doc.blocks[0].fullBleed);

  const blocksById = new Map(doc.blocks.map((b) => [b.id, b]));
  const referencedInLayout = doc.layout
    ? extractReferencedBlockIds(doc.layout)
    : null;
  const unplacedBlocks = referencedInLayout
    ? doc.blocks.filter((b) => !referencedInLayout.has(b.id))
    : [];

  function renderMountedBlock(
    block: ScratchpadBlock,
    variant: "card" | "compact",
  ) {
    const blockNotes = doc!.annotations.filter((a) => a.blockId === block.id);
    const composingAnchor =
      composing?.blockId === block.id ? composing.anchor : null;
    const flushBody =
      block.type === "code" || block.type === "diff" || block.type === "html";
    const hasInternalNoteButton =
      variant === "compact" &&
      (block.type === "code" ||
        block.type === "diff" ||
        block.type === "diagram" ||
        block.type === "chart");

    return (
      <BlockShell
        key={block.id}
        threadId={threadId}
        block={block}
        annotations={blockNotes}
        showResolved={showResolved}
        composingAnchor={composingAnchor}
        flushBody={flushBody}
        variant={variant}
        hasInternalNoteButton={hasInternalNoteButton}
        onStartAnnotate={(anchor) =>
          setComposing({
            blockId: block.id,
            anchor: anchor ?? { kind: "block" },
          })
        }
        onCancelAnnotate={() => setComposing(null)}
        onSubmitAnnotate={(body, anchor, images) =>
          handleAddAnnotation(block.id, body, anchor, images)
        }
        onResolveAnnotation={(id, resolved) =>
          void handleResolveAnnotation(id, resolved)
        }
        onDeleteAnnotation={(id) => void handleDeleteAnnotation(id)}
      >
        {renderBlockBody(block, {
          threadId,
          annotations: blockNotes,
          onToggleChecklist: (itemId, status) =>
            void handleToggleChecklist(block.id, itemId, status),
          onUpdateDecision: (patch) => void handleUpdateDecision(block.id, patch),
          onUpdateHtmlState: (state) => void handleUpdateHtmlState(block.id, state),
          onProposeToChat: (text) => handleInsertToComposer(text),
          onAnnotate: (anchor) => setComposing({ blockId: block.id, anchor }),
          onAnnotateBlock: hasInternalNoteButton
            ? () => setComposing({ blockId: block.id, anchor: { kind: "block" } })
            : undefined,
        })}
      </BlockShell>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background text-foreground">
      {/* Header bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-card/60 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-foreground">
              {doc.title}
            </h2>
            {unresolvedCount > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
                <Icon name="MessageSquare" className="size-3" />
                {unresolvedCount} {unresolvedCount === 1 ? "note" : "notes"}
              </span>
            )}
          </div>
          {doc.subtitle && (
            <p className="truncate text-xs text-muted-foreground">
              {doc.subtitle}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {resolvedCount > 0 && (
            <Button
              type="button"
              variant={showResolved ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => setShowResolved((v) => !v)}
              aria-label="Toggle resolved notes"
            >
              {showResolved ? "Hide resolved" : `Resolved (${resolvedCount})`}
            </Button>
          )}
          {unresolvedCount > 0 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                aria-label="Insert unresolved notes into composer"
                onClick={() => handleInsertToComposer()}
              >
                <Icon name="CornerDownLeft" className="size-3" />
                Insert
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 gap-1 px-2.5 text-xs"
                disabled={sending}
                aria-label="Send unresolved notes to agent now"
                onClick={() => void handleSendToAgent()}
              >
                <Icon name="Send" className="size-3" />
                Send
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-destructive"
            aria-label="Clear scratchpad"
            onClick={() => void handleClear()}
          >
            <Icon name="Trash2" className="size-3.5" />
          </Button>
        </div>
      </header>

      {/* Body */}
      {isFullBleedHtml && doc.blocks[0].type === "html" ? (
        <div className="min-h-0 flex-1">
          <HtmlBlock
            block={doc.blocks[0]}
            fullBleed
            onUpdateState={(state) =>
              void handleUpdateHtmlState(doc.blocks[0].id, state)
            }
            onProposeToChat={(text) => handleInsertToComposer(text)}
          />
        </div>
      ) : doc.layout ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 space-y-4">
          <HtmlLayoutRenderer
            layout={doc.layout}
            scopeId={threadId}
            renderBlock={(blockId, { framed }) => {
              const block = blocksById.get(blockId);
              if (!block) return null;
              return renderMountedBlock(block, framed ? "card" : "compact");
            }}
            onAnnotateCanvas={(anchor) =>
              setComposing({ blockId: "__canvas__", anchor })
            }
          />

          {(canvasAnnotations.some((a) => showResolved || !a.resolved) ||
            composing?.blockId === "__canvas__") && (
            <section className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="border-b border-border/50 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                Canvas notes
              </div>
              <AnnotationThread
                threadId={threadId}
                scopeLabel="Canvas"
                annotations={canvasAnnotations}
                showResolved={showResolved}
                composingAnchor={
                  composing?.blockId === "__canvas__" ? composing.anchor : null
                }
                onCancelCompose={() => setComposing(null)}
                onSubmitCompose={(body, anchor, images) =>
                  handleAddAnnotation("__canvas__", body, anchor, images)
                }
                onResolve={(id, resolved) =>
                  void handleResolveAnnotation(id, resolved)
                }
                onDelete={(id) => void handleDeleteAnnotation(id)}
              />
            </section>
          )}

          {unplacedBlocks.length > 0 && (
            <div className="space-y-3 border-t border-border/50 pt-3">
              {unplacedBlocks.map((block) => renderMountedBlock(block, "card"))}
            </div>
          )}

          {hasVisibleOrphans && (
            <section className="overflow-hidden rounded-lg border border-dashed border-border bg-muted/20">
              <div className="border-b border-border/50 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                Notes from removed blocks
              </div>
              <AnnotationThread
                threadId={threadId}
                scopeLabel="Removed block"
                annotations={orphanedAnnotations}
                showResolved={showResolved}
                onResolve={(id, resolved) =>
                  void handleResolveAnnotation(id, resolved)
                }
                onDelete={(id) => void handleDeleteAnnotation(id)}
              />
            </section>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
          {doc.blocks.map((block) => renderMountedBlock(block, "card"))}

          {hasVisibleOrphans && (
            <section className="overflow-hidden rounded-lg border border-dashed border-border bg-muted/20">
              <div className="border-b border-border/50 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                Notes from removed blocks
              </div>
              <AnnotationThread
                threadId={threadId}
                scopeLabel="Removed block"
                annotations={orphanedAnnotations}
                showResolved={showResolved}
                onResolve={(id, resolved) =>
                  void handleResolveAnnotation(id, resolved)
                }
                onDelete={(id) => void handleDeleteAnnotation(id)}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function renderBlockBody(
  block: ScratchpadBlock,
  handlers: {
    threadId: string;
    annotations: ScratchpadDocument["annotations"];
    onToggleChecklist: (itemId: string, status: ChecklistStatus) => void;
    onUpdateDecision: (patch: {
      weights?: Record<string, number>;
      selectedOptionId?: string | null;
    }) => void;
    onUpdateHtmlState: (state: Record<string, unknown>) => void;
    onProposeToChat: (text: string) => void;
    onAnnotate: (anchor: AnnotationAnchor) => void;
    onAnnotateBlock?: () => void;
  },
) {
  switch (block.type) {
    case "markdown":
      return (
        <MarkdownBlock block={block} onAnnotate={handlers.onAnnotate} />
      );
    case "checklist":
      return (
        <ChecklistBlock
          block={block}
          onToggleItem={handlers.onToggleChecklist}
          onAnnotate={handlers.onAnnotate}
        />
      );
    case "metrics":
      return (
        <MetricsBlock block={block} onAnnotate={handlers.onAnnotate} />
      );
    case "table":
      return <TableBlock block={block} onAnnotate={handlers.onAnnotate} />;
    case "decision":
      return (
        <DecisionBlock
          block={block}
          onUpdate={handlers.onUpdateDecision}
          onAnnotate={handlers.onAnnotate}
        />
      );
    case "code":
      return (
        <CodeBlock
          threadId={handlers.threadId}
          block={block}
          onAnnotate={handlers.onAnnotate}
        />
      );
    case "diff":
      return (
        <DiffBlock block={block} onAnnotateBlock={handlers.onAnnotateBlock} />
      );
    case "chart":
      return (
        <ChartBlock block={block} onAnnotateBlock={handlers.onAnnotateBlock} />
      );
    case "diagram":
      return (
        <DiagramBlock
          block={block}
          onAnnotateBlock={handlers.onAnnotateBlock}
        />
      );
    case "image":
      return (
        <ImageBlock
          threadId={handlers.threadId}
          block={block}
          annotations={handlers.annotations}
          onAnnotate={handlers.onAnnotate}
        />
      );
    case "html":
      return (
        <HtmlBlock
          block={block}
          onUpdateState={handlers.onUpdateHtmlState}
          onProposeToChat={handlers.onProposeToChat}
        />
      );
  }
}
