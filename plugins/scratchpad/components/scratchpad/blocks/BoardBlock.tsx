import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { AnnotationAnchor, ScratchpadBlock } from "@/lib/schema";

type BoardBlockData = Extract<ScratchpadBlock, { type: "board" }>;

const CARD_TONE_BAR: Record<string, string> = {
  default: "border-l-border",
  info: "border-l-primary",
  success: "border-l-emerald-500",
  warning: "border-l-amber-500",
  danger: "border-l-destructive",
};

interface BoardBlockProps {
  block: BoardBlockData;
  onMoveCard: (
    cardId: string,
    targetColumnId: string,
    targetIndex?: number,
  ) => void;
  onAnnotate: (anchor: AnnotationAnchor) => void;
}

export function BoardBlock({
  block,
  onMoveCard,
  onAnnotate,
}: BoardBlockProps) {
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [overColId, setOverColId] = useState<string | null>(null);

  return (
    <div
      data-no-sidebar-swipe
      data-no-secondary-panel-swipe
      className="flex gap-3 overflow-x-auto pb-1"
    >
      {block.columns.map((col) => {
        const isOver = overColId === col.id && dragCardId !== null;
        return (
          <div
            key={col.id}
            onDragOver={(e) => {
              if (!dragCardId) return;
              e.preventDefault();
              setOverColId(col.id);
            }}
            onDragLeave={() => {
              if (overColId === col.id) setOverColId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragCardId) {
                onMoveCard(dragCardId, col.id);
              }
              setDragCardId(null);
              setOverColId(null);
            }}
            className={`flex min-w-52 flex-1 flex-col rounded-lg border p-2.5 transition-colors ${
              isOver
                ? "border-primary bg-primary/5"
                : "border-border/70 bg-muted/30"
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
              <span className="truncate text-xs font-semibold text-foreground">
                {col.title}
              </span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                {col.cards.length}
              </span>
            </div>

            <div className="flex flex-1 flex-col gap-2">
              {col.cards.map((card, idx) => (
                <div
                  key={card.id}
                  draggable
                  onDragStart={() => setDragCardId(card.id)}
                  onDragEnd={() => {
                    setDragCardId(null);
                    setOverColId(null);
                  }}
                  onDragOver={(e) => {
                    if (!dragCardId || dragCardId === card.id) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setOverColId(col.id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (dragCardId && dragCardId !== card.id) {
                      onMoveCard(dragCardId, col.id, idx);
                    }
                    setDragCardId(null);
                    setOverColId(null);
                  }}
                  className={`group/card cursor-grab rounded-md border border-l-2 border-border/70 bg-card p-2.5 shadow-2xs transition hover:border-border active:cursor-grabbing ${
                    CARD_TONE_BAR[card.tone ?? "default"]
                  } ${dragCardId === card.id ? "opacity-50" : ""}`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="text-xs font-medium leading-snug text-foreground">
                      {card.title}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-5 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover/card:opacity-100"
                      aria-label={`Note on ${card.title}`}
                      onClick={() =>
                        onAnnotate({
                          kind: "item",
                          itemId: card.id,
                          label: card.title,
                        })
                      }
                    >
                      <Icon name="MessageSquarePlus" className="size-3" />
                    </Button>
                  </div>
                  {card.detail && (
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {card.detail}
                    </p>
                  )}
                  {card.tag && (
                    <div className="mt-1.5">
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {card.tag}
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {col.cards.length === 0 && (
                <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-border/60 py-6 text-[11px] text-muted-foreground">
                  Drop card here
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
