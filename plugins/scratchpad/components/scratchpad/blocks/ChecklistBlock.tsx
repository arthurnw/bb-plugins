import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import type {
  AnnotationAnchor,
  ChecklistStatus,
  ScratchpadBlock,
} from "@/lib/schema";

type ChecklistBlockData = Extract<ScratchpadBlock, { type: "checklist" }>;

const NEXT_STATUS: Record<ChecklistStatus, ChecklistStatus> = {
  todo: "done",
  in_progress: "done",
  done: "todo",
  blocked: "in_progress",
};

const STATUS_META: Record<
  ChecklistStatus,
  { icon: string; label: string; className: string }
> = {
  todo: {
    icon: "Circle",
    label: "To do",
    className: "text-muted-foreground",
  },
  in_progress: {
    icon: "Clock",
    label: "In progress",
    className: "text-primary",
  },
  done: {
    icon: "CheckCircle2",
    label: "Done",
    className: "text-emerald-600 dark:text-emerald-400",
  },
  blocked: {
    icon: "AlertCircle",
    label: "Blocked",
    className: "text-destructive",
  },
};

interface ChecklistBlockProps {
  block: ChecklistBlockData;
  editMode?: boolean;
  onToggleItem: (itemId: string, nextStatus: ChecklistStatus) => void;
  onEditChecklist?: (
    action:
      | { kind: "add"; title: string; detail?: string }
      | { kind: "edit"; itemId: string; title: string; detail?: string }
      | { kind: "remove"; itemId: string },
  ) => void;
  onAnnotate: (anchor: AnnotationAnchor) => void;
}

export function ChecklistBlock({
  block,
  editMode = false,
  onToggleItem,
  onEditChecklist,
  onAnnotate,
}: ChecklistBlockProps) {
  const [newTitle, setNewTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const doneCount = block.items.filter((i) => i.status === "done").length;
  const total = block.items.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="space-y-2.5">
      {total > 0 && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="tabular-nums">
            {doneCount}/{total}
          </span>
        </div>
      )}

      <ul className="divide-y divide-border/40">
        {block.items.map((item) => {
          const meta = STATUS_META[item.status];
          return (
            <li
              key={item.id}
              className="group flex items-start gap-2 py-2 first:pt-0 last:pb-0"
            >
              <button
                type="button"
                className={`mt-0.5 shrink-0 transition-transform hover:scale-110 ${meta.className}`}
                title={`${meta.label} — click to mark ${NEXT_STATUS[item.status]}`}
                onClick={() => onToggleItem(item.id, NEXT_STATUS[item.status])}
              >
                <Icon name={meta.icon} className="size-4" />
              </button>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {editMode && editingId === item.id && onEditChecklist ? (
                    <Input
                      autoFocus
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={() => {
                        const trimmed = editingTitle.trim();
                        if (trimmed && trimmed !== item.title) {
                          onEditChecklist({
                            kind: "edit",
                            itemId: item.id,
                            title: trimmed,
                          });
                        }
                        setEditingId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          setEditingId(null);
                        }
                      }}
                      className="h-6 flex-1 text-xs"
                    />
                  ) : (
                    <span
                      onClick={() => {
                        if (!editMode || !onEditChecklist) return;
                        setEditingId(item.id);
                        setEditingTitle(item.title);
                      }}
                      className={`text-sm leading-snug ${
                        editMode && onEditChecklist
                          ? "cursor-text rounded-xs px-0.5 -mx-0.5 hover:bg-primary/10"
                          : ""
                      } ${
                        item.status === "done"
                          ? "text-muted-foreground line-through"
                          : "text-foreground"
                      }`}
                    >
                      {item.title}
                    </span>
                  )}
                  {item.tag && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {item.tag}
                    </span>
                  )}
                  {item.status === "in_progress" && (
                    <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      In progress
                    </span>
                  )}
                  {item.status === "blocked" && (
                    <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
                      Blocked
                    </span>
                  )}
                </div>
                {item.detail && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.detail}
                  </p>
                )}
                {item.files && item.files.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {item.files.map((file) => (
                      <code
                        key={file}
                        className="rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                      >
                        {file}
                      </code>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {editMode && onEditChecklist && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-muted-foreground hover:text-destructive"
                    aria-label={`Remove ${item.title}`}
                    onClick={() =>
                      onEditChecklist({ kind: "remove", itemId: item.id })
                    }
                  >
                    <Icon name="Trash2" className="size-3" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
                  aria-label="Note on this item"
                  onClick={() =>
                    onAnnotate({
                      kind: "item",
                      itemId: item.id,
                      label: item.title,
                    })
                  }
                >
                  <Icon name="MessageSquarePlus" className="size-3" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {editMode && onEditChecklist && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newTitle.trim();
            if (!trimmed) return;
            onEditChecklist({ kind: "add", title: trimmed });
            setNewTitle("");
          }}
          className="flex items-center gap-1.5 pt-1"
        >
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add checklist item…"
            className="h-7 text-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            className="h-7 shrink-0 px-2.5 text-xs"
            disabled={!newTitle.trim()}
          >
            Add
          </Button>
        </form>
      )}
    </div>
  );
}
