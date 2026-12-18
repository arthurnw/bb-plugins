import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  PluginCliError,
  cliCommand,
  defineCli,
  defineRpcContract,
  type BbPluginApi,
} from "@get-bb/plugin-sdk";
import { z } from "zod";
import { readThreadImage, readThreadTextSnippet } from "./lib/files.ts";
import {
  AcceptanceStatusSchema,
  AnnotationAnchorSchema,
  ChecklistStatusSchema,
  ChoiceUpdatePatchSchema,
  InputValueSchema,
  MIGRATIONS,
  SCRATCHPAD_CHANNEL,
  ScratchpadBlockSchema,
  ScratchpadDocumentSchema,
  ScratchpadPageSchema,
  ScratchpadPrefsPatchSchema,
  ScratchpadPrefsSchema,
  ScratchpadPrefsStore,
  ScratchpadStore,
  ScratchpadTaskSchema,
  TableCellSchema,
  TaskPrioritySchema,
  ToneSchema,
  buildPortableSnapshot,
  formatAnnotationsForChat,
  formatCompactOutline,
  formatPendingUserUpdatesNotice,
  readNoteImageFile,
  renderExportHtml,
  saveNoteImageDataUrl,
  slugifyFilename,
  summarizeDocumentForAgent,
  type ScratchpadDocument,
  type ScratchpadUpdateSignal,
} from "@arthurnw/scratchpad-core";

