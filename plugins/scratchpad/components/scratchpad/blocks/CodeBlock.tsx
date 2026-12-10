import {
  experimental_copyToClipboard as copyToClipboard,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { AnnotationAnchor, ScratchpadBlock } from "@/lib/schema";
import type { rpcContract } from "@/server";

type CodeBlockData = Extract<ScratchpadBlock, { type: "code" }>;

interface CodeBlockProps {
  threadId: string;
  block: CodeBlockData;
  onAnnotate: (anchor: AnnotationAnchor) => void;
}

export function CodeBlock({ threadId, block, onAnnotate }: CodeBlockProps) {
  const rpc = useRpc<typeof rpcContract>();
  const [loaded, setLoaded] = useState<{
    content: string;
    path: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // GitHub-style line selection state (1-based real file line numbers)
  const [dragAnchor, setDragAnchor] = useState<number | null>(null);
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null);

  const needsLoad = block.content === undefined && Boolean(block.path);

  useEffect(() => {
    if (!needsLoad || !block.path) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    rpc
      .call("loadSnippet", {
        threadId,
        path: block.path,
        from: block.from,
        to: block.to,
      })
      .then((res) => {
        if (!cancelled) setLoaded({ content: res.content, path: res.path });
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load file");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [needsLoad, block.path, block.from, block.to, threadId, rpc]);

  useEffect(() => {
    if (dragAnchor === null) return;
    const stop = () => setDragAnchor(null);
    window.addEventListener("mouseup", stop);
    return () => window.removeEventListener("mouseup", stop);
  }, [dragAnchor]);

  const content = block.content ?? loaded?.content ?? "";
  const baseLine = block.from ?? 1;
  const lines = content.split(/\r?\n/);

  const rangeMin =
    selStart !== null && selEnd !== null ? Math.min(selStart, selEnd) : null;
  const rangeMax =
    selStart !== null && selEnd !== null ? Math.max(selStart, selEnd) : null;

  function handleLineMouseDown(lineNum: number, shiftKey: boolean) {
    if (shiftKey && selStart !== null) {
      setSelEnd(lineNum);
      return;
    }
    setDragAnchor(lineNum);
    setSelStart(lineNum);
    setSelEnd(lineNum);
  }

  function handleLineMouseEnter(lineNum: number) {
    if (dragAnchor !== null) {
      setSelEnd(lineNum);
    }
  }

  if (loading) {
    return (
      <div className="px-3 py-4 text-xs text-muted-foreground">
        Loading {block.path}…
      </div>
    );
  }

  if (error) {
    return <div className="px-3 py-3 text-xs text-destructive">{error}</div>;
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 border-b border-border/40 bg-muted/20 px-3 py-1 text-[11px] text-muted-foreground">
        <span className="truncate font-mono">
          {block.path ?? block.language ?? "code"}
          {block.from !== undefined &&
            `:${block.from}${block.to !== undefined ? `–${block.to}` : ""}`}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {rangeMin !== null && rangeMax !== null ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-5 gap-1 px-2 text-[10px]"
                onClick={() => {
                  onAnnotate({
                    kind: "lines",
                    start: rangeMin,
                    end: rangeMax,
                  });
                  setSelStart(null);
                  setSelEnd(null);
                }}
              >
                <Icon name="MessageSquarePlus" className="size-3" />
                {rangeMin === rangeMax
                  ? `Note L${rangeMin}`
                  : `Note L${rangeMin}–L${rangeMax}`}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-5 px-1 text-[10px]"
                onClick={() => {
                  setSelStart(null);
                  setSelEnd(null);
                }}
              >
                Clear
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-5 gap-1 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
              onClick={() =>
                onAnnotate({
                  kind: "lines",
                  start: baseLine,
                  end: block.to ?? baseLine + lines.length - 1,
                })
              }
            >
              <Icon name="MessageSquarePlus" className="size-3" />
              Note
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-5"
            aria-label="Copy code"
            onClick={async () => {
              const ok = await copyToClipboard({ text: content });
              if (ok) toast.success("Copied code");
            }}
          >
            <Icon name="Copy" className="size-3" />
          </Button>
        </div>
      </div>

      <div
        className="max-h-96 overflow-auto bg-background/60 font-mono text-[12px] leading-5"
        title="Click or drag line numbers to select lines to annotate"
      >
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, i) => {
              const lineNum = baseLine + i;
              const isSelected =
                rangeMin !== null &&
                rangeMax !== null &&
                lineNum >= rangeMin &&
                lineNum <= rangeMax;
              const isHighlighted =
                block.highlight &&
                lineNum >= block.highlight[0] &&
                lineNum <= block.highlight[1];
              return (
                <tr
                  key={lineNum}
                  className={
                    isSelected
                      ? "bg-primary/15"
                      : isHighlighted
                        ? "bg-amber-500/10"
                        : "hover:bg-muted/30"
                  }
                >
                  <td
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleLineMouseDown(lineNum, e.shiftKey);
                    }}
                    onMouseEnter={() => handleLineMouseEnter(lineNum)}
                    className={`w-10 shrink-0 cursor-pointer select-none border-r border-border/40 px-2 text-right tabular-nums ${
                      isSelected
                        ? "bg-primary/20 font-semibold text-primary"
                        : "text-muted-foreground/70 hover:text-foreground"
                    }`}
                  >
                    {lineNum}
                  </td>
                  <td className="whitespace-pre px-3 text-foreground">
                    {line || " "}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
