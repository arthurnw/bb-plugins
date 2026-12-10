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
  onReply: (annotationId: string, body: string) => Promise<void>;
  onAddDocumentNote: (point?: { x: number; y: number }) => void;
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
  onReply,
  onAddDocumentNote,
  onJumpToBlock,
  onClose,
}: NotesSidebarProps) {
  const pluginId = experimental_usePluginId();
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);

  const blocksById = new Map(blocks.map((b) => [b.id, b]));
  const visible = annotations.filter((a) => showResolved || !a.resolved);
  const resolvedCount = annotations.filter((a) => a.resolved).length;

  async function submitReply(annotationId: string) {
    const trimmed = replyDraft.trim();
    if (!trimmed) return;
    setSubmittingReply(true);
    try {
      await onReply(annotationId, trimmed);
      setReplyDraft("");
      setReplyingId(null);
    } finally {
      setSubmittingReply(false);
    }
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-l border-border bg-card/70 text-card-foreground lg:w-72">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Icon name="MessageSquare" className="size-3.5 text-primary" />
          <span>Notes ({annotations.filter((a) => !a.resolved).length})</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label="Add document note"
            onClick={(e) => onAddDocumentNote({ x: e.clientX, y: e.clientY })}
          >
            <Icon name="MessageSquarePlus" className="size-3.5" />
          </Button>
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

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {visible.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No open notes yet. Highlight any text or click Note on a block.
          </div>
        ) : (
          visible.map((note) => {
            const target = blockLabel(blocksById.get(note.blockId), note.blockId);
            const anchorLabel = formatAnchorLabel(note.anchor);
            const replies = note.replies ?? [];
            const isReplying = replyingId === note.id;

            return (
              <div
                key={note.id}
                className={`group rounded-lg border text-xs transition-colors ${
                  note.resolved
                    ? "border-border/50 bg-background/50 text-muted-foreground"
                    : "border-border bg-background shadow-2xs"
                }`}
              >
                <div className="p-2.5">
                  <div className="mb-1 flex items-start justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onJumpToBlock(note.blockId)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-mono text-[10px] font-medium text-primary hover:underline">
                          {target}
                        </span>
                        {note.resolved && (
                          <span className="rounded bg-muted px-1 py-0.2 text-[9px] font-medium text-muted-foreground">
                            Done
                          </span>
                        )}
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

                  <div
                    className={`whitespace-pre-wrap break-words leading-relaxed ${
                      note.resolved ? "text-muted-foreground" : "text-foreground"
                    }`}
                  >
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

                {/* Threaded replies (Google Docs style) */}
                {replies.length > 0 && (
                  <div className="space-y-1.5 border-t border-border/50 bg-muted/25 px-2.5 py-2">
                    {replies.map((rep) => (
                      <div
                        key={rep.id}
                        className={`border-l-2 pl-2 text-[11px] leading-relaxed ${
                          rep.author === "agent"
                            ? "border-primary/60 text-foreground"
                            : "border-border text-foreground"
                        }`}
                      >
                        <div className="mb-0.5 flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                          <Icon
                            name={rep.author === "agent" ? "Bot" : "MessageSquare"}
                            className="size-2.5"
                          />
                          <span>{rep.author === "agent" ? "Agent" : "You"}</span>
                        </div>
                        <div className="whitespace-pre-wrap break-words">
                          {rep.body}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Inline reply composer */}
                <div className="border-t border-border/40 px-2.5 py-1.5">
                  {isReplying ? (
                    <div className="space-y-1.5">
                      <textarea
                        autoFocus
                        rows={2}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            void submitReply(note.id);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setReplyingId(null);
                            setReplyDraft("");
                          }
                        }}
                        placeholder={
                          note.resolved
                            ? "Reply to reopen thread… (⌘Enter)"
                            : "Reply… (⌘Enter)"
                        }
                        className="w-full resize-none rounded border border-input bg-background px-2 py-1 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-[10px]"
                          onClick={() => {
                            setReplyingId(null);
                            setReplyDraft("");
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-5 px-2 text-[10px]"
                          disabled={submittingReply || !replyDraft.trim()}
                          onClick={() => void submitReply(note.id)}
                        >
                          Reply
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingId(note.id);
                        setReplyDraft("");
                      }}
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      {note.resolved ? "Reply to reopen…" : "Reply…"}
                    </button>
                  )}
                </div>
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
