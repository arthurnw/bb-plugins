import { z } from "zod";

export const SCRATCHPAD_CHANNEL = "scratchpad:updated";

export interface ScratchpadUpdateSignal {
  threadId: string;
  revision: number;
  source: "agent" | "user";
  autoOpen?: boolean;
}

export const ChecklistStatusSchema = z.enum([
  "todo",
  "in_progress",
  "done",
  "blocked",
]);
export type ChecklistStatus = z.infer<typeof ChecklistStatusSchema>;

export const ToneSchema = z.enum([
  "default",
  "info",
  "success",
  "warning",
  "danger",
]);
export type Tone = z.infer<typeof ToneSchema>;

const BaseBlockFields = {
  id: z.string().min(1).max(120),
  title: z.string().max(200).optional(),
};

export const MarkdownBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("markdown"),
  content: z.string(),
  tone: ToneSchema.optional(),
  collapsible: z.boolean().optional(),
  collapsed: z.boolean().optional(),
});

export const ChecklistItemSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(400),
  detail: z.string().max(2000).optional(),
  status: ChecklistStatusSchema.default("todo"),
  files: z.array(z.string().max(400)).max(20).optional(),
  tag: z.string().max(40).optional(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const ChecklistBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("checklist"),
  items: z.array(ChecklistItemSchema).max(200),
});

export const MetricItemSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  label: z.string().min(1).max(120),
  value: z.union([z.string(), z.number()]),
  unit: z.string().max(32).optional(),
  delta: z.string().max(64).optional(),
  tone: ToneSchema.optional(),
  sparkline: z.array(z.number().finite()).max(120).optional(),
});

export const MetricsBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("metrics"),
  items: z.array(MetricItemSchema).min(1).max(24),
  progress: z
    .object({
      value: z.number().finite(),
      max: z.number().finite().positive().default(100),
      label: z.string().max(120).optional(),
    })
    .optional(),
});

export const TableColumnSchema = z.object({
  key: z.string().min(1).max(120),
  label: z.string().min(1).max(120),
  align: z.enum(["left", "center", "right"]).optional(),
});

export const TableCellSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const TableBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("table"),
  columns: z.array(TableColumnSchema).min(1).max(30),
  rows: z.array(z.record(z.string(), TableCellSchema)).max(500),
  searchable: z.boolean().optional(),
  sortable: z.boolean().optional(),
});

export const DecisionCriterionSchema = z.object({
  id: z.string().min(1).max(120),
  label: z.string().min(1).max(120),
  weight: z.number().finite().min(0).max(10).default(1),
});

export const DecisionOptionSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  summary: z.string().max(1000).optional(),
  scores: z.record(z.string(), z.number().finite().min(0).max(10)),
  pros: z.array(z.string().max(300)).max(12).optional(),
  cons: z.array(z.string().max(300)).max(12).optional(),
});

export const DecisionBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("decision"),
  criteria: z.array(DecisionCriterionSchema).min(1).max(16),
  options: z.array(DecisionOptionSchema).min(1).max(16),
  selectedOptionId: z.string().nullable().optional(),
});

export const CodeBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("code"),
  language: z.string().max(40).optional(),
  content: z.string().optional(),
  path: z.string().max(500).optional(),
  from: z.number().int().min(1).optional(),
  to: z.number().int().min(1).optional(),
  highlight: z.tuple([z.number().int().min(1), z.number().int().min(1)]).optional(),
});

export const DiffBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("diff"),
  path: z.string().min(1).max(500),
  patch: z.string(),
  view: z.enum(["unified", "split"]).optional(),
});

export const ChartSeriesSchema = z.object({
  key: z.string().min(1).max(120),
  label: z.string().max(120).optional(),
});

export const ChartBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("chart"),
  chartType: z.enum(["bar", "line", "area", "pie", "scatter"]),
  data: z.array(z.record(z.string(), z.union([z.string(), z.number()]))).max(500),
  xKey: z.string().min(1).max(120),
  series: z.array(ChartSeriesSchema).min(1).max(8),
  unit: z.string().max(32).optional(),
  height: z.number().int().min(140).max(600).optional(),
});

export const DiagramBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("diagram"),
  mermaid: z.string().min(1),
  caption: z.string().max(400).optional(),
  details: z.record(z.string(), z.string()).optional(),
});

export const ImageBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("image"),
  src: z.string().min(1).max(1000),
  alt: z.string().max(300).optional(),
  caption: z.string().max(500).optional(),
});

export const HtmlBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("html"),
  html: z.string(),
  height: z.number().int().min(80).max(1400).optional(),
  fullBleed: z.boolean().optional(),
  state: z.record(z.string(), z.unknown()).optional(),
});

export const InputOptionSchema = z.object({
  value: z.string().min(1).max(120),
  label: z.string().min(1).max(160),
  detail: z.string().max(300).optional(),
});

