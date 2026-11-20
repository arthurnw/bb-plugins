import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { MIGRATIONS } from "./bot-store.ts";
import { registerBots, spawnContract } from "./bots-server.ts";

type Dispatch = (ctx: { thread: Record<string, unknown>; input: { blocks: unknown[] }; requestedExecution?: { providerId: string; permissionMode: string | null } }) => { action: string; message?: string };

type Configure = (ctx: { thread: { id: string; parentThreadId: string | null; sourceThreadId: string | null }; project: { id: string; name: string } }) => { tools: unknown[]; skills: string[]; instructions?: string };
type Provider = { create(ctx: { inputs: { botId: string }; projectCheckout: { path: string } | null }): Promise<{ status: string; path?: string }> };
type Cli = { run(argv: string[], ctx: { threadId?: string }): Promise<{ exitCode: number; stdout?: string; stderr?: string }> };

function fakeBb() {
  const dir = mkdtempSync(join(tmpdir(), "bots-test-"));
  const db = Object.assign(new DatabaseSync(":memory:"), { name: join(dir, "data.db") });
  let dispatch: Dispatch | undefined;
  let configure: Configure | undefined;
  let provider: Provider | undefined;
  let cli: Cli | undefined;
  const events = new Map<string, (payload: { thread: { id: string } }) => unknown>();
  const spawned: Record<string, unknown>[] = [];
  const updated: Record<string, unknown>[] = [];
  const threads = new Map<string, { id: string; parentThreadId: string | null; sourceThreadId: string | null }>();
  let rpc: Record<string, (input: never) => unknown> = {};
  let mention: { search(): unknown[]; resolve(id: string): { context: string } } | undefined;
  const bb = {
    pluginId: "bots",
    storage: { database: () => db, migrate: (d: DatabaseSync, statements: string[]) => statements.forEach((s) => d.exec(s)), kv: { get: async () => null, set: async () => {} } },
    log: { info() {}, warn() {} },
    events: { on: (name: string, handler: (payload: { thread: { id: string } }) => unknown) => { events.set(name, handler); } },
    realtime: { publish() {} },
    agents: { configure: (handler: Configure) => { configure = handler; }, registerTool() {} },
    experimental_environments: { register: (declaration: Provider) => { provider = declaration; } },
    cli: { register: (registration: { run: unknown }) => { cli = registration as unknown as Cli; } },
    experimental_hooks: { on: (_: string, handler: Dispatch) => { dispatch = handler; } },
    ui: { registerMentionProvider: (provider: typeof mention) => { mention = provider; } },
    rpc: { register: (_: unknown, handlers: typeof rpc) => { rpc = { ...rpc, ...handlers }; } },
    sdk: { projects: { get: async () => ({ sources: [{ type: "local_path", hostId: "host_1", isDefault: true, path: "/repo" }] }) }, threads: {
      get: async ({ threadId }: { threadId: string }) => threads.get(threadId) ?? ({ id: threadId, parentThreadId: null, sourceThreadId: null }),
      spawn: async (request: Record<string, unknown>) => {
        spawned.push(request);
        const id = `thr_${spawned.length}`;
        // bb runs the dispatch hook before the session starts.
        dispatch!({ thread: { id, status: "pending", originPluginId: "bots", parentThreadId: null, sourceThreadId: null }, input: { blocks: request.input as unknown[] },
          requestedExecution: { providerId: String(request.providerId ?? "claude-code"), permissionMode: (request.permissionMode as string | undefined) ?? null } });
        return { id };
      },
      update: async (request: Record<string, unknown>) => { updated.push(request); },
    } },
  } as unknown as BbPluginApi;
  assert.equal(MIGRATIONS.length > 0, true);
  const store = registerBots(bb);
  return { store, dispatch: dispatch!, rpc, mention: mention!, configure: configure!, provider: provider!, cli: cli!, events, spawned, updated, threads, dir };
}

