import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import {
  ScratchpadDocumentSchema,
  type AnnotationAnchor,
  type ChecklistStatus,
  type ScratchpadAnnotation,
  type ScratchpadBlock,
  type ScratchpadDocument,
} from "./schema.ts";

export const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS scratchpad_docs (
    thread_id TEXT PRIMARY KEY,
    doc_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
];

export interface SetDocInput {
  title?: string;
  subtitle?: string;
  layout?: string | null;
  blocks: ScratchpadBlock[];
  clearAnnotations?: boolean;
}

export interface UpsertBlockInput {
  block: ScratchpadBlock;
  title?: string;
  subtitle?: string;
  position?: "start" | "end";
  afterBlockId?: string;
}

export class ScratchpadStore {
  private readonly db: Database.Database;
  constructor(db: Database.Database) {
    this.db = db;
  }

  get(threadId: string): ScratchpadDocument | null {
    const row = this.db
      .prepare("SELECT doc_json FROM scratchpad_docs WHERE thread_id = ?")
      .get(threadId) as { doc_json: string } | undefined;
    if (!row) return null;
    try {
      const parsed = ScratchpadDocumentSchema.safeParse(JSON.parse(row.doc_json));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  private save(doc: ScratchpadDocument): ScratchpadDocument {
    const validated = ScratchpadDocumentSchema.parse(doc);
    // Strip explicit undefined properties so BB's strict JSON RPC validator never rejects the return value
    const json = JSON.stringify(validated);
    this.db
      .prepare(
        `INSERT INTO scratchpad_docs (thread_id, doc_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(thread_id) DO UPDATE SET
           doc_json = excluded.doc_json,
           updated_at = excluded.updated_at`,
      )
      .run(validated.threadId, json, validated.updatedAt);
    return JSON.parse(json) as ScratchpadDocument;
  }

  delete(threadId: string): boolean {
    const res = this.db
      .prepare("DELETE FROM scratchpad_docs WHERE thread_id = ?")
      .run(threadId);
    return res.changes > 0;
  }

  setDoc(threadId: string, input: SetDocInput): ScratchpadDocument {
    const existing = this.get(threadId);
    const now = new Date().toISOString();
    const revision = (existing?.revision ?? 0) + 1;

    // Preserve annotations unless explicitly cleared
    const annotations = input.clearAnnotations
      ? []
      : existing?.annotations ?? [];

    const nextLayout =
      input.layout === null
        ? undefined
        : input.layout !== undefined
          ? input.layout
          : existing?.layout;

    return this.save({
      threadId,
      title: input.title ?? existing?.title ?? "Scratchpad",
      subtitle:
        input.subtitle !== undefined ? input.subtitle : existing?.subtitle,
      ...(nextLayout !== undefined ? { layout: nextLayout } : {}),
      blocks: input.blocks,
      annotations,
      revision,
      updatedAt: now,
      lastAgentReadRevision: revision,
      userMutatedSinceAgentRead: false,
    });
  }

  upsertBlock(threadId: string, input: UpsertBlockInput): ScratchpadDocument {
    const existing = this.get(threadId);
    const now = new Date().toISOString();
    const blocks = existing ? [...existing.blocks] : [];
    const idx = blocks.findIndex((b) => b.id === input.block.id);

    if (idx >= 0) {
      blocks[idx] = input.block;
    } else if (input.afterBlockId) {
      const afterIdx = blocks.findIndex((b) => b.id === input.afterBlockId);
      if (afterIdx >= 0) {
        blocks.splice(afterIdx + 1, 0, input.block);
      } else {
        blocks.push(input.block);
      }
    } else if (input.position === "start") {
      blocks.unshift(input.block);
    } else {
      blocks.push(input.block);
    }

    const revision = (existing?.revision ?? 0) + 1;
    return this.save({
      threadId,
      title: input.title ?? existing?.title ?? "Scratchpad",
      subtitle:
        input.subtitle !== undefined ? input.subtitle : existing?.subtitle,
      ...(existing?.layout !== undefined ? { layout: existing.layout } : {}),
      blocks,
      annotations: existing?.annotations ?? [],
      revision,
      updatedAt: now,
      lastAgentReadRevision: revision,
      userMutatedSinceAgentRead: false,
    });
  }

  removeBlock(threadId: string, blockId: string): ScratchpadDocument | null {
    const existing = this.get(threadId);
    if (!existing) return null;
    const blocks = existing.blocks.filter((b) => b.id !== blockId);
    const revision = existing.revision + 1;
    return this.save({
      ...existing,
      blocks,
      revision,
      updatedAt: new Date().toISOString(),
      lastAgentReadRevision: revision,
      userMutatedSinceAgentRead: false,
    });
  }

  toggleChecklistItem(
    threadId: string,
    blockId: string,
    itemId: string,
    status: ChecklistStatus,
  ): ScratchpadDocument {
    const existing = this.get(threadId);
    if (!existing) throw new Error("Scratchpad not found for thread");

    let found = false;
    const blocks = existing.blocks.map((block) => {
      if (block.id !== blockId || block.type !== "checklist") return block;
      return {
        ...block,
        items: block.items.map((item) => {
          if (item.id !== itemId) return item;
          found = true;
          return { ...item, status };
        }),
      };
    });

    if (!found) {
      throw new Error(`Checklist item "${itemId}" not found in block "${blockId}"`);
    }

    return this.save({
      ...existing,
      blocks,
      revision: existing.revision + 1,
      updatedAt: new Date().toISOString(),
      userMutatedSinceAgentRead: true,
    });
  }

  updateDecision(
    threadId: string,
    blockId: string,
    patch: {
      weights?: Record<string, number>;
      selectedOptionId?: string | null;
    },
  ): ScratchpadDocument {
    const existing = this.get(threadId);
    if (!existing) throw new Error("Scratchpad not found for thread");

    let found = false;
    const blocks = existing.blocks.map((block) => {
      if (block.id !== blockId || block.type !== "decision") return block;
      found = true;
      const criteria = patch.weights
        ? block.criteria.map((c) => {
            const next = patch.weights?.[c.id];
            if (typeof next !== "number" || !Number.isFinite(next)) return c;
            return { ...c, weight: Math.max(0, Math.min(10, next)) };
          })
        : block.criteria;
      const nextBlock = { ...block, criteria };
      if (patch.selectedOptionId !== undefined) {
        nextBlock.selectedOptionId = patch.selectedOptionId;
      }
      return nextBlock;
    });

    if (!found) {
      throw new Error(`Decision block "${blockId}" not found`);
    }

    return this.save({
      ...existing,
      blocks,
      revision: existing.revision + 1,
      updatedAt: new Date().toISOString(),
      userMutatedSinceAgentRead: true,
    });
  }

  updateHtmlState(
    threadId: string,
    blockId: string,
    state: Record<string, unknown>,
  ): ScratchpadDocument {
    const existing = this.get(threadId);
    if (!existing) throw new Error("Scratchpad not found for thread");

    let found = false;
    const blocks = existing.blocks.map((block) => {
      if (block.id !== blockId || block.type !== "html") return block;
      found = true;
      return {
        ...block,
        state: { ...(block.state ?? {}), ...state },
      };
    });

    if (!found) {
      throw new Error(`HTML block "${blockId}" not found`);
    }

    return this.save({
      ...existing,
      blocks,
      revision: existing.revision + 1,
      updatedAt: new Date().toISOString(),
      userMutatedSinceAgentRead: true,
    });
  }

  addAnnotation(
    threadId: string,
    input: {
      blockId: string;
      anchor?: AnnotationAnchor;
      body: string;
      images?: string[];
      author?: "user" | "agent";
    },
  ): ScratchpadDocument {
    const existing = this.get(threadId);
    if (!existing) throw new Error("Scratchpad not found for thread");

    const annotation: ScratchpadAnnotation = {
      id: `note_${randomUUID().slice(0, 8)}`,
      blockId: input.blockId,
      anchor: input.anchor,
      body: input.body.trim(),
      ...(input.images && input.images.length > 0 ? { images: input.images } : {}),
      author: input.author ?? "user",
      resolved: false,
      createdAt: new Date().toISOString(),
    };

    return this.save({
      ...existing,
      annotations: [...existing.annotations, annotation],
      revision: existing.revision + 1,
      updatedAt: new Date().toISOString(),
      userMutatedSinceAgentRead:
        input.author === "agent" ? existing.userMutatedSinceAgentRead : true,
    });
  }

  resolveAnnotation(
    threadId: string,
    annotationId: string,
    resolved: boolean,
    byAgent = false,
  ): ScratchpadDocument {
    const existing = this.get(threadId);
    if (!existing) throw new Error("Scratchpad not found for thread");

    let found = false;
    const annotations = existing.annotations.map((a) => {
      if (a.id !== annotationId) return a;
      found = true;
      return { ...a, resolved };
    });

    if (!found) {
      throw new Error(`Annotation "${annotationId}" not found`);
    }

    const revision = existing.revision + 1;
    return this.save({
      ...existing,
      annotations,
      revision,
      updatedAt: new Date().toISOString(),
      ...(byAgent ? { lastAgentReadRevision: revision } : {}),
    });
  }

  deleteAnnotation(threadId: string, annotationId: string): ScratchpadDocument {
    const existing = this.get(threadId);
    if (!existing) throw new Error("Scratchpad not found for thread");

    const annotations = existing.annotations.filter((a) => a.id !== annotationId);
    return this.save({
      ...existing,
      annotations,
      revision: existing.revision + 1,
      updatedAt: new Date().toISOString(),
    });
  }

  markAgentRead(threadId: string): ScratchpadDocument | null {
    const existing = this.get(threadId);
    if (!existing) return null;
    if (
      existing.lastAgentReadRevision === existing.revision &&
      !existing.userMutatedSinceAgentRead
    ) {
      return existing;
    }
    return this.save({
      ...existing,
      lastAgentReadRevision: existing.revision,
      userMutatedSinceAgentRead: false,
    });
  }

  getAmbientHint(threadId: string): string | null {
    const doc = this.get(threadId);
    if (!doc) return null;
    const unresolvedUser = doc.annotations.filter(
      (a) => !a.resolved && a.author === "user",
    ).length;
    const hasUserEdits = doc.userMutatedSinceAgentRead;
    if (unresolvedUser === 0 && !hasUserEdits) return null;

    const parts: string[] = [];
    if (unresolvedUser > 0) {
      parts.push(
        `${unresolvedUser} unresolved user annotation${unresolvedUser === 1 ? "" : "s"}`,
      );
    }
    if (hasUserEdits) {
      parts.push("user edits since your last read");
    }
    return `Scratchpad ${JSON.stringify(doc.title)} has ${parts.join(" and ")}. Call scratchpad_read to inspect them.`;
  }
}
