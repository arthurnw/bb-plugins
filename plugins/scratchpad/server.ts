import {
  PluginCliError,
  cliCommand,
  defineCli,
  defineRpcContract,
  type BbPluginApi,
} from "@get-bb/plugin-sdk";
import { z } from "zod";
import { readThreadImage, readThreadTextSnippet } from "./lib/files.ts";
import { summarizeDocumentForAgent } from "./lib/format.ts";
import {
  AnnotationAnchorSchema,
  ChecklistStatusSchema,
  SCRATCHPAD_CHANNEL,
  ScratchpadBlockSchema,
  ScratchpadDocumentSchema,
  type ScratchpadDocument,
  type ScratchpadUpdateSignal,
} from "./lib/schema.ts";
import { MIGRATIONS, ScratchpadStore } from "./lib/store.ts";

export const rpcContract = defineRpcContract({
  get: {
    input: z.object({ threadId: z.string().min(1) }),
    output: ScratchpadDocumentSchema.nullable(),
  },
  toggleChecklistItem: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      itemId: z.string().min(1),
      status: ChecklistStatusSchema,
    }),
    output: ScratchpadDocumentSchema,
  },
  updateDecision: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      weights: z.record(z.string(), z.number().finite()).optional(),
      selectedOptionId: z.string().nullable().optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateHtmlState: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      state: z.record(z.string(), z.unknown()),
    }),
    output: ScratchpadDocumentSchema,
  },
  addAnnotation: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      anchor: AnnotationAnchorSchema.optional(),
      body: z.string().min(1).max(4000),
    }),
    output: ScratchpadDocumentSchema,
  },
  resolveAnnotation: {
    input: z.object({
      threadId: z.string().min(1),
      annotationId: z.string().min(1),
      resolved: z.boolean(),
    }),
    output: ScratchpadDocumentSchema,
  },
  deleteAnnotation: {
    input: z.object({
      threadId: z.string().min(1),
      annotationId: z.string().min(1),
    }),
    output: ScratchpadDocumentSchema,
  },
  clear: {
    input: z.object({ threadId: z.string().min(1) }),
    output: z.object({ ok: z.literal(true) }),
  },
  loadSnippet: {
    input: z.object({
      threadId: z.string().min(1),
      path: z.string().min(1).max(500),
      from: z.number().int().min(1).optional(),
      to: z.number().int().min(1).optional(),
    }),
    output: z.object({
      content: z.string(),
      path: z.string(),
      startLine: z.number().int().min(1),
    }),
  },
});