const base = { name: "", emoji: "", instructions: "", starterPrompt: "", model: null, permissionMode: null, environment: null, projectId: "proj_1", avatarCorner: "top-right", workerModel: null };
const request = (text: string) => ({ projectId: "proj_1", origin: "plugin", providerId: "codex", model: "gpt", reasoningLevel: "medium", input: [{ type: "text", text, mentions: [] }], environment: { type: "project-default" } });

const pill = (pluginId: string, botId: string) => ({ type: "text", text: "@B go", mentions: [{ start: 0, end: 2, resource: { kind: "plugin", pluginId, itemId: `bot:${botId}` } }] });
const thread = (id: string, originPluginId: string) => ({ id, status: "pending", originPluginId, parentThreadId: null, sourceThreadId: null });

test("a first message with an initiative bot's pill binds the thread; a persona bot's does not", async () => {
  const { store, dispatch, rpc, configure } = fakeBb();
  const persona = store.save(undefined, { name: "P", emoji: "", instructions: "Be P.", starterPrompt: "", model: null, permissionMode: null, environment: null, projectId: null, avatarCorner: "top-right", workerModel: null });
  const bot = store.save(undefined, { name: "B", emoji: "", instructions: "", starterPrompt: "", model: null, permissionMode: null, environment: null, projectId: null, avatarCorner: "top-right", workerModel: null });
  store.setCoordinator(bot.id, "coord", "/ws/b");
  dispatch({ thread: thread("t1", "launcher"), input: { blocks: [pill("bots", bot.id)] } });
  dispatch({ thread: thread("t2", "launcher"), input: { blocks: [pill("launcher", bot.id)] } });
  dispatch({ thread: thread("t3", "someone-else"), input: { blocks: [{ type: "text", text: "plain", mentions: [] }] } });
  dispatch({ thread: thread("t4", "launcher"), input: { blocks: [pill("bots", persona.id)] } });
  assert.deepEqual(store.threadBots(), { t1: bot.id, t2: bot.id });
  // An old persona binding gives no instructions.
  store.bind("old", persona.id, "mention");
  assert.equal(configure({ thread: { id: "old", parentThreadId: null, sourceThreadId: null } } as never).instructions, undefined);
  assert.deepEqual((await (rpc.listBots!({} as never) as Promise<{ bots: { id: string }[] }>)).bots.map((item) => item.id), [bot.id]);
  assert.deepEqual((await (rpc.listPersonaBots!({} as never) as Promise<{ bots: { id: string }[] }>)).bots.map((item) => item.id), [persona.id]);
});

test("No bot from a trusted origin detaches; from another plugin it does not", () => {
  const { store, dispatch } = fakeBb();
  const marker = { type: "text", text: "The user started this thread without a bot.", mentions: [], visibility: "agent-only" };
  dispatch({ thread: thread("a", "launcher"), input: { blocks: [marker] } });
  dispatch({ thread: thread("b", "elsewhere"), input: { blocks: [marker] } });
  assert.equal(store.detached("a"), true);
  assert.equal(store.detached("b"), false);
});

test("the mention provider lists nothing but still explains pills", () => {
  const { store, mention } = fakeBb();
  const bot = store.save(undefined, { name: "B", emoji: "", instructions: "", starterPrompt: "", model: null, permissionMode: null, environment: null, projectId: null, avatarCorner: "top-right", workerModel: null });
  assert.deepEqual(mention.search(), []);
  assert.match(mention.resolve(bot.id).context, /"B" bot/);
});

test("getBot returns the bot or null", () => {
  const { store, rpc } = fakeBb();
  const bot = store.save(undefined, { name: "B", emoji: "", instructions: "", starterPrompt: "", model: null, permissionMode: null, environment: null, projectId: null, avatarCorner: "top-right", workerModel: null });
  assert.equal((rpc.getBot!({ botId: bot.id } as never) as { bot: { id: string } }).bot.id, bot.id);
  assert.deepEqual(rpc.getBot!({ botId: "nope" } as never), { bot: null });
});