export const InputFieldSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(1).max(120),
    type: z.literal("slider"),
    label: z.string().min(1).max(160),
    detail: z.string().max(400).optional(),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive().optional(),
    unit: z.string().max(24).optional(),
    defaultValue: z.number().finite().optional(),
  }),
  z.object({
    id: z.string().min(1).max(120),
    type: z.literal("toggle"),
    label: z.string().min(1).max(160),
    detail: z.string().max(400).optional(),
    defaultValue: z.boolean().optional(),
  }),
  z.object({
    id: z.string().min(1).max(120),
    type: z.literal("select"),
    label: z.string().min(1).max(160),
    detail: z.string().max(400).optional(),
    options: z.array(InputOptionSchema).min(1).max(40),
    defaultValue: z.string().optional(),
  }),
  z.object({
    id: z.string().min(1).max(120),
    type: z.literal("radio"),
    label: z.string().min(1).max(160),
    detail: z.string().max(400).optional(),
    options: z.array(InputOptionSchema).min(1).max(12),
    defaultValue: z.string().optional(),
  }),
  z.object({
    id: z.string().min(1).max(120),
    type: z.literal("text"),
    label: z.string().min(1).max(160),
    detail: z.string().max(400).optional(),
    placeholder: z.string().max(200).optional(),
    multiline: z.boolean().optional(),
    defaultValue: z.string().max(2000).optional(),
  }),
  z.object({
    id: z.string().min(1).max(120),
    type: z.literal("number"),
    label: z.string().min(1).max(160),
    detail: z.string().max(400).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
    unit: z.string().max(24).optional(),
    defaultValue: z.number().finite().optional(),
  }),
]);
export type InputField = z.infer<typeof InputFieldSchema>;

export const InputValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type InputValue = z.infer<typeof InputValueSchema>;

export const InputsBlockSchema = z.object({
  ...BaseBlockFields,
  type: z.literal("inputs"),
  fields: z.array(InputFieldSchema).min(1).max(30),
  values: z.record(z.string(), InputValueSchema).optional(),
});

export const ScratchpadBlockSchema = z.discriminatedUnion("type", [
  MarkdownBlockSchema,
  ChecklistBlockSchema,
  MetricsBlockSchema,
  TableBlockSchema,
  DecisionBlockSchema,
  CodeBlockSchema,
  DiffBlockSchema,
  ChartBlockSchema,
  DiagramBlockSchema,
  ImageBlockSchema,
  HtmlBlockSchema,
  InputsBlockSchema,
]);
export type ScratchpadBlock = z.infer<typeof ScratchpadBlockSchema>;

export const AnnotationAnchorSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("block") }),
  z.object({ kind: z.literal("quote"), quote: z.string().min(1).max(500) }),
  z.object({
    kind: z.literal("item"),
    itemId: z.string().min(1).max(120),
    label: z.string().max(200).optional(),
  }),
  z.object({
    kind: z.literal("row"),
    rowIndex: z.number().int().min(0),
    label: z.string().max(200).optional(),
  }),
  z.object({
    kind: z.literal("lines"),
    start: z.number().int().min(1),
    end: z.number().int().min(1),
  }),
  z.object({
    kind: z.literal("point"),
    x: z.number().finite().min(0).max(100),
    y: z.number().finite().min(0).max(100),
  }),
]);
export type AnnotationAnchor = z.infer<typeof AnnotationAnchorSchema>;

export const AnnotationReplySchema = z.object({
  id: z.string().min(1).max(120),
  author: z.enum(["user", "agent"]).default("user"),
  body: z.string().min(1).max(4000),
  images: z.array(z.string().max(300)).max(4).optional(),
  createdAt: z.string(),
});
export type AnnotationReply = z.infer<typeof AnnotationReplySchema>;

export const ScratchpadAnnotationSchema = z.object({
  id: z.string().min(1).max(120),
  blockId: z.string().min(1).max(120),
  anchor: AnnotationAnchorSchema.optional(),
  body: z.string().min(1).max(4000),
  images: z.array(z.string().max(300)).max(4).optional(),
  author: z.enum(["user", "agent"]).default("user"),
  resolved: z.boolean().default(false),
  replies: z.array(AnnotationReplySchema).max(50).default([]),
  createdAt: z.string(),
});
export type ScratchpadAnnotation = z.infer<typeof ScratchpadAnnotationSchema>;

export const ScratchpadPendingEditSchema = z.object({
  id: z.string().min(1).max(120),
  target: z.string().min(1).max(200),
  summary: z.string().min(1).max(500),
  before: z.string().max(2000).optional(),
  after: z.string().max(2000).optional(),
  createdAt: z.string(),
});
export type ScratchpadPendingEdit = z.infer<typeof ScratchpadPendingEditSchema>;

export const ScratchpadDocumentSchema = z.object({
  threadId: z.string().min(1),
  title: z.string().min(1).max(200),
  subtitle: z.string().max(400).optional(),
  layout: z.string().max(200_000).optional(),
  blocks: z.array(ScratchpadBlockSchema).max(100),
  annotations: z.array(ScratchpadAnnotationSchema).max(500),
  pendingEdits: z.array(ScratchpadPendingEditSchema).max(200).default([]),
  revision: z.number().int().min(1),
  updatedAt: z.string(),
  lastAgentReadRevision: z.number().int().min(0).default(0),
  userMutatedSinceAgentRead: z.boolean().default(false),
});
export type ScratchpadDocument = z.infer<typeof ScratchpadDocumentSchema>;
