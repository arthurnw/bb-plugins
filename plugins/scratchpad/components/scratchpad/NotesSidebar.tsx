import { experimental_usePluginId } from "@get-bb/plugin-sdk/app";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { blockLabel, formatAnchorLabel } from "@/lib/format";
import type { ScratchpadAnnotation, ScratchpadBlock } from "@/lib/schema";

interface NotesSidebarProps {
  blocks: ScratchpadBlock[];
  annotations: ScratchpadAnnotation[];
  showResolved: boolean;
  onToggleShowResolved: () => void;
  onResolve: (annotationId: string, resolved: boolean) => void;
  onDelete: (annotationId: string) => void;
  onJumpToBlock: (blockId: string) => void;
  onClose: () => void;
}

function noteImageUrl(pluginId: string, relPath: string): string {
  const params = new URLSearchParams({ path: relPath });
  return `/api/v1/plugins/${encodeURIComponent(pluginId)}/http/note-image?${params.toString()}`;
}

export function NotesSidebar({
  blocks,
  annotations,
  showResolved,
  onToggleShowResolved,
  onResolve,
  onDelete,
  onJumpToBlock,
  onClose,
}: NotesSidebarProps) {
  const pluginId = experimental_usePluginId();
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const blocksById = new Map(blocks.map((b) => [b.id, b]));
  const visible = annotations.filter((a) => showResolved || !a.resolved);
  const resolvedCount = annotations.filter((a) => a.resolved).length;

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-l border-border bg-card/70 text-card-foreground lg:w-72">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Icon name="MessageSquare" className="size-3.5 text-primary" />
          <span>Notes ({annotations.filter((a) => !a.resolved).length})</span>
        </div>
        <div className="flex items-center gap-1">
          {resolvedCount > 0 && (
            <Button
              type="button"
              variant={showResolved ? "secondary" : "ghost"}
              size="sm"
              className="h-6 px-1.5 text-[10px]"
              onClick={onToggleShowResolved}
            >
              {showResolved ? "Hide done" : `+${resolvedCount} done`}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label="Close notes sidebar"
            onClick={onClose}
          >
            <Icon name="X" className="size-3" />
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-2">
        {visible.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No open notes yet. Highlight any text or click Note on a block.
          </div>
        ) : (
          visible.map((note) => {
            const target = blockLabel(blocksById.get(note.blockId), note.blockId);
            const anchorLabel = formatAnchorLabel(note.anchor);
            return (
              <div
                key={note.id}
                className={`group rounded-md border p-2 text-xs transition-colors ${
                  note.resolved
                    ? "border-border/40 bg-background/40 text-muted-foreground opacity-70"
                    : note.author === "agent"
                      ? "border-primary/30 bg-primary/5"
                      : "border-border bg-background"
                }`}
              >
                <div className="mb-1 flex items-start justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => onJumpToBlock(note.blockId)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate font-mono text-[10px] font-medium text-primary hover:underline">
                      {target}
                    </div>
                    {anchorLabel && (
                      <div className="truncate font-mono text-[10px] text-muted-foreground">
                        {anchorLabel}
                      </div>
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-5"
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
                      className="size-5 text-muted-foreground hover:text-destructive"
                      aria-label="Delete note"
                      onClick={() => onDelete(note.id)}
                    >
                      <Icon name="Trash2" className="size-3" />
                    </Button>
                  </div>
                </div>

                <div className="whitespace-pre-wrap break-words leading-relaxed text-foreground">
                  {note.body}
                </div>

                {note.images && note.images.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {note.images.map((imgPath) => {
                      const url = noteImageUrl(pluginId, imgPath);
                      return (
                        <button
                          key={imgPath}
                          type="button"
                          onClick={() => setLightboxUrl(url)}
                          className="overflow-hidden rounded border border-border/70 bg-muted/40 transition hover:ring-1 hover:ring-primary"
                        >
                          <img
                            src={url}
                            alt="Note screenshot"
                            className="h-12 max-w-24 object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-6 backdrop-blur-xs"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Note screenshot"
            className="max-h-full max-w-full rounded-lg border border-border shadow-lg"
          />
        </div>
      )}
    </aside>
  );
}