test("createInitiative starts a coordinator in the bot workspace and roles follow the tree", async () => {
  const { store, rpc, configure, provider, cli, spawned, threads, dispatch } = fakeBb();
  const model = { providerId: "claude-code", model: "opus", reasoningLevel: "high", serviceTier: "default" };
  const result = await (rpc.createInitiative!({ request: request("Ship initiative bots\nmore detail"), bot: { ...base, model } } as never) as Promise<{ threadId: string; botId: string }>);
  const bot = store.get(result.botId)!;
  assert.equal(bot.name, "Ship Initiative Bots");
  assert.equal(bot.coordinatorThreadId, result.threadId);
  assert.deepEqual(spawned[0]!.environment, { type: "provider", environmentProviderId: "bots-workspace", inputs: { botId: bot.id }, machine: { type: "existing", hostId: "host_1" } });
  assert.equal(spawned[0]!.model, "opus");

  const made = await provider.create({ inputs: { botId: bot.id }, projectCheckout: { path: "/repo" } });
  assert.equal(made.path, bot.workspacePath);
  assert.match(made.path!, /\/workspaces\/ship-initiative-bots-[a-z0-9]{4}$/);
  assert.equal(existsSync(made.path!), true);

  const coordinator = configure({ thread: { id: result.threadId, parentThreadId: null, sourceThreadId: null }, project: { id: "proj_1", name: "bb-plugins" } });
  assert.deepEqual(coordinator.skills, ["bot-coordinator"]);
  assert.match(coordinator.instructions!, /tracker\.md/);
  assert.match(coordinator.instructions!, /checkout at `\/repo`/);
  assert.ok(coordinator.instructions!.length <= 4096);

  // A worker spawned with --parent-self inherits the bot.
  threads.set("w1", { id: "w1", parentThreadId: result.threadId, sourceThreadId: null });
  dispatch({ thread: { id: "w1", status: "pending", originPluginId: null, parentThreadId: result.threadId, sourceThreadId: null }, input: { blocks: [{ type: "text", text: "do it", mentions: [] }] } });
  const worker = configure({ thread: { id: "w1", parentThreadId: result.threadId, sourceThreadId: null }, project: { id: "proj_1", name: "bb-plugins" } });
  assert.deepEqual(worker.skills, []);
  assert.match(worker.instructions!, /worker/);

  const role = (threadId: string) => cli.run(["role", threadId], {}).then((r) => JSON.parse(r.stdout!));
  assert.deepEqual(await role(result.threadId), { threadId: result.threadId, role: "coordinator", coordinator: true, botId: bot.id, botName: bot.name, workspace: bot.workspacePath });
  assert.equal((await role("w1")).role, "worker");
  assert.equal((await role("stranger")).role, "none");
  assert.equal((await cli.run(["done", "w1"], {})).exitCode, 0);
  assert.deepEqual(store.get(bot.id)!.doneThreads, ["w1"]);
});

test("a Codex coordinator starts in Accept edits and its turns are refused in other modes", async () => {
  const { rpc, spawned, dispatch } = fakeBb();
  const model = { providerId: "codex", model: "gpt-5", reasoningLevel: "high", serviceTier: "default" };
  const result = await (rpc.createInitiative!({ request: request("Ship it"), bot: { ...base, model } } as never) as Promise<{ threadId: string }>);
  assert.equal(spawned[0]!.permissionMode, "accept-edits");
  assert.equal((spawned[0]!.executionInputSources as { permissionMode: string }).permissionMode, "explicit");
  const send = (providerId: string, permissionMode: string | null) => dispatch({ thread: { id: result.threadId, status: "idle", originPluginId: "bots", parentThreadId: null, sourceThreadId: null },
    input: { blocks: [{ type: "text", text: "go", mentions: [] }] }, requestedExecution: { providerId, permissionMode } });
  assert.equal(send("codex", "auto").action, "reject");
  assert.match(send("codex", "full").message ?? "", /Accept edits/);
  assert.equal(send("codex", "accept-edits").action, "proceed");
  assert.equal(send("claude-code", "full").action, "proceed");
});

