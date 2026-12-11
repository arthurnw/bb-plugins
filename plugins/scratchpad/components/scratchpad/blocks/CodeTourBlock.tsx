import { Markdown } from "@get-bb/plugin-sdk/app";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { AnnotationAnchor, ScratchpadBlock } from "@/lib/schema";
import { CodeBlock } from "./CodeBlock";

type CodeTourBlockData = Extract<ScratchpadBlock, { type: "code_tour" }>;

export function CodeTourBlock({
  threadId,
  block,
  themeMode = "inherit",
  onAnnotate,
}: {
  threadId: string;
  block: CodeTourBlockData;
  themeMode?: "light" | "dark" | "inherit";
  onAnnotate: (anchor: AnnotationAnchor) => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const clamped = Math.max(0, Math.min(block.steps.length - 1, stepIdx));
  const step = block.steps[clamped];

  if (!step) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-2xs">
      {/* Step selector bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-muted/25 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {block.steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={`rounded-md px-2 py-0.5 text-[11px] transition-colors ${
                idx === clamped
                  ? "bg-primary/15 font-medium text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {idx + 1}. {s.title}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            disabled={clamped === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          >
            ‹ Prev
          </Button>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {clamped + 1}/{block.steps.length}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            disabled={clamped === block.steps.length - 1}
            onClick={() =>
              setStepIdx((i) => Math.min(block.steps.length - 1, i + 1))
            }
          >
            Next ›
          </Button>
        </div>
      </div>

      {/* Step narrative */}
      <div className="border-b border-border/50 bg-background/60 px-3.5 py-2.5 text-xs">
        <Markdown content={step.note} />
      </div>

      {/* Step code snippet */}
      <CodeBlock
        threadId={threadId}
        themeMode={themeMode}
        block={{
          id: `${block.id}:${step.id}`,
          type: "code",
          path: step.path,
          from: step.from,
          to: step.to,
          content: step.content,
        }}
        onAnnotate={onAnnotate}
      />
    </div>
  );
}
