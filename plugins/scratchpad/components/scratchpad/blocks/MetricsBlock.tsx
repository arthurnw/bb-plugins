import type { ScratchpadBlock } from "@/lib/schema";

type MetricsBlockData = Extract<ScratchpadBlock, { type: "metrics" }>;

const TONE_TEXT: Record<string, string> = {
  default: "text-foreground",
  info: "text-primary",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-destructive",
};

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 72;
  const h = 20;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} className="shrink-0 overflow-visible">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-primary/80"
        points={pts}
      />
    </svg>
  );
}

export function MetricsBlock({ block }: { block: MetricsBlockData }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {block.items.map((item, idx) => (
          <div
            key={item.id ?? `${item.label}-${idx}`}
            className="rounded-md border border-border/60 bg-background/60 p-2.5"
          >
            <div className="truncate text-[11px] font-medium text-muted-foreground">
              {item.label}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <div
                className={`truncate text-lg font-semibold tabular-nums ${
                  TONE_TEXT[item.tone ?? "default"]
                }`}
              >
                {item.value}
                {item.unit && (
                  <span className="ml-0.5 text-xs font-normal text-muted-foreground">
                    {item.unit}
                  </span>
                )}
              </div>
              {item.sparkline && item.sparkline.length >= 2 && (
                <Sparkline values={item.sparkline} />
              )}
            </div>
            {item.delta && (
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                {item.delta}
              </div>
            )}
          </div>
        ))}
      </div>

      {block.progress && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{block.progress.label ?? "Progress"}</span>
            <span className="tabular-nums">
              {block.progress.value} / {block.progress.max}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (block.progress.value / block.progress.max) * 100),
                )}%`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