test("createInitiative promotes an existing thread under the coordinator", async () => {
  const { store, rpc, updated } = fakeBb();
  const result = await (rpc.createInitiative!({ request: request("Take over @thread:thr_old"), bot: base, promoteThreadId: "thr_old" } as never) as Promise<{ threadId: string; botId: string }>);
  assert.equal(store.binding("thr_old"), result.botId);
  assert.deepEqual(updated, [{ threadId: "thr_old", parentThreadId: result.threadId }]);
});

test("the coordinator thread's title and the bot name follow each other", async () => {
  const { store, cli, rpc, events, updated, spawned } = fakeBb();
  const result = await (rpc.createInitiative!({ request: request("Ship it"), bot: { ...base, name: "Shipper" } } as never) as Promise<{ threadId: string; botId: string }>);
  assert.equal(spawned[0]!.title, "Shipper");
  await cli.run(["rename", "Ship Crew"], { threadId: result.threadId });
  assert.deepEqual(updated.at(-1), { threadId: result.threadId, title: "Ship Crew" });
  // Renaming the thread in bb renames the bot, from the app or after the coordinator's turn.
  await rpc.renameFromTitle!({ threadId: result.threadId, title: "Release Crew" } as never);
  assert.equal(store.get(result.botId)!.name, "Release Crew");
  await events.get("thread.idle")!({ thread: { id: result.threadId, title: "Launch Crew" } } as never);
  assert.equal(store.get(result.botId)!.name, "Launch Crew");
  // A title longer than a name is cut, and the thread gets the cut name.
  await rpc.renameFromTitle!({ threadId: result.threadId, title: "x".repeat(60) } as never);
  assert.equal(store.get(result.botId)!.name, "x".repeat(40));
  assert.deepEqual(updated.at(-1), { threadId: result.threadId, title: "x".repeat(40) });
});

test("createInitiative refuses an empty brief", async () => {
  const { rpc, store } = fakeBb();
  await assert.rejects(rpc.createInitiative!({ request: request("  "), bot: base } as never) as Promise<unknown>, /brief/);
  assert.equal(store.list().length, 0);
});

test("createInitiative input accepts the New bot dialog's unnamed draft", () => {
  const input = spawnContract.createInitiative.input.parse({ request: request("Ship it"), bot: base });
  assert.equal(input.bot.name, "");
  assert.throws(() => spawnContract.createInitiative.input.parse({ request: request("Ship it"), bot: { ...base, name: "x".repeat(200) } }));
});

test("createInitiative runs the coordinator on the composer's machine when it names one", async () => {
  const { rpc, spawned } = fakeBb();
  await (rpc.createInitiative!({ request: { ...request("Ship it"), environment: { type: "host", hostId: "host_2", workspace: { type: "unmanaged", path: null } } }, bot: base } as never) as Promise<unknown>);
  assert.deepEqual((spawned[0]!.environment as { machine: unknown }).machine, { type: "existing", hostId: "host_2" });
});

test("createInitiative keeps the bot pill out of the visible brief", async () => {
  const { rpc, spawned } = fakeBb();
  await (rpc.createInitiative!({ request: request("Ship it"), bot: base } as never) as Promise<unknown>);
  const [brief, kickoff] = spawned[0]!.input as { text: string; mentions: unknown[]; visibility?: string }[];
  assert.equal(brief!.text, "Ship it");
  assert.deepEqual(brief!.mentions, []);
  assert.equal(kickoff!.visibility, "agent-only");
  assert.equal(kickoff!.mentions.length, 1);
});

