import { experimental_usePluginId } from "@get-bb/plugin-sdk/app";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ScratchpadBlock } from "@/lib/schema";

type CompareBlockData = Extract<ScratchpadBlock, { type: "compare" }>;

function resolveUrl(pluginId: string, threadId: string, src: string): string {
  if (
    src.startsWith("https://") ||
    src.startsWith("http://") ||
    src.startsWith("data:image/")
  ) {
    return src;
  }
  const params = new URLSearchParams({ threadId, path: src });
  return `/api/v1/plugins/${encodeURIComponent(pluginId)}/http/image?${params.toString()}`;
}

export function CompareBlock({
  threadId,
  block,
  onAnnotateBlock,
}: {
  threadId: string;
  block: CompareBlockData;
  onAnnotateBlock?: () => void;
}) {
  const pluginId = experimental_usePluginId();
  const [mode, setMode] = useState<"slider" | "side-by-side" | "blink">(
    block.mode ?? "slider",
  );
  const [split, setSplit] = useState(50);
  const [showAfterInBlink, setShowAfterInBlink] = useState(true);

  const beforeUrl = resolveUrl(pluginId, threadId, block.beforeSrc);
  const afterUrl = resolveUrl(pluginId, threadId, block.afterSrc);

  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-card p-3 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-border/60 bg-background p-0.5 text-[11px]">
          {(
            [
              { id: "slider", label: "Wipe" },
              { id: "side-by-side", label: "Side by side" },
              { id: "blink", label: "Blink" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded px-2 py-0.5 transition-colors ${
                mode === m.id
                  ? "bg-primary/15 font-medium text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {mode === "blink" && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() => setShowAfterInBlink((v) => !v)}
            >
              Showing: {showAfterInBlink ? block.afterLabel : block.beforeLabel}
            </Button>
          )}
          {onAnnotateBlock && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
              onClick={onAnnotateBlock}
            >
              <Icon name="MessageSquarePlus" className="size-3" />
              Note
            </Button>
          )}
        </div>
      </div>

      {mode === "side-by-side" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <figure className="space-y-1">
            <figcaption className="text-[11px] font-medium text-muted-foreground">
              {block.beforeLabel}
            </figcaption>
            <img
              src={beforeUrl}
              alt={block.beforeLabel}
              className="block max-h-72 w-full rounded-md border border-border/60 bg-muted/20 object-contain"
            />
          </figure>
          <figure className="space-y-1">
            <figcaption className="text-[11px] font-medium text-muted-foreground">
              {block.afterLabel}
            </figcaption>
            <img
              src={afterUrl}
              alt={block.afterLabel}
              className="block max-h-72 w-full rounded-md border border-border/60 bg-muted/20 object-contain"
            />
          </figure>
        </div>
      ) : mode === "blink" ? (
        <div
          onClick={() => setShowAfterInBlink((v) => !v)}
          className="relative cursor-pointer overflow-hidden rounded-md border border-border/60 bg-muted/20"
        >
          <img
            src={showAfterInBlink ? afterUrl : beforeUrl}
            alt={showAfterInBlink ? block.afterLabel : block.beforeLabel}
            className="block max-h-80 w-full object-contain"
          />
          <span className="absolute left-2 top-2 rounded bg-background/85 px-2 py-0.5 text-[10px] font-medium text-foreground shadow">
            {showAfterInBlink ? block.afterLabel : block.beforeLabel} (click to flip)
          </span>
        </div>
      ) : (
        <div
          data-no-sidebar-swipe
          data-no-secondary-panel-swipe
          className="space-y-2"
        >
          <div className="relative overflow-hidden rounded-md border border-border/60 bg-muted/20 select-none">
            <img
              src={afterUrl}
              alt={block.afterLabel}
              className="block max-h-80 w-full object-contain"
            />
            <div
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
              className="pointer-events-none absolute inset-0"
            >
              <img
                src={beforeUrl}
                alt={block.beforeLabel}
                className="block h-full w-full object-contain"
              />
            </div>
            <div
              style={{ left: `${split}%` }}
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary shadow"
            />
            <span className="pointer-events-none absolute left-2 top-2 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow">
              {block.beforeLabel}
            </span>
            <span className="pointer-events-none absolute right-2 top-2 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow">
              {block.afterLabel}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            aria-label="Comparison wipe position"
            onChange={(e) => setSplit(Number(e.target.value))}
            className="h-1.5 w-full accent-primary"
          />
        </div>
      )}

      {block.caption && (
        <p className="text-xs text-muted-foreground">{block.caption}</p>
      )}
    </div>
  );
}
