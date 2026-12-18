import type { BbPluginApi } from "@get-bb/plugin-sdk";
import {
  formatAnnotationsForChat,
  type ScratchpadStore,
} from "@arthurnw/scratchpad-core";

export interface AutoFlushDeps {
  bb: BbPluginApi;
  store: ScratchpadStore;
  publishUpdate: (
    threadId: string,
    revision: number,
    source: "agent" | "user",
    autoOpen?: boolean,
  ) => void;
}

const JOIN_TURN_DELAY_MS = 50;

/**
 * Automatically flushes batched `pendingEdits` into the thread whenever a human
 * user submits a message:
 * - On `start-turn`, waits for `thread.active` before steering so a held/queued
 *   user message is never raced by a timer.
 * - On `join-turn` (thread already active), steers after a short delay so the
 *   user's own message commits first.
 */
export function registerAutoFlush({ bb, store, publishUpdate }: AutoFlushDeps) {
  const pendingStartTurnThreads = new Set<string>();
  const joinTurnTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const flushingThreads = new Set<string>();

  function cancelPending(threadId: string) {
    pendingStartTurnThreads.delete(threadId);
    const timer = joinTurnTimers.get(threadId);
    if (timer) {
      clearTimeout(timer);
      joinTurnTimers.delete(threadId);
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
    if (ctx.initiator === "user" && ctx.originPluginId !== bb.pluginId) {
      const threadId = ctx.thread.id;
      const doc = store.get(threadId);
      if (
        doc &&
        (doc.pendingEdits ?? []).length > 0 &&
        !flushingThreads.has(threadId)
      ) {
        cancelPending(threadId);
        if (ctx.attempt === "join-turn") {
          const timer = setTimeout(() => {
            joinTurnTimers.delete(threadId);
            void flushPendingEditsForTurn(threadId);
          }, JOIN_TURN_DELAY_MS);
          joinTurnTimers.set(threadId, timer);
        } else {
          pendingStartTurnThreads.add(threadId);
        }
      }
    }
    return { action: "proceed" };
  });

  bb.events.on("thread.active", ({ thread }) => {
    if (pendingStartTurnThreads.delete(thread.id)) {
      void flushPendingEditsForTurn(thread.id);
    }
  });

  bb.events.on("message.cancelled", ({ entry }) => {
    pendingStartTurnThreads.delete(entry.threadId);
  });

  bb.events.on("thread.deleted", ({ thread }) => {
    cancelPending(thread.id);
  });

  bb.onDispose(() => {
    pendingStartTurnThreads.clear();
    for (const timer of joinTurnTimers.values()) {
      clearTimeout(timer);
    }
    joinTurnTimers.clear();
  });
}