test("createInitiative takes the coordinator model from the composer and workers default to it", async () => {
  const { store, rpc, spawned } = fakeBb();
  const result = await (rpc.createInitiative!({ request: request("Ship it"), bot: base } as never) as Promise<{ botId: string }>);
  const composer = { providerId: "codex", model: "gpt", reasoningLevel: "medium", serviceTier: "default" };
  const bot = store.get(result.botId)!;
  assert.deepEqual(bot.model, composer);
  assert.deepEqual(bot.workerModel, composer);
  assert.equal(spawned[0]!.model, "gpt");
  const worker = { providerId: "claude-code", model: "sonnet", reasoningLevel: "low", serviceTier: "default" };
  const second = await (rpc.createInitiative!({ request: request("Ship more"), bot: { ...base, workerModel: worker } } as never) as Promise<{ botId: string }>);
  assert.deepEqual(store.get(second.botId)!.workerModel, worker);
});

test("a coordinator names its placeholder-named bot with bb bots rename", async () => {
  const { store, rpc, cli, spawned } = fakeBb();
  const auto = await (rpc.createInitiative!({ request: request("this is a test of the bot workflow"), bot: base } as never) as Promise<{ threadId: string; botId: string }>);
  const kickoff = (spawned[0]!.input as { text: string }[]).at(-1)!.text;
  assert.match(kickoff, /"Test Bot Workflow" is a placeholder/);
  assert.equal((await cli.run(["rename", "Workflow Test"], { threadId: auto.threadId })).exitCode, 0);
  assert.equal(store.get(auto.botId)!.name, "Workflow Test");
  const refused = await cli.run(["rename", "X"], { threadId: "thr_other" });
  assert.notEqual(refused.exitCode, 0);
  assert.match(refused.stderr ?? "", /not an initiative bot's coordinator/);

  const named = await (rpc.createInitiative!({ request: request("Ship it"), bot: { ...base, name: "Shipper" } } as never) as Promise<{ botId: string }>);
  assert.equal(store.get(named.botId)!.name, "Shipper");
  assert.doesNotMatch((spawned[1]!.input as { text: string }[]).at(-1)!.text, /placeholder/);
});

test("deleting a coordinator thread deletes its bot", async () => {
  const { store, rpc, events } = fakeBb();
  const result = await (rpc.createInitiative!({ request: request("Ship it"), bot: base } as never) as Promise<{ threadId: string; botId: string }>);
  await events.get("thread.deleted")!({ thread: { id: "thr_unrelated" } });
  assert.ok(store.get(result.botId));
  await events.get("thread.deleted")!({ thread: { id: result.threadId } });
  assert.equal(store.get(result.botId), null);
});

test("bb bots spawn starts a bound worker under the coordinator and prints its id", async () => {
  const { store, cli, spawned } = fakeBb();
  const bot = store.save(undefined, { ...base, avatarCorner: "top-right" as const, name: "Reviewer" });
  store.setCoordinator(bot.id, "coord", "/ws/r");
  const out = await cli.run(["spawn", "--bot", "reviewer", "--prompt", "Review PR 5", "--json"], { threadId: "thr_caller" });
  assert.equal(out.exitCode, 0);
  assert.deepEqual(JSON.parse(out.stdout!), { threadId: "thr_1", botId: bot.id, projectId: "proj_1" });
  assert.equal(spawned[0]!.parentThreadId, "coord");
  assert.equal(store.binding("thr_1"), bot.id);
  const plain = await cli.run(["spawn", "--bot", bot.id, "--prompt", "again", "--parent-self"], { threadId: "thr_caller" });
  assert.equal(plain.stdout, "thr_2\n");
  assert.equal(spawned[1]!.parentThreadId, "thr_caller");
});

test("bb bots spawn refuses unknown bots and empty prompts", async () => {
  const { cli, spawned } = fakeBb();
  const missing = await cli.run(["spawn", "--bot", "ghost", "--prompt", "x"], {});
  assert.notEqual(missing.exitCode, 0);
  assert.match(String(missing.stderr), /No bot named "ghost"/);
  assert.equal(spawned.length, 0);
});