export const rpcContract = defineRpcContract({
  get: {
    input: z.object({ threadId: z.string().min(1) }),
    output: ScratchpadDocumentSchema.nullable(),
  },
  upsertBlock: {
    input: z.object({
      threadId: z.string().min(1),
      block: ScratchpadBlockSchema,
      pageId: z.string().min(1).max(120).optional(),
      pageTitle: z.string().min(1).max(80).optional(),
      afterBlockId: z.string().min(1).optional(),
      position: z.enum(["start", "end"]).optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  removeBlock: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
    }),
    output: ScratchpadDocumentSchema.nullable(),
  },
  reorderBlocks: {
    input: z.object({
      threadId: z.string().min(1),
      blockIds: z.array(z.string().min(1)).max(100),
      pageId: z.string().min(1).max(120).optional(),
    }),
    output: ScratchpadDocumentSchema,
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
  updateChoice: {
    input: ChoiceUpdatePatchSchema.extend({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      questionId: z.string().min(1),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateInputs: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      values: z.record(z.string(), InputValueSchema),
    }),
    output: ScratchpadDocumentSchema,
  },
  moveBoardCard: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      cardId: z.string().min(1),
      targetColumnId: z.string().min(1),
      targetIndex: z.number().int().min(0).optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateAcceptanceStatus: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      itemId: z.string().min(1),
      status: AcceptanceStatusSchema,
    }),
    output: ScratchpadDocumentSchema,
  },
  selectVariant: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      selectedId: z.string().nullable(),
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
      images: z.array(z.string().max(300)).max(4).optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateAnnotation: {
    input: z.object({
      threadId: z.string().min(1),
      annotationId: z.string().min(1),
      body: z.string().trim().min(1).max(4000).optional(),
      images: z.array(z.string().max(300)).max(4).optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateAnnotationReply: {
    input: z.object({
      threadId: z.string().min(1),
      annotationId: z.string().min(1),
      replyId: z.string().min(1),
      body: z.string().trim().min(1).max(4000).optional(),
      images: z.array(z.string().max(300)).max(4).optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  uploadNoteImage: {
    input: z.object({
      threadId: z.string().min(1),
      dataUrl: z.string().min(1).max(8_000_000),
    }),
    output: z.object({ path: z.string() }),
  },
  resolveAnnotation: {
    input: z.object({
      threadId: z.string().min(1),
      annotationId: z.string().min(1),
      resolved: z.boolean(),
    }),
    output: ScratchpadDocumentSchema,
  },
  replyAnnotation: {
    input: z.object({
      threadId: z.string().min(1),
      annotationId: z.string().min(1),
      body: z.string().min(1).max(4000),
      images: z.array(z.string().max(300)).max(4).optional(),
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
  updateLayout: {
    input: z.object({
      threadId: z.string().min(1),
      layout: z.string().max(200_000),
      summary: z.string().max(400).optional(),
      before: z.string().max(2000).optional(),
      after: z.string().max(2000).optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateMarkdown: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      content: z.string(),
    }),
    output: ScratchpadDocumentSchema,
  },
  editChecklist: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      action: z.discriminatedUnion("kind", [
        z.object({
          kind: z.literal("add"),
          title: z.string().min(1).max(400),
          detail: z.string().max(2000).optional(),
          tag: z.string().max(40).optional(),
        }),
        z.object({
          kind: z.literal("edit"),
          itemId: z.string().min(1),
          title: z.string().min(1).max(400),
          detail: z.string().max(2000).optional(),
          tag: z.string().max(40).optional(),
        }),
        z.object({
          kind: z.literal("remove"),
          itemId: z.string().min(1),
        }),
        z.object({
          kind: z.literal("reorder"),
          itemIds: z.array(z.string().min(1)).max(200),
        }),
      ]),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateTableCell: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      rowIndex: z.number().int().min(0),
      colKey: z.string().min(1),
      value: TableCellSchema,
    }),
    output: ScratchpadDocumentSchema,
  },
  editTableRows: {
    input: z.object({
      threadId: z.string().min(1),
      blockId: z.string().min(1),
      action: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("add") }),
        z.object({ kind: z.literal("remove"), rowIndex: z.number().int().min(0) }),
      ]),
    }),
    output: ScratchpadDocumentSchema,
  },
  listRevisions: {
    input: z.object({ threadId: z.string().min(1) }),
    output: z.array(
      z.object({
        revision: z.number().int().min(1),
        title: z.string(),
        blockCount: z.number().int().min(0),
        updatedAt: z.string(),
      }),
    ),
  },
  restoreRevision: {
    input: z.object({
      threadId: z.string().min(1),
      revision: z.number().int().min(1),
    }),
    output: ScratchpadDocumentSchema,
  },
  addTask: {
    input: z.object({
      threadId: z.string().min(1),
      id: z.string().min(1).max(120).optional(),
      title: z.string().min(1).max(400),
      detail: z.string().max(2000).optional(),
      status: ChecklistStatusSchema.optional(),
      column: z.string().max(80).optional(),
      tag: z.string().max(40).optional(),
      tone: ToneSchema.optional(),
      dueAt: z.string().max(80).optional(),
      files: z.array(z.string().max(400)).max(20).optional(),
      priority: TaskPrioritySchema.optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  updateTask: {
    input: z.object({
      threadId: z.string().min(1),
      taskId: z.string().min(1),
      title: z.string().min(1).max(400).optional(),
      detail: z.string().max(2000).nullable().optional(),
      status: ChecklistStatusSchema.optional(),
      column: z.string().max(80).nullable().optional(),
      tag: z.string().max(40).nullable().optional(),
      tone: ToneSchema.nullable().optional(),
      dueAt: z.string().max(80).nullable().optional(),
      files: z.array(z.string().max(400)).max(20).optional(),
      priority: TaskPrioritySchema.nullable().optional(),
    }),
    output: ScratchpadDocumentSchema,
  },
  removeTask: {
    input: z.object({
      threadId: z.string().min(1),
      taskId: z.string().min(1),
    }),
    output: ScratchpadDocumentSchema,
  },
  reorderTasks: {
    input: z.object({
      threadId: z.string().min(1),
      taskIds: z.array(z.string().min(1)).max(500),
    }),
    output: ScratchpadDocumentSchema,
  },
  getPrefs: {
    input: z.null(),
    output: ScratchpadPrefsSchema,
  },
  updatePrefs: {
    input: ScratchpadPrefsPatchSchema,
    output: ScratchpadPrefsSchema,
  },
  getPersonalNotes: {
    input: z.object({ threadId: z.string().min(1) }),
    output: z.object({
      html: z.string(),
      updatedAt: z.string().nullable(),
    }),
  },
  savePersonalNotes: {
    input: z.object({
      threadId: z.string().min(1),
      html: z.string().max(200_000),
    }),
    output: z.object({
      html: z.string(),
      updatedAt: z.string().nullable(),
    }),
  },
  clearPendingEdits: {
    input: z.object({ threadId: z.string().min(1) }),
    output: ScratchpadDocumentSchema.nullable(),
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
  const prefsStore = new ScratchpadPrefsStore();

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

  const filesDir = bb.storage.experimental_directory();

  function safeThreadImagesDir(threadId: string): string {
    const clean = threadId.replace(/[^a-zA-Z0-9_-]/g, "_");
    return path.join(filesDir, "note-images", clean);
  }

  const pendingAutoFlushTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const flushingThreads = new Set<string>();

  function cancelAutoFlushTimer(threadId: string) {
    const timer = pendingAutoFlushTimers.get(threadId);
    if (timer) {
      clearTimeout(timer);
      pendingAutoFlushTimers.delete(threadId);
    }
  }

  async function flushPendingEditsForTurn(threadId: string) {
    if (flushingThreads.has(threadId)) return;
    const doc = store.get(threadId);
    if (!doc || (doc.pendingEdits ?? []).length === 0) return;

    flushingThreads.add(threadId);
    try {
      const payload = formatAnnotationsForChat(doc, true);
      await bb.sdk.threads.send({
        threadId,
        mode: "steer-if-active",
        input: [{ type: "text", text: payload, mentions: [] }],
      });
      const cleared = store.clearPendingEdits(threadId);
      if (cleared) {
        publishUpdate(threadId, cleared.revision, "user", false);
      }
    } catch (error) {
      bb.log.warn(
        `Failed to auto-flush pending Scratchpad edits for ${threadId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      flushingThreads.delete(threadId);
    }
  }

  bb.experimental_hooks.on("message.dispatch", (ctx) => {
    if (
      ctx.initiator === "user" &&
      ctx.originPluginId !== bb.pluginId
    ) {
      const threadId = ctx.thread.id;
      const doc = store.get(threadId);
      if (doc && (doc.pendingEdits ?? []).length > 0 && !flushingThreads.has(threadId)) {
        cancelAutoFlushTimer(threadId);
        const delayMs = ctx.attempt === "join-turn" ? 50 : 500;
        const timer = setTimeout(() => {
          pendingAutoFlushTimers.delete(threadId);
          void flushPendingEditsForTurn(threadId);
        }, delayMs);
        pendingAutoFlushTimers.set(threadId, timer);
      }
    }
    return { action: "proceed" };
  });

  bb.events.on("thread.active", ({ thread }) => {
    if (pendingAutoFlushTimers.has(thread.id)) {
      cancelAutoFlushTimer(thread.id);
      void flushPendingEditsForTurn(thread.id);
    }
  });

  bb.events.on("thread.deleted", ({ thread }) => {
    cancelAutoFlushTimer(thread.id);
    store.delete(thread.id);
    store.deletePersonalNotes(thread.id);
    try {
      fs.rmSync(safeThreadImagesDir(thread.id), {
        recursive: true,
        force: true,
      });
    } catch {
      // ignore cleanup failures
    }
  });

  bb.onDispose(() => {
    for (const timer of pendingAutoFlushTimers.values()) {
      clearTimeout(timer);
    }
    pendingAutoFlushTimers.clear();
  });

  bb.agents.contributeInstructions(({ threadId }) => {
    if (!threadId) return null;
    const prefs = prefsStore.get();
    return store.getAmbientHint(threadId, {
      proactive: prefs.proactiveAgent,
      pageSplitThreshold: prefs.pageSplitThreshold,
    });
  });

  bb.http.route("GET", "/note-image", (c) => {
    const rel = c.req.query("path") ?? "";
    const file = readNoteImageFile(filesDir, rel);
    if (!file) {
      return c.text("Not found", 404);
    }
    return new Response(new Uint8Array(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": file.mime,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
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

  // Self-contained interactive HTML export endpoint (GET for direct link, POST with pre-rendered diagram SVGs)
  async function handleBbExport(
    threadId: string,
    includeAnnotations: boolean,
    renderedDiagrams?: Record<string, string>,
    scope?: { pageId?: string; blockId?: string },
  ): Promise<Response> {
    const doc = store.get(threadId);
    if (!doc) return new Response("Scratchpad not found", { status: 404 });

    let templatePath: string;
    try {
      const req = createRequire(import.meta.url);
      templatePath = req.resolve("@arthurnw/scratchpad-core/export-template.html");
    } catch {
      return new Response("Export template not found", { status: 500 });
    }
    if (!fs.existsSync(templatePath)) {
      return new Response("Export template not built", { status: 500 });
    }

    const snapshot = await buildPortableSnapshot(doc, prefsStore.get(), {
      includeAnnotations,
      renderedDiagrams,
      pageId: scope?.pageId,
      blockId: scope?.blockId,
      readSnippet: async (filePath, from, to) => {
        try {
          const res = await readThreadTextSnippet(bb, threadId, filePath, from, to);
          return res.content;
        } catch {
          return null;
        }
      },
      readImageDataUrl: async (src) => {
        try {
          const { bytes, mimeType } = await readThreadImage(bb, threadId, src);
          return `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
        } catch {
          return null;
        }
      },
      readNoteImageDataUrl: async (relPath) => {
        const file = readNoteImageFile(filesDir, relPath);
        if (!file) return null;
        return `data:${file.mime};base64,${file.bytes.toString("base64")}`;
      },
    });

    const html = renderExportHtml(fs.readFileSync(templatePath, "utf8"), snapshot);
    const fileName = slugifyFilename(doc.title);
    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  }

  bb.http.route("GET", "/export", async (c) => {
    const threadId = c.req.query("threadId");
    if (!threadId) return c.text("Missing threadId", 400);
    return handleBbExport(threadId, c.req.query("notes") !== "false");
  });

  bb.http.route("POST", "/export", async (c) => {
    const body = z
      .object({
        threadId: z.string().min(1),
        includeAnnotations: z.boolean().optional(),
        renderedDiagrams: z.record(z.string(), z.string()).optional(),
        pageId: z.string().min(1).optional(),
        blockId: z.string().min(1).optional(),
      })
      .parse(await c.req.json());
    return handleBbExport(
      body.threadId,
      body.includeAnnotations ?? true,
      body.renderedDiagrams,
      { pageId: body.pageId, blockId: body.blockId },
    );
  });

  bb.rpc.register(rpcContract, {
    get: ({ threadId }) => store.get(threadId),
    upsertBlock: ({
      threadId,
      block,
      pageId,
      pageTitle,
      afterBlockId,
      position,
    }) => {
      const doc = store.upsertBlock(
        threadId,
        { block, pageId, pageTitle, afterBlockId, position },
        false,
      );
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    removeBlock: ({ threadId, blockId }) => {
      const doc = store.removeBlock(threadId, blockId, false);
      if (doc) publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    reorderBlocks: ({ threadId, blockIds, pageId }) => {
      const doc = store.reorderBlocks(threadId, blockIds, pageId, false);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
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
    updateChoice: ({ threadId, blockId, questionId, selectedIds, otherText }) => {
      const doc = store.updateChoice(threadId, blockId, questionId, {
        ...(selectedIds !== undefined ? { selectedIds } : {}),
        ...(otherText !== undefined ? { otherText } : {}),
      });
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateInputs: ({ threadId, blockId, values }) => {
      const doc = store.updateInputs(threadId, blockId, values);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    moveBoardCard: ({
      threadId,
      blockId,
      cardId,
      targetColumnId,
      targetIndex,
    }) => {
      const doc = store.moveBoardCard(
        threadId,
        blockId,
        cardId,
        targetColumnId,
        targetIndex,
      );
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateAcceptanceStatus: ({ threadId, blockId, itemId, status }) => {
      const doc = store.updateAcceptanceStatus(threadId, blockId, itemId, status);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    selectVariant: ({ threadId, blockId, selectedId }) => {
      const doc = store.selectVariant(threadId, blockId, selectedId);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateHtmlState: ({ threadId, blockId, state }) => {
      const doc = store.updateHtmlState(threadId, blockId, state);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    addAnnotation: ({ threadId, blockId, anchor, body, images }) => {
      const doc = store.addAnnotation(threadId, {
        blockId,
        anchor,
        body,
        images,
        author: "user",
      });
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateAnnotation: ({ threadId, annotationId, body, images }) => {
      if (body === undefined && images === undefined) {
        throw new Error("Provide body and/or images to update");
      }
      const doc = store.updateAnnotation(threadId, annotationId, {
        ...(body !== undefined ? { body } : {}),
        ...(images !== undefined ? { images } : {}),
      });
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateAnnotationReply: ({
      threadId,
      annotationId,
      replyId,
      body,
      images,
    }) => {
      if (body === undefined && images === undefined) {
        throw new Error("Provide body and/or images to update");
      }
      const doc = store.updateAnnotationReply(threadId, annotationId, replyId, {
        ...(body !== undefined ? { body } : {}),
        ...(images !== undefined ? { images } : {}),
      });
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    uploadNoteImage: ({ threadId, dataUrl }) =>
      saveNoteImageDataUrl(filesDir, threadId, dataUrl),
    resolveAnnotation: ({ threadId, annotationId, resolved }) => {
      const doc = store.resolveAnnotation(threadId, annotationId, resolved);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    replyAnnotation: ({ threadId, annotationId, body, images }) => {
      const doc = store.replyToAnnotation(threadId, annotationId, {
        body,
        author: "user",
        images,
      });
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
    updateLayout: ({ threadId, layout, summary, before, after }) => {
      const doc = store.updateLayout(threadId, layout, {
        summary,
        before,
        after,
      });
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateMarkdown: ({ threadId, blockId, content }) => {
      const doc = store.updateMarkdownBlock(threadId, blockId, content);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    editChecklist: ({ threadId, blockId, action }) => {
      const doc = store.editChecklist(threadId, blockId, action);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateTableCell: ({ threadId, blockId, rowIndex, colKey, value }) => {
      const doc = store.updateTableCell(
        threadId,
        blockId,
        rowIndex,
        colKey,
        value,
      );
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    editTableRows: ({ threadId, blockId, action }) => {
      const doc = store.editTableRows(threadId, blockId, action);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    listRevisions: ({ threadId }) => store.listRevisions(threadId),
    restoreRevision: ({ threadId, revision }) => {
      const doc = store.restoreRevision(threadId, revision);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    addTask: ({ threadId, ...rest }) => {
      const { doc } = store.addTask(threadId, rest, false);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    updateTask: ({ threadId, taskId, ...patch }) => {
      const doc = store.updateTask(threadId, taskId, patch, false);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    removeTask: ({ threadId, taskId }) => {
      const doc = store.removeTask(threadId, taskId, false);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    reorderTasks: ({ threadId, taskIds }) => {
      const doc = store.reorderTasks(threadId, taskIds, false);
      publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    getPrefs: () => prefsStore.get(),
    updatePrefs: (patch) => prefsStore.update(patch),
    getPersonalNotes: ({ threadId }) => store.getPersonalNotes(threadId),
    savePersonalNotes: ({ threadId, html }) =>
      store.savePersonalNotes(threadId, html),
    clearPendingEdits: ({ threadId }) => {
      const doc = store.clearPendingEdits(threadId);
      if (doc) publishUpdate(threadId, doc.revision, "user");
      return doc;
    },
    loadSnippet: ({ threadId, path, from, to }) =>
      readThreadTextSnippet(bb, threadId, path, from, to),
  });

  const withPendingNotice = (
    text: string,
    doc: ScratchpadDocument | null,
  ): string => {
    if (!doc) return text;
    const notice = formatPendingUserUpdatesNotice(doc);
    return notice ? `${text}\n\n${notice}` : text;
  };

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
      pages: z.array(ScratchpadPageSchema).max(20).nullable().optional(),
      tasks: z.array(ScratchpadTaskSchema).max(500).optional(),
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
        pages: args.pages,
        tasks: args.tasks,
        blocks: args.blocks,
        clearAnnotations: args.clearAnnotations,
      });
      publishUpdate(ctx.threadId, doc.revision, "agent", args.open);
      return withPendingNotice(
        `Updated scratchpad "${doc.title}" (rev ${doc.revision}, ${doc.blocks.length} block(s)${doc.pages && doc.pages.length > 0 ? `, ${doc.pages.length} sub-tabs` : ""}${doc.layout ? ", custom HTML layout" : ""}).\n${formatCompactOutline(doc)}`,
        doc,
      );
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_upsert_block",
    description:
      "Add or update a single block by id in this thread's Scratchpad without rewriting other blocks. Use stable block and item IDs so user annotations and checklist toggles survive updates. Optionally pass pageId/pageTitle to place the block on a sub-tab, or set collapsed: true on settled deep-dives.",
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
      pageId: z.string().min(1).max(120).optional(),
      pageTitle: z.string().min(1).max(80).optional(),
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
        pageId: args.pageId,
        pageTitle: args.pageTitle,
      });
      publishUpdate(ctx.threadId, doc.revision, "agent", args.open);
      return withPendingNotice(
        `Upserted ${args.block.type} block "${args.block.id}" in "${doc.title}" (rev ${doc.revision}).\n${formatCompactOutline(doc)}`,
        doc,
      );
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
      return withPendingNotice(
        `Removed block "${args.blockId}" (rev ${doc.revision}, ${doc.blocks.length} remaining).\n${formatCompactOutline(doc)}`,
        doc,
      );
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
      const docBeforeClear = store.get(ctx.threadId);
      if (!docBeforeClear) return "This thread has no scratchpad yet.";
      const summary = summarizeDocumentForAgent(docBeforeClear);
      store.markAgentRead(ctx.threadId);
      if (args.includeRawJson) {
        return `${summary}\n\n\`\`\`json\n${JSON.stringify(docBeforeClear, null, 2)}\n\`\`\``;
      }
      return summary;
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_reply",
    description:
      "Reply inside an existing annotation thread (by annotationId) in this thread's Scratchpad, optionally resolving it in the same call.",
    presentation: {
      label: {
        pending: "Replying to scratchpad note",
        completed: "Replied to scratchpad note",
      },
    },
    parameters: z.object({
      annotationId: z.string().min(1),
      body: z.string().min(1).max(4000),
      resolve: z.boolean().default(false),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      try {
        const doc = args.resolve
          ? store.resolveAnnotation(
              ctx.threadId,
              args.annotationId,
              true,
              true,
              args.body,
            )
          : store.replyToAnnotation(ctx.threadId, args.annotationId, {
              body: args.body,
              author: "agent",
            });
        publishUpdate(ctx.threadId, doc.revision, "agent", false);
        return withPendingNotice(
          `Replied to ${args.annotationId}${args.resolve ? " and resolved it" : ""} (rev ${doc.revision}).`,
          doc,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Annotation not found";
        return {
          content: [
            {
              type: "text",
              text: `${msg}\nHint: Call scratchpad_read to list current annotation IDs.`,
            },
          ],
          isError: true,
        };
      }
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_resolve_annotation",
    description:
      "Resolve (or reopen) one or more user annotations in this thread's Scratchpad, optionally nesting an agent reply in each thread.",
    presentation: {
      label: {
        pending: "Resolving scratchpad notes",
        completed: "Resolved scratchpad notes",
      },
    },
    parameters: z.object({
      annotationIds: z.array(z.string().min(1)).min(1).max(50),
      resolved: z.boolean().default(true),
      reply: z.string().max(4000).optional(),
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

      for (const id of args.annotationIds) {
        try {
          doc = store.resolveAnnotation(
            ctx.threadId,
            id,
            args.resolved,
            true,
            args.reply,
          );
        } catch {
          missing.push(id);
        }
      }

      if (doc) {
        publishUpdate(ctx.threadId, doc.revision, "agent", false);
      }

      const doneCount = args.annotationIds.length - missing.length;
      const baseText =
        missing.length > 0
          ? `Updated ${doneCount} annotation(s); not found: ${missing.join(", ")}.`
          : `Updated ${doneCount} annotation(s).`;
      return withPendingNotice(baseText, doc ?? store.get(ctx.threadId));
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_comment",
    description:
      "Add an agent comment thread on a specific block or on the whole document (blockId: '__canvas__') in this thread's Scratchpad.",
    presentation: {
      label: {
        pending: "Adding scratchpad comment",
        completed: "Added scratchpad comment",
      },
    },
    parameters: z.object({
      blockId: z.string().min(1).default("__canvas__"),
      anchor: AnnotationAnchorSchema.optional(),
      body: z.string().min(1).max(4000),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.addAnnotation(ctx.threadId, {
        blockId: args.blockId,
        anchor: args.anchor,
        body: args.body,
        author: "agent",
      });
      publishUpdate(ctx.threadId, doc.revision, "agent", false);
      const added = doc.annotations[doc.annotations.length - 1];
      return withPendingNotice(
        `Added comment ${added.id} on ${args.blockId}.`,
        doc,
      );
    },
  });

  // Granular first-class canonical task tools
  bb.agents.registerTool({
    name: "scratchpad_task_list",
    description:
      "List canonical tasks in this thread's Scratchpad (optionally filtered by status, tag, priority, or search) without loading surrounding prose.",
    presentation: {
      label: {
        pending: "Listing scratchpad tasks",
        completed: "Listed scratchpad tasks",
      },
    },
    parameters: z.object({
      status: z.array(ChecklistStatusSchema).optional(),
      tag: z.string().max(40).optional(),
      priority: TaskPrioritySchema.optional(),
      search: z.string().max(200).optional(),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const tasks = store.listTasks(ctx.threadId, args);
      const currentDoc = store.get(ctx.threadId);
      if (tasks.length === 0) {
        return withPendingNotice("No matching tasks.", currentDoc);
      }
      const text = tasks
        .map((t) => {
          const meta = [
            t.priority ? `p:${t.priority}` : null,
            t.tag ? `#${t.tag}` : null,
            t.dueAt ? `due:${t.dueAt}` : null,
          ]
            .filter(Boolean)
            .join(" ");
          return `- [${t.status}] (${t.id}) ${t.title}${meta ? ` [${meta}]` : ""}${t.detail ? ` — ${t.detail}` : ""}`;
        })
        .join("\n");
      return withPendingNotice(text, currentDoc);
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_task_add",
    description:
      "Add a single canonical task to this thread's Scratchpad. Automatically appears in every checklist, board, or timeline block with source: 'tasks'.",
    presentation: {
      label: {
        pending: "Adding scratchpad task",
        completed: "Added scratchpad task",
      },
    },
    parameters: z.object({
      id: z.string().min(1).max(120).optional(),
      title: z.string().min(1).max(400),
      detail: z.string().max(2000).optional(),
      status: ChecklistStatusSchema.optional(),
      column: z.string().max(80).optional(),
      tag: z.string().max(40).optional(),
      tone: ToneSchema.optional(),
      dueAt: z.string().max(80).optional(),
      files: z.array(z.string().max(400)).max(20).optional(),
      priority: TaskPrioritySchema.optional(),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const { doc, task } = store.addTask(ctx.threadId, args, true);
      publishUpdate(ctx.threadId, doc.revision, "agent", false);
      return withPendingNotice(
        `Added task (${task.id}) [${task.status}] "${task.title}".`,
        doc,
      );
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_checklist_status",
    description:
      "Set the status (todo, in_progress, done, or blocked) of a single item in a checklist block without rewriting the block.",
    presentation: {
      label: {
        pending: "Updating checklist item",
        completed: "Updated checklist item",
      },
    },
    parameters: z.object({
      blockId: z.string().min(1),
      itemId: z.string().min(1),
      status: ChecklistStatusSchema,
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.toggleChecklistItem(
        ctx.threadId,
        args.blockId,
        args.itemId,
        args.status,
        true,
      );
      publishUpdate(ctx.threadId, doc.revision, "agent", false);
      return withPendingNotice(
        `Updated checklist item "${args.blockId}/${args.itemId}" to [${args.status}] (rev ${doc.revision}).`,
        doc,
      );
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_task_update",
    description:
      "Atomically update one canonical task's status, title, detail, tag, column, dueAt, or priority without rewriting any block.",
    presentation: {
      label: {
        pending: "Updating scratchpad task",
        completed: "Updated scratchpad task",
      },
    },
    parameters: z.object({
      taskId: z.string().min(1),
      title: z.string().min(1).max(400).optional(),
      detail: z.string().max(2000).nullable().optional(),
      status: ChecklistStatusSchema.optional(),
      column: z.string().max(80).nullable().optional(),
      tag: z.string().max(40).nullable().optional(),
      tone: ToneSchema.nullable().optional(),
      dueAt: z.string().max(80).nullable().optional(),
      files: z.array(z.string().max(400)).max(20).optional(),
      priority: TaskPrioritySchema.nullable().optional(),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.updateTask(ctx.threadId, args.taskId, args, true);
      publishUpdate(ctx.threadId, doc.revision, "agent", false);
      return withPendingNotice(
        `Updated task (${args.taskId}) (rev ${doc.revision}).`,
        doc,
      );
    },
  });

  bb.agents.registerTool({
    name: "scratchpad_task_remove",
    description: "Remove a canonical task by id.",
    presentation: {
      label: {
        pending: "Removing scratchpad task",
        completed: "Removed scratchpad task",
      },
    },
    parameters: z.object({
      taskId: z.string().min(1),
    }),
    async execute(args, ctx) {
      if (!ctx.threadId) {
        return {
          content: [{ type: "text", text: "No active threadId for scratchpad" }],
          isError: true,
        };
      }
      const doc = store.removeTask(ctx.threadId, args.taskId, true);
      publishUpdate(ctx.threadId, doc.revision, "agent", false);
      return withPendingNotice(`Removed task (${args.taskId}).`, doc);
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
                pages: z.array(ScratchpadPageSchema).max(20).nullable().optional(),
                tasks: z.array(ScratchpadTaskSchema).max(500).optional(),
                blocks: z.array(ScratchpadBlockSchema).max(100).default([]),
                clearAnnotations: z.boolean().optional(),
                open: z.boolean().default(true),
              })
              .parse(parsedJson);
            const doc = store.setDoc(threadId, {
              title: payload.title,
              subtitle: payload.subtitle,
              layout: payload.layout,
              pages: payload.pages,
              tasks: payload.tasks,
              blocks: payload.blocks,
              clearAnnotations: payload.clearAnnotations,
            });
            publishUpdate(threadId, doc.revision, "agent", payload.open);
            return {
              exitCode: 0,
              stdout: `${withPendingNotice(
                `Updated scratchpad "${doc.title}" (rev ${doc.revision}, ${doc.blocks.length} block(s)).`,
                doc,
              )}\n`,
            };
          },
        }),
        comment: cliCommand({
          summary: "Add an agent comment on a block or whole document",
          options: {
            thread: {
              type: "string",
              description: "Thread ID (defaults to current thread)",
            },
            block: {
              type: "string",
              default: "__canvas__",
              description: "Block ID (defaults to __canvas__ for whole document)",
            },
            body: {
              type: "string",
              required: true,
              description: "Comment text",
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
            const doc = store.addAnnotation(threadId, {
              blockId: input.options.block,
              body: input.options.body,
              author: "agent",
            });
            publishUpdate(threadId, doc.revision, "agent", false);
            const added = doc.annotations[doc.annotations.length - 1];
            return {
              exitCode: 0,
              stdout: `Added comment ${added.id} on ${input.options.block}.\n`,
            };
          },
        }),
        reply: cliCommand({
          summary: "Reply to an existing scratchpad annotation thread",
          options: {
            thread: {
              type: "string",
              description: "Thread ID (defaults to current thread)",
            },
            id: {
              type: "string",
              required: true,
              description: "Annotation ID to reply to",
            },
            body: {
              type: "string",
              required: true,
              description: "Reply text",
            },
            resolve: {
              type: "boolean",
              description: "Also mark the annotation thread resolved",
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
            const doc = input.options.resolve
              ? store.resolveAnnotation(
                  threadId,
                  input.options.id,
                  true,
                  true,
                  input.options.body,
                )
              : store.replyToAnnotation(threadId, input.options.id, {
                  body: input.options.body,
                  author: "agent",
                });
            publishUpdate(threadId, doc.revision, "agent", false);
            return {
              exitCode: 0,
              stdout: `Replied to ${input.options.id}${input.options.resolve ? " (resolved)" : ""}.\n`,
            };
          },
        }),
      },
    }),
  );
}
