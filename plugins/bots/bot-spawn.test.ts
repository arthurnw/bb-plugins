import { test } from "node:test";
import assert from "node:assert/strict";
import type { Bot } from "@arthurnw/bb-shared/bots";
import { findSpawnableBot, workerSpawnArgs } from "./bot-spawn.ts";

const bot = (over: Partial<Bot>): Bot => ({
  id: "bot_1", position: 0, name: "Reviewer", emoji: "", instructions: "", starterPrompt: "", model: null, permissionMode: null, environment: null,
  projectId: "proj_1", avatarCorner: "top-right", workerModel: null, avatar: null, avatarAnimation: null, avatarSlot: 3,
  coordinatorThreadId: "thr_coord", workspacePath: "/ws", doneThreads: [], createdAt: 0, updatedAt: 0, ...over,
});

test("finds an initiative bot by id or case-insensitive name", () => {
  const bots = [bot({}), bot({ id: "bot_2", name: "Planner", coordinatorThreadId: "thr_p" })];
  assert.deepEqual(findSpawnableBot(bots, " reviewer "), { ok: true, bot: bots[0] });
  assert.deepEqual(findSpawnableBot(bots, "BOT_2"), { ok: true, bot: bots[1] });
});

test("an unknown name lists the available bots", () => {
  const result = findSpawnableBot([bot({})], "nope");
  assert.equal(result.ok, false);
  assert.match(!result.ok ? result.message : "", /No bot named "nope"\. Available bots: Reviewer \(bot_1\)/);
});

test("a duplicate name is ambiguous, and an id resolves it", () => {
  const bots = [bot({}), bot({ id: "bot_2", coordinatorThreadId: "thr_2" })];
  const result = findSpawnableBot(bots, "Reviewer");
  assert.match(!result.ok ? result.message : "", /more than one bot: Reviewer \(bot_1\), Reviewer \(bot_2\)/);
  assert.equal(findSpawnableBot(bots, "bot_2").ok, true);
});

test("a persona bot is refused with an explanation", () => {
  const result = findSpawnableBot([bot({ id: "p", name: "Starter", coordinatorThreadId: null }), bot({})], "starter");
  assert.match(!result.ok ? result.message : "", /saved starter.*Available bots: Reviewer/);
});

test("worker args mention the bot in a hidden block and parent to the coordinator", () => {
  const args = workerSpawnArgs(bot({}), { projectId: "proj_1", prompt: "Review PR 5" });
  const input = args.input as { text: string; visibility?: string; mentions: { resource: { itemId: string } }[] }[];
  assert.equal(input[0]!.text, "Review PR 5");
  assert.equal(input[1]!.visibility, "agent-only");
  assert.equal(input[1]!.mentions[0]!.resource.itemId, "bot:bot_1");
  assert.equal(args.parentThreadId, "thr_coord");
  assert.deepEqual(args.environment, { type: "host", workspace: { type: "managed-worktree", baseBranch: { kind: "default" } } });
  assert.equal("providerId" in args, false);
});

test("worker model, environment, parent, and visibility options apply", () => {
  const workerModel = { providerId: "codex", model: "gpt-5", reasoningLevel: "high", serviceTier: "default" };
  const args = workerSpawnArgs(bot({ workerModel }), { projectId: "p", prompt: "x", environmentId: "env_1", parentThreadId: "thr_9", hidden: true, title: "T" });
  assert.deepEqual(args.environment, { type: "reuse", environmentId: "env_1" });
  assert.equal(args.parentThreadId, "thr_9");
  assert.equal(args.visibility, "hidden");
  assert.equal(args.title, "T");
  assert.equal(args.providerId, "codex");
  assert.equal(args.model, "gpt-5");
  assert.equal(args.executionInputSources?.model, "explicit");
  const branch = workerSpawnArgs(bot({}), { projectId: "p", prompt: "x", baseBranch: "dev" });
  assert.deepEqual(branch.environment, { type: "host", workspace: { type: "managed-worktree", baseBranch: { kind: "named", name: "dev" } } });
});
