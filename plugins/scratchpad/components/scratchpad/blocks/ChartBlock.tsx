import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ScratchpadBlock } from "@/lib/schema";

type ChartBlockData = Extract<ScratchpadBlock, { type: "chart" }>;

const SERIES_COLORS = [
  "var(--chart-1, var(--primary))",
  "var(--chart-2, #10b981)",
  "var(--chart-3, #f59e0b)",
  "var(--chart-4, #8b5cf6)",
  "var(--chart-5, #ef4444)",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

function toNum(v: string | number | undefined): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ChartBlock({
  block,
  onAnnotateBlock,
}: {
  block: ChartBlockData;
  onAnnotateBlock?: () => void;
}) {
  const [showTable, setShowTable] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const height = block.height ?? 220;
  const rows = block.data;

  if (rows.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-muted-foreground">
        No data points
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          {block.series.map((s, idx) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block size-2 rounded-full"
                style={{
                  backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length],
                }}
              />
              <span>{s.label ?? s.key}</span>
            </span>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => setShowTable((v) => !v)}
          >
            {showTable ? "Chart" : "Data"}
          </Button>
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

      {showTable ? (
        <div className="max-h-56 overflow-auto rounded border border-border/60">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border/60 bg-muted/40">
                <th className="px-2 py-1 text-left font-medium text-muted-foreground">
                  {block.xKey}
                </th>
                {block.series.map((s) => (
                  <th
                    key={s.key}
                    className="px-2 py-1 text-right font-medium text-muted-foreground"
                  >
                    {s.label ?? s.key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="px-2 py-1 text-foreground">
                    {String(r[block.xKey] ?? "")}
                  </td>
                  {block.series.map((s) => (
                    <td
                      key={s.key}
                      className="px-2 py-1 text-right tabular-nums text-foreground"
                    >
                      {String(r[s.key] ?? "")}
                      {block.unit ? ` ${block.unit}` : ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : block.chartType === "pie" ? (
        <PieChart block={block} height={height} />
      ) : (
        <CartesianChart
          block={block}
          height={height}
          hoverIdx={hoverIdx}
          onHover={setHoverIdx}
        />
      )}
    </div>
  );
}

function PieChart({
  block,
  height,
}: {
  block: ChartBlockData;
  height: number;
}) {
  const seriesKey = block.series[0]?.key ?? "value";
  const values = block.data.map((r) => Math.max(0, toNum(r[seriesKey])));
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const r = Math.min(height / 2 - 12, 84);
  const cx = r + 12;
  const cy = r + 12;

  let angle = -Math.PI / 2;
  const slices = block.data.map((row, idx) => {
    const val = values[idx];
    const frac = val / total;
    const nextAngle = angle + frac * Math.PI * 2;
    const x1 = cx + r * Math.cos(angle);
    const y1 = cy + r * Math.sin(angle);
    const x2 = cx + r * Math.cos(nextAngle);
    const y2 = cy + r * Math.sin(nextAngle);
    const largeArc = frac > 0.5 ? 1 : 0;
    const d =
      frac >= 0.9999
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
        : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    angle = nextAngle;
    return {
      d,
      color: SERIES_COLORS[idx % SERIES_COLORS.length],
      label: String(row[block.xKey] ?? idx),
      value: val,
      pct: Math.round(frac * 100),
    };
  });

  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg
        width={(r + 12) * 2}
        height={(r + 12) * 2}
        className="shrink-0"
      >
        {slices.map((s, i) => (
          <path key={i} d={s.d} fill={s.color} opacity={0.9}>
            <title>
              {s.label}: {s.value}
              {block.unit ? ` ${block.unit}` : ""} ({s.pct}%)
            </title>
          </path>
        ))}
      </svg>
      <ul className="space-y-1 text-xs">
        {slices.map((s, i) => (
          <li key={i} className="flex items-center gap-2">
            <span
              className="inline-block size-2.5 shrink-0 rounded-xs"
              style={{ backgroundColor: s.color }}
            />
            <span className="text-foreground">{s.label}</span>
            <span className="font-mono text-muted-foreground tabular-nums">
              {s.value}
              {block.unit ? ` ${block.unit}` : ""} ({s.pct}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CartesianChart({
  block,
  height,
  hoverIdx,
  onHover,
}: {
  block: ChartBlockData;
  height: number;
  hoverIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const padL = 42;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const width = 480;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals: number[] = [];
  for (const row of block.data) {
    for (const s of block.series) {
      allVals.push(toNum(row[s.key]));
    }
  }
  const minVal = Math.min(0, ...allVals);
  const maxVal = Math.max(...allVals, 1);
  const span = maxVal - minVal || 1;

  const yOf = (v: number) => padT + plotH - ((v - minVal) / span) * plotH;
  const xStep =
    block.data.length > 1 ? plotW / (block.data.length - 1) : plotW / 2;
  const xCenter = (i: number) =>
    block.chartType === "bar"
      ? padL + ((i + 0.5) / block.data.length) * plotW
      : block.data.length === 1
        ? padL + plotW / 2
        : padL + i * xStep;

  const ticks = [minVal, minVal + span / 2, maxVal];
  const labelStride = Math.max(1, Math.ceil(block.data.length / 6));

  return (
    <div className="space-y-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none overflow-visible"
        onMouseLeave={() => onHover(null)}
      >
        {/* Grid lines */}
        {ticks.map((t, i) => {
          const y = yOf(t);
          return (
            <g key={i}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="2 2"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fill="var(--muted-foreground)"
              >
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Bars */}
        {block.chartType === "bar" &&
          block.data.map((row, i) => {
            const groupW = (plotW / block.data.length) * 0.72;
            const barW = groupW / block.series.length;
            const groupX =
              padL + (i / block.data.length) * plotW + (plotW / block.data.length - groupW) / 2;
            const zeroY = yOf(0);
            return (
              <g key={i} onMouseEnter={() => onHover(i)}>
                {block.series.map((s, si) => {
                  const v = toNum(row[s.key]);
                  const y = yOf(v);
                  const h = Math.abs(zeroY - y);
                  return (
                    <rect
                      key={s.key}
                      x={groupX + si * barW}
                      y={Math.min(y, zeroY)}
                      width={Math.max(2, barW - 2)}
                      height={Math.max(1, h)}
                      rx={2}
                      fill={SERIES_COLORS[si % SERIES_COLORS.length]}
                      opacity={hoverIdx === null || hoverIdx === i ? 0.9 : 0.4}
                    />
                  );
                })}
              </g>
            );
          })}

        {/* Line / Area / Scatter */}
        {block.chartType !== "bar" &&
          block.series.map((s, si) => {
            const color = SERIES_COLORS[si % SERIES_COLORS.length];
            const pts = block.data.map((row, i) => ({
              x: xCenter(i),
              y: yOf(toNum(row[s.key])),
            }));
            const lineD = pts
              .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(" ");
            const areaD =
              pts.length > 0
                ? `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${yOf(minVal).toFixed(1)} L ${pts[0].x.toFixed(1)} ${yOf(minVal).toFixed(1)} Z`
                : "";
            return (
              <g key={s.key}>
                {block.chartType === "area" && areaD && (
                  <path d={areaD} fill={color} opacity={0.18} />
                )}
                {block.chartType !== "scatter" && (
                  <path
                    d={lineD}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                )}
                {pts.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={hoverIdx === i ? 4.5 : 3}
                    fill={color}
                    onMouseEnter={() => onHover(i)}
                  />
                ))}
              </g>
            );
          })}

        {/* X axis labels */}
        {block.data.map((row, i) => {
          if (i % labelStride !== 0 && i !== block.data.length - 1) return null;
          const lbl = String(row[block.xKey] ?? "");
          return (
            <text
              key={i}
              x={xCenter(i)}
              y={height - 8}
              textAnchor="middle"
              fontSize="10"
              fill="var(--muted-foreground)"
            >
              {lbl.length > 12 ? `${lbl.slice(0, 12)}…` : lbl}
            </text>
          );
        })}
      </svg>

      {hoverIdx !== null && block.data[hoverIdx] && (
        <div className="flex flex-wrap items-center gap-3 rounded bg-muted/40 px-2 py-1 text-[11px] text-foreground">
          <span className="font-medium">
            {String(block.data[hoverIdx][block.xKey] ?? "")}
          </span>
          {block.series.map((s, si) => (
            <span key={s.key} className="inline-flex items-center gap-1 tabular-nums">
              <span
                className="inline-block size-2 rounded-full"
                style={{
                  backgroundColor: SERIES_COLORS[si % SERIES_COLORS.length],
                }}
              />
              {s.label ?? s.key}: {String(block.data[hoverIdx][s.key] ?? "")}
              {block.unit ? ` ${block.unit}` : ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