export default function plugin(bb: BbPluginApi) {
  const db = bb.storage.database();
  bb.storage.migrate(db, MIGRATIONS);
  const store = new ScratchpadStore(db);

  function publishUpdate(
    threadId: string,
    revision: number,
    source: "agent" | "user",
    autoOpen = false,
  ) {
    bb.realtime.publish(SCRATCHPAD_CHANNEL, {
      threadId,
      revision,
      source,
      autoOpen,
    } satisfies ScratchpadUpdateSignal);
  }

  bb.events.on("thread.deleted", ({ thread }) => {
    store.delete(thread.id);
  });

  bb.agents.contributeInstructions(({ threadId }) => {
    if (!threadId) return null;
    return store.getAmbientHint(threadId);
  });

  bb.http.route("GET", "/image", async (c) => {
    const threadId = c.req.query("threadId");
    const filePath = c.req.query("path");
    if (!threadId || !filePath) {
      return c.text("Missing threadId or path", 400);
    }
    try {
      const { bytes, mimeType } = await readThreadImage(bb, threadId, filePath);
      const headers = new Headers({
        "Content-Type": mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      });
      if (mimeType === "image/svg+xml") {
        headers.set("Content-Security-Policy", "default-src 'none'");
      }
      return new Response(Buffer.from(bytes), { status: 200, headers });
    } catch (err) {
      return c.text(
        err instanceof Error ? err.message : "Failed to load image",
        404,
      );
    }
  });

  bb.rpc.register(rpcContract, {
    get: ({ threadId }) => store.get(threadId),
    toggleChecklistItem: ({ threadId, blockId, itemId, status }) => {
      const doc = store.toggleChecklistItem(threadId, blockId, itemId, status);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateDecision: ({ threadId, blockId, weights, selectedOptionId }) => {
      const doc = store.updateDecision(threadId, blockId, {
        weights,
        selectedOptionId,
      });
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateHtmlState: ({ threadId, blockId, state }) => {
      const doc = store.updateHtmlState(threadId, blockId, state);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    addAnnotation: ({ threadId, blockId, anchor, body }) => {
      const doc = store.addAnnotation(threadId, {
        blockId,
        anchor,
        body,
        author: "user",
      });
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    resolveAnnotation: ({ threadId, annotationId, resolved }) => {
      const doc = store.resolveAnnotation(threadId, annotationId, resolved);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    deleteAnnotation: ({ threadId, annotationId }) => {
      const doc = store.deleteAnnotation(threadId, annotationId);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    clear: ({ threadId }) => {
      store.delete(threadId);
      publishUpdate(threadId, 0, "user");
      return { ok: true as const };
    },
    loadSnippet: ({ threadId, path, from, to }) =>
      readThreadTextSnippet(bb, threadId, path, from, to),
  });

  bb.agents.registerTool({
    name: "scratchpad_set",
    description:
      "Create or replace this thread's Scratchpad side-panel document. Supply an optional HTML/CSS `layout` string with `<block id=\"...\" />` slots to compose a compact, readable canvas around strongly-typed interactive blocks (markdown, checklist, metrics, table, decision, code, diff, chart, diagram, image, html). Preserves existing user annotations on surviving block IDs unless clearAnnotations is true.",
    presentation: {
      label: {
        pending: "Updating scratchpad",
        completed: "Updated scratchpad",
      },
    },
    parameters: z.object({
      title: z.string().min(1).max(200).optional(),
      subtitle: z.string().max(400).optional(),
      layout: z.string().max(200_000).nullable().optional(),
      blocks: z.array(ScratchpadBlockSchema).max(100).default([]),
      clearAnnotations: z.boolean().optional(),
      open: z.boolean().default(true),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.setDoc(ctx.threadId, {
        title: args.title,
        subtitle: args.subtitle,
        layout: args.layout,
        blocks: args.blocks,
        clearAnnotations: args.clearAnnotations,
      });
      publishUpdate(ctx.threadId, doc.revision, "agent", args.open);
      return `Updated scratchpad "${doc.title}" (rev ${doc.revision}, ${doc.blocks.length} block(s)${doc.layout ? ", custom HTML layout" : ""}).`;
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_upsert_block",
    description:
      "Add or update a single block by id in this thread's Scratchpad without rewriting other blocks. Use stable block and item IDs so user annotations and checklist toggles survive updates.",
    presentation: {
      label: {
        pending: "Updating scratchpad block",
        completed: "Updated scratchpad block",
      },
    },
    parameters: z.object({
      block: ScratchpadBlockSchema,
      title: z.string().min(1).max(200).optional(),
      subtitle: z.string().max(400).optional(),
      position: z.enum(["start", "end"]).optional(),
      afterBlockId: z.string().min(1).optional(),
      open: z.boolean().default(true),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.upsertBlock(ctx.threadId, {
        block: args.block,
        title: args.title,
        subtitle: args.subtitle,
        position: args.position,
        afterBlockId: args.afterBlockId,
      });
      publishUpdate(ctx.threadId, doc.revision, "agent", args.open);
      return `Upserted ${args.block.type} block "${args.block.id}" in "${doc.title}" (rev ${doc.revision}).`;
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_remove_block",
    description: "Remove a block by id from this thread's Scratchpad.",
    presentation: {
      label: {
        pending: "Removing scratchpad block",
        completed: "Removed scratchpad block",
      },
    },
    parameters: z.object({
      blockId: z.string().min(1),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.removeBlock(ctx.threadId, args.blockId);
      if (!doc) return "Scratchpad is empty.";
      publishUpdate(ctx.threadId, doc.revision, "agent", false);
      return `Removed block "${args.blockId}" (rev ${doc.revision}, ${doc.blocks.length} remaining).`;
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_read",
    description:
      "Read this thread's Scratchpad state, including user checklist toggles, decision weights/picks, HTML widget state, and all user annotations.",
    presentation: {
      label: {
        pending: "Reading scratchpad",
        completed: "Read scratchpad",
      },
    },
    parameters: z.object({
      includeRawJson: z.boolean().optional(),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.markAgentRead(ctx.threadId);
      if (!doc) return "This thread has no scratchpad yet.";
      const summary = summarizeDocumentForAgent(doc);
      if (args.includeRawJson) {
        return `${summary}\n\n\`\`\`json\n${JSON.stringify(doc, null, 2)}\n\`\`\``;
      }
      return summary;
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_resolve_annotation",
    description:
      "Mark one or more user annotations in this thread's Scratchpad as resolved (or reopen them), optionally leaving a brief agent note on the same block.",
    presentation: {
      label: {
        pending: "Resolving scratchpad notes",
        completed: "Resolved scratchpad notes",
      },
    },
    parameters: z.object({
      annotationIds: z.array(z.string().min(1)).min(1).max(50),
      resolved: z.boolean().default(true),
      reply: z.string().max(1000).optional(),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      let doc: ScratchpadDocument | null = null;
      const missing: string[] = [];
      let replyBlockId: string | null = null;

      for (const id of args.annotationIds) {
        try {
          const current = store.get(ctx.threadId);
          const target = current?.annotations.find((a) => a.id === id);
          if (target && !replyBlockId) replyBlockId = target.blockId;
          doc = store.resolveAnnotation(ctx.threadId, id, args.resolved, true);
        } catch {
          missing.push(id);
        }
      }

      if (doc && args.reply && replyBlockId) {
        doc = store.addAnnotation(ctx.threadId, {
          blockId: replyBlockId,
          body: args.reply,
          author: "agent",
        });
      }

      if (doc) {
        publishUpdate(ctx.threadId, doc.revision, "agent", false);
      }

      const doneCount = args.annotationIds.length - missing.length;
      return missing.length > 0
        ? `Updated ${doneCount} annotation(s); not found: ${missing.join(", ")}.`
        : `Updated ${doneCount} annotation(s).`;
    },
  });

  bb.cli.register(
    defineCli({
      name: "scratchpad",
      summary: "Inspect or clear a thread's Scratchpad side panel",
      commands: {
        show: cliCommand({
          summary: "Show a thread's scratchpad",
          options: {
            thread: {
              type: "string",
              description: "Thread ID (defaults to current thread)",
            },
            json: {
              type: "boolean",
              description: "Output raw JSON document",
            },
          },
          async run(input, ctx) {
            const threadId = input.options.thread ?? ctx.threadId;
            if (!threadId) {
              throw new PluginCliError("No thread ID specified", {
                code: "missing_thread",
                hint: "Pass --thread <threadId>.",
              });
            }
            const doc = store.get(threadId);
            if (!doc) {
              return {
                exitCode: 0,
                stdout: input.options.json
                  ? "null\n"
                  : "No scratchpad for this thread.\n",
              };
            }
            return {
              exitCode: 0,
              stdout: input.options.json
                ? `${JSON.stringify(doc, null, 2)}\n`
                : `${summarizeDocumentForAgent(doc)}\n`,
            };
          },
        }),
        clear: cliCommand({
          summary: "Clear a thread's scratchpad",
          options: {
            thread: {
              type: "string",
              description: "Thread ID (defaults to current thread)",
            },
          },
          async run(input, ctx) {
            const threadId = input.options.thread ?? ctx.threadId;
            if (!threadId) {
              throw new PluginCliError("No thread ID specified", {
                code: "missing_thread",
                hint: "Pass --thread <threadId>.",
              });
            }
            const deleted = store.delete(threadId);
            if (deleted) {
              publishUpdate(threadId, 0, "user");
            }
            return {
              exitCode: 0,
              stdout: deleted
                ? "Cleared scratchpad.\n"
                : "No scratchpad to clear.\n",
            };
          },
        }),
        set: cliCommand({
          summary: "Set a thread's scratchpad from a JSON string",
          options: {
            thread: {
              type: "string",
              description: "Thread ID (defaults to current thread)",
            },
            data: {
              type: "string",
              required: true,
              description:
                "JSON payload: { title?, subtitle?, blocks, clearAnnotations?, open? }",
            },
          },
          async run(input, ctx) {
            const threadId = input.options.thread ?? ctx.threadId;
            if (!threadId) {
              throw new PluginCliError("No thread ID specified", {
                code: "missing_thread",
                hint: "Pass --thread <threadId>.",
              });
            }
            let parsedJson: unknown;
            try {
              parsedJson = JSON.parse(input.options.data);
            } catch (err) {
              throw new PluginCliError(
                `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
                { code: "invalid_json" },
              );
            }
            const payload = z
              .object({
                title: z.string().min(1).max(200).optional(),
                subtitle: z.string().max(400).optional(),
                layout: z.string().max(200_000).nullable().optional(),
                blocks: z.array(ScratchpadBlockSchema).max(100).default([]),
                clearAnnotations: z.boolean().optional(),
                open: z.boolean().default(true),
              })
              .parse(parsedJson);
            const doc = store.setDoc(threadId, {
              title: payload.title,
              subtitle: payload.subtitle,
              layout: payload.layout,
              blocks: payload.blocks,
              clearAnnotations: payload.clearAnnotations,
            });
            publishUpdate(threadId, doc.revision, "agent", payload.open);
            return {
              exitCode: 0,
              stdout: `Updated scratchpad "${doc.title}" (rev ${doc.revision}, ${doc.blocks.length} block(s)).\n`,
            };
          },
        }),
      },
    }),
  );
}
