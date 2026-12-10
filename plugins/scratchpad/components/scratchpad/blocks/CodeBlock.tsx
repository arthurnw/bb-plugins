import {
  experimental_SourceCode as SourceCode,
  experimental_copyToClipboard as copyToClipboard,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { useEffect, useRef, useState } from "react";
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
  const [selectedText, setSelectedText] = useState<string | null>(null);
  const codeRef = useRef<HTMLDivElement>(null);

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

  const content = block.content ?? loaded?.content ?? "";
  const virtualPath =
    block.path ??
    (block.language ? `snippet.${block.language}` : "snippet.txt");
  const baseLine = block.from ?? 1;
  const totalLines = content ? content.split(/\r?\n/).length : 1;

  function captureCodeSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !codeRef.current) {
      setSelectedText(null);
      return;
    }
    if (!sel.anchorNode || !codeRef.current.contains(sel.anchorNode)) {
      setSelectedText(null);
      return;
    }
    const text = sel.toString().trim();
    setSelectedText(text.length >= 2 ? text : null);
  }

  function resolveLinesForSelection(snippet: string): {
    start: number;
    end: number;
  } | null {
    const idx = content.indexOf(snippet);
    if (idx < 0) return null;
    const before = content.slice(0, idx);
    const startOffset = before.split(/\r?\n/).length - 1;
    const spanLines = snippet.split(/\r?\n/).length;
    return {
      start: baseLine + startOffset,
      end: baseLine + startOffset + spanLines - 1,
    };
  }

  if (loading) {
    return (
      <div className="px-3 py-4 text-xs text-muted-foreground">
        Loading {block.path}…
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-3 py-3 text-xs text-destructive">{error}</div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 border-b border-border/40 bg-muted/20 px-3 py-1 text-[11px] text-muted-foreground">
        <span className="truncate font-mono">
          {block.path ?? block.language ?? "code"}
          {block.from !== undefined &&
            `:${block.from}${block.to !== undefined ? `–${block.to}` : ""}`}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-5 px-1.5 text-[10px]"
            onClick={() =>
              onAnnotate({
                kind: "lines",
                start: baseLine,
                end: block.to ?? baseLine + totalLines - 1,
              })
            }
          >
            Note lines
          </Button>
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
      {selectedText && (
        <div className="flex items-center justify-between gap-2 border-b border-primary/30 bg-primary/5 px-3 py-1 text-xs">
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {(() => {
              const range = resolveLinesForSelection(selectedText);
              return range
                ? range.start === range.end
                  ? `Line ${range.start}`
                  : `Lines ${range.start}–${range.end}`
                : `“${selectedText.slice(0, 50)}”`;
            })()}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-5 shrink-0 gap-1 px-2 text-[10px]"
            onClick={() => {
              const range = resolveLinesForSelection(selectedText);
              if (range) {
                onAnnotate({ kind: "lines", start: range.start, end: range.end });
              } else {
                onAnnotate({ kind: "quote", quote: selectedText.slice(0, 500) });
              }
              setSelectedText(null);
              window.getSelection()?.removeAllRanges();
            }}
          >
            <Icon name="MessageSquarePlus" className="size-3" />
            Annotate selection
          </Button>
        </div>
      )}
      <div
        ref={codeRef}
        onMouseUp={captureCodeSelection}
        onKeyUp={captureCodeSelection}
        className="max-h-96 overflow-auto text-xs"
      >
        <SourceCode
          content={content}
          path={virtualPath}
          highlightedLines={
            block.highlight
              ? { start: block.highlight[0], end: block.highlight[1] }
              : undefined
          }
        />
      </div>
    </div>
  );
}
