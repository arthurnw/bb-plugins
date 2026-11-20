// `bb bots spawn`: pure helpers for starting a worker thread of an initiative bot.
import { BOTS_PLUGIN_ID, isInitiative, withBotMention, type Bot } from "@arthurnw/bb-shared/bots";
import type { BbPluginApi } from "@get-bb/plugin-sdk";

type ThreadSpawnArgs = Parameters<BbPluginApi["sdk"]["threads"]["spawn"]>[0];

export type BotLookup = { ok: true; bot: Bot } | { ok: false; message: string };

const names = (bots: readonly Bot[]) => bots.map((bot) => `${bot.name} (${bot.id})`).join(", ");

/**
 * The initiative bot a user named: an id, or a name compared case-insensitively.
 * Persona bots (no coordinator) are now Launcher Starters and never bind a thread,
 * so they are refused with a pointer instead of spawning an unbound thread.
 */
export function findSpawnableBot(bots: readonly Bot[], query: string): BotLookup {
  const wanted = query.trim().toLowerCase();
  const initiatives = bots.filter(isInitiative);
  const available = initiatives.length > 0 ? `Available bots: ${names(initiatives)}.` : "There are no initiative bots.";
  const matches = (list: readonly Bot[]) => {
    const byId = list.filter((bot) => bot.id.toLowerCase() === wanted);
    return byId.length > 0 ? byId : list.filter((bot) => bot.name.trim().toLowerCase() === wanted);
  };
  const found = matches(initiatives);
  if (found.length === 1) return { ok: true, bot: found[0]! };
  if (found.length > 1) return { ok: false, message: `"${query}" matches more than one bot: ${names(found)}. Pass the id.` };
  const persona = matches(bots)[0];
  if (persona) return { ok: false, message: `"${persona.name}" is a saved starter, not an initiative bot, so it has no threads to start. ${available}` };
  return { ok: false, message: `No bot named "${query}". ${available}` };
}

export interface SpawnOptions {
  projectId: string;
  prompt: string;
  title?: string;
  /** Reuse this environment; otherwise a new managed worktree is made. */
  environmentId?: string;
  baseBranch?: string;
  parentThreadId?: string;
  hidden?: boolean;
}

/**
 * The spawn request for a worker of `bot`. The bot's mention rides in an
 * agent-only block so the dispatch hook binds the thread and the bot's worker
 * instructions apply, without changing the visible prompt. The parent defaults
 * to the coordinator, as for workers the coordinator starts.
 */
export function workerSpawnArgs(bot: Bot, options: SpawnOptions): ThreadSpawnArgs {
  const model = bot.workerModel;
  const parentThreadId = options.parentThreadId ?? bot.coordinatorThreadId ?? undefined;
  return {
    projectId: options.projectId,
    input: [
      { type: "text", text: options.prompt, mentions: [] },
      ...withBotMention([{ type: "text" as const, text: "", mentions: [], visibility: "agent-only" as const }], bot, BOTS_PLUGIN_ID),
    ],
    environment: options.environmentId
      ? { type: "reuse", environmentId: options.environmentId }
      : { type: "host", workspace: { type: "managed-worktree", baseBranch: options.baseBranch ? { kind: "named", name: options.baseBranch } : { kind: "default" } } },
    ...(options.title ? { title: options.title } : {}),
    ...(parentThreadId ? { parentThreadId } : {}),
    ...(options.hidden ? { visibility: "hidden" as const } : {}),
    ...(model ? { providerId: model.providerId, model: model.model, reasoningLevel: model.reasoningLevel, serviceTier: model.serviceTier,
      executionInputSources: { providerId: "explicit", model: "explicit", reasoningLevel: "explicit", serviceTier: "explicit" } as const } : {}),
  };
}
