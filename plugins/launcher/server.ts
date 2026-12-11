// Quick Compose RPC adapted from Sawyer Hood’s Quick Compose; see THIRD_PARTY_LICENSES.md.
import { defineRpcContract, type BbPluginApi, type NewThreadRequest } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { hostContract, refChoicesSchema } from "./contract.ts";
import { EXISTING_PROVIDER_ID, existingInputsSchema, parseRef, resolvedSchema, reviewPrompt, type ExistingInputs, type Resolved } from "./existing-branch.ts";
import type { ModelPreset, ModelSelection } from "@arthurnw/bb-shared/selection";
import { autoBranchName, inputsSchema, PROVIDER_ID, type NamedWorktreeInputs } from "./named-worktree.ts";
import { DEFAULT_ROOT, worktreeRootSchema } from "./worktree-root.ts";
import { resolveDefaultPresets, type Catalog, type CatalogModel } from "./default-presets.ts";
import { modelKey } from "@arthurnw/bb-shared/selection";
import { modelStateSchema, presetsSchema, savedModelStateSchema, selectionSchema } from "@arthurnw/bb-shared/selection/schema";
import { BOTS_PLUGIN_ID } from "@arthurnw/bb-shared/bots";
import { botsRpcContract } from "@arthurnw/bb-shared/bots/schema";
import { importPersonaBots, STARTER_METADATA_KEY, starterIdIn, starterInstructions, type Starter } from "./starters.ts";
import { startersSchema } from "./starters-schema.ts";

export const quickComposeRpcContract = defineRpcContract({
  // Forwarded unchanged; `threads.spawn` validates the request.
  createThread: {
    input: z.object({ request: z.custom<NewThreadRequest>(),
      placement: z.object({ sectionId: z.string().nullable(), pinned: z.boolean() }).optional(),
      // The Starter the user picked; its instructions apply to this thread only.
      starterId: z.string().min(1).optional() }),
    output: z.object({ threadId: z.string() }),
  },
  // A fork keeps the source's provider and model, so only these request fields apply.
  forkThread: {
    input: z.object({ sourceThreadId: z.string().min(1), sourceSeqEnd: z.number().int().nonnegative().optional(),
      request: z.custom<NewThreadRequest>() }),
    output: z.object({ threadId: z.string() }),
  },
  // Candidates and the chip for the "Existing branch / PR" picker; `hostId` picks the project's source on that machine.
  existingRefs: { input: z.object({ projectId: z.string().min(1), hostId: z.string().min(1) }), output: refChoicesSchema },
  resolveExisting: { input: z.object({ projectId: z.string().min(1), hostId: z.string().min(1), ref: z.string() }),
    output: z.object({ resolved: resolvedSchema.nullable(), error: z.string().nullable() }) },
  getModelState: { input: z.object({}), output: modelStateSchema },
  restoreDefaultPresets: { input: z.object({}), output: modelStateSchema },
  savePresets: { input: z.object({ presets: presetsSchema }), output: modelStateSchema },
  setSelection: { input: z.object({ selection: selectionSchema }), output: modelStateSchema },
  listStarters: { input: z.object({}), output: z.object({ starters: startersSchema }) },
  /** Replaces the whole list; its order is the picker's. */
  saveStarters: { input: z.object({ starters: startersSchema }), output: z.object({ starters: startersSchema }) },
});

const TIMEOUT_MS = 900_000;
const MODEL_STATE_KEY = "model-state.v1";
const STARTERS_KEY = "starters.v1";
const reviewKey = (threadId: string) => `pending-review.v1:${threadId}`;
const pendingReviewSchema = z.object({ branch: z.string(), base: z.string(), pr: resolvedSchema.shape.pr });

export default async function plugin(bb: BbPluginApi) {
  // Starter presets come from the live catalog so every row can run on this
  // machine. A provider whose catalog fails to load contributes nothing.
  async function loadCatalog(): Promise<Catalog> {
    const providers = await bb.sdk.providers.list();
    const entries = await Promise.all(providers.filter((provider) => provider.available)
      .map(async (provider): Promise<[string, readonly CatalogModel[]]> => {
        try {
          const result = await bb.sdk.providers.models({ providerId: provider.id });
          return [provider.id, result.modelLoadError ? [] : result.models];
        } catch (error) {
          bb.log.warn(`catalog for ${provider.id} unavailable: ${error instanceof Error ? error.message : String(error)}`);
          return [provider.id, []];
        }
      }));
    return new Map(entries);
  }
  // The catalog only supplies starter presets and display names, so a few
  // minutes of staleness is fine and keeps each overlay open cheap.
  const CATALOG_TTL_MS = 5 * 60_000;
  let catalogCache: { at: number; catalog: Catalog } | null = null;
  let catalogInFlight: Promise<Catalog> | null = null;
  function refreshCatalog(): Promise<Catalog> {
    if (catalogInFlight) return catalogInFlight;
    const pending = loadCatalog().then((loaded) => {
      if ([...loaded.values()].some((models) => models.length > 0)) catalogCache = { at: Date.now(), catalog: loaded };
      return loaded;
    }).finally(() => {
      if (catalogInFlight === pending) catalogInFlight = null;
    });
    catalogInFlight = pending;
    return pending;
  }
  async function catalog(): Promise<Catalog> {
    if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) return catalogCache.catalog;
    return refreshCatalog();
  }
  // Display names never block an RPC on slow provider catalog fetches: return
  // cached names immediately and refresh in the background when cold or stale.
  function cachedCatalog(): Catalog {
    if (!catalogCache || Date.now() - catalogCache.at >= CATALOG_TTL_MS) {
      void refreshCatalog().catch(() => {});
    }
    return catalogCache?.catalog ?? new Map();
  }
  function withNames(state: { presets: ModelPreset[]; selection: ModelSelection | null }) {
    const names: Record<string, string> = {};
    for (const [providerId, models] of cachedCatalog()) {
      for (const model of models) if (model.displayName) names[modelKey({ providerId, model: model.id })] = model.displayName;
    }
    return { ...state, names };
  }
  // Model state and starters are independent; serialize each separately so
  // starter imports never block model reads or writes.
  const createQueue = () => {
    let queue: Promise<unknown> = Promise.resolve();
    return <T,>(operation: () => Promise<T>): Promise<T> => {
      const result = queue.then(operation);
      queue = result.catch(() => {});
      return result;
    };
  };
  const exclusiveModel = createQueue();
  const exclusiveStarters = createQueue();
  async function readModelState() {
    const saved = await bb.storage.kv.get(MODEL_STATE_KEY);
    if (saved != null) return savedModelStateSchema.parse(saved);
    const presets = resolveDefaultPresets(await catalog());
    // An empty result (no catalog yet) is not saved, so the next read tries again.
    const state = { presets, selection: null };
    if (presets.length > 0) await bb.storage.kv.set(MODEL_STATE_KEY, state);
    return state;
  }
  async function writeModelState(state: Awaited<ReturnType<typeof readModelState>>) {
    const parsed = savedModelStateSchema.parse(state);
    await bb.storage.kv.set(MODEL_STATE_KEY, parsed);
    return withNames(parsed);
  }

  // Starters, kept in memory because `configure` is synchronous.
  let starters: Starter[] = startersSchema.parse((await bb.storage.kv.get(STARTERS_KEY)) ?? []);
  const writeStarters = async (next: Starter[]) => {
    starters = startersSchema.parse(next);
    await bb.storage.kv.set(STARTERS_KEY, starters);
    return starters;
  };
  // Persona bots from the Bots plugin become Starters, once each.
  const importBots = () => exclusiveStarters(async () => {
    let bots;
    try {
      ({ bots } = await bb.sdk.plugins.callRpc({ pluginId: BOTS_PLUGIN_ID, method: "listPersonaBots", input: {}, outputSchema: botsRpcContract.listPersonaBots.output }));
    } catch { return starters; } // Bots is not installed or not running.
    const next = importPersonaBots(starters, bots, () => crypto.randomUUID());
    if (!next) return starters;
    bb.log.info(`imported ${next.length - starters.length} persona bots as starters`);
    return writeStarters(next);
  });
  // bb.sdk answers once the server listens.
  const firstWarm = setTimeout(() => {
    void importBots().catch((error) => bb.log.warn(`starter import failed: ${String(error)}`));
    void refreshCatalog().catch((error) => bb.log.warn(`catalog warm failed: ${String(error)}`));
  }, 5_000);
  bb.onDispose(() => clearTimeout(firstWarm));

  // A thread's Starter: seeded as plugin metadata by the overlay, or written by
  // the dispatch hook for bb's own composer. Also kept here, in case
  // `configure` runs before the metadata write is visible.
  const threadStarters = new Map<string, string>();
  bb.agents.configure((ctx) => {
    const starterId = starterIdIn(ctx.pluginMetadata) ?? threadStarters.get(ctx.thread.id) ?? null;
    const starter = starterId === null ? undefined : starters.find((item) => item.id === starterId);
    const instructions = starter ? starterInstructions(starter) : null;
    return { tools: [], skills: [], ...(instructions ? { instructions } : {}) };
  });
  bb.experimental_hooks.on("message.dispatch", async (ctx) => {
    const starterId = ctx.thread.status === "pending" && ctx.experimental_submission?.pluginId === bb.pluginId ? starterIdIn(ctx.experimental_submission.data) : null;
    if (starterId === null) return { action: "proceed" };
    threadStarters.set(ctx.thread.id, starterId);
    try { await bb.sdk.threads.updatePluginMetadata({ threadId: ctx.thread.id, set: { [STARTER_METADATA_KEY]: starterId } }); }
    catch (error) { bb.log.warn(`could not record the starter of ${ctx.thread.id}: ${String(error)}`); }
    return { action: "proceed" };
  });

  bb.rpc.register(quickComposeRpcContract, {
    getModelState: () => exclusiveModel(async () => withNames(await readModelState())),
    restoreDefaultPresets: () => exclusiveModel(async () => {
      catalogCache = null;
      const presets = resolveDefaultPresets(await catalog());
      if (presets.length === 0) throw new Error("No default presets are available for this machine's providers.");
      return writeModelState({ ...await readModelState(), presets });
    }),
    savePresets: ({ presets }) => exclusiveModel(async () => writeModelState({ ...await readModelState(), presets })),
    setSelection: ({ selection }) => exclusiveModel(async () => writeModelState({ ...await readModelState(), selection })),
    async existingRefs({ projectId, hostId }) {
      return host.call("listRefs", { sourcePath: await sourcePath(projectId, hostId) }, { hostId });
    },
    async resolveExisting({ projectId, hostId, ref }) {
      if (parseRef(ref).kind === "invalid") return { resolved: null, error: null };
      return host.call("resolveRef", { sourcePath: await sourcePath(projectId, hostId), ref }, { hostId });
    },
    async createThread({ request, placement, starterId }) {
      const thread = await bb.sdk.threads.spawn({ ...request, ...placement, ...(starterId ? { pluginMetadata: { [STARTER_METADATA_KEY]: starterId } } : {}) });
      return { threadId: thread.id };
    },
    listStarters: async () => ({ starters: await importBots() }),
    saveStarters: ({ starters: next }) => exclusiveStarters(async () => ({ starters: await writeStarters(next) })),
    async forkThread({ sourceThreadId, sourceSeqEnd, request }) {
      const thread = await bb.sdk.threads.fork({ sourceThreadId, sourceSeqEnd, input: request.input, environment: request.environment,
        permissionMode: request.permissionMode });
      return { threadId: thread.id };
    },
  });

  const settings = bb.settings.define({
    defaultNamedWorktree: {
      type: "boolean",
      label: "Default to Named worktree",
      description: "Preselect the Named worktree environment in New thread and in the Launcher overlay. You can still change it per thread; a project that is not a Git repository keeps bb's default.",
      default: true,
    },
    worktreeRoot: {
      type: "string",
      label: "Worktree root",
      description: "Where Named worktree checkouts are created, as <root>/<repository>/<branch>. An absolute path or ~/...; applies to new worktrees only. Each machine reads the path on its own filesystem.",
      default: DEFAULT_ROOT,
      experimental_schema: worktreeRootSchema,
    },
  });
  const host = bb.hosts.experimental_client({ contract: hostContract });
  async function sourcePath(projectId: string, hostId: string) {
    const project = await bb.sdk.projects.get({ projectId });
    const sources = project.sources.filter((source) => source.type === "local_path" && source.hostId === hostId);
    const chosen = sources.find((source) => source.isDefault) ?? sources[0];
    if (!chosen) throw new Error("This project has no checkout on that machine.");
    return chosen.path;
  }

  async function provision(context: {
    projectCheckout: { path: string }; host: { id: string }; pathKey: string; signal: AbortSignal;
    experimental_claimPath(path: string): Promise<boolean>; report: { step(message: string): void; log(text: string): void };
  }, inputs: NamedWorktreeInputs, mode: { restore: boolean; autoName: boolean }, step: string) {
    // Read once so `target` and `create` agree even if the setting changes mid-launch.
    const { worktreeRoot } = await settings.get();
    const input = { sourcePath: context.projectCheckout.path, pathKey: context.pathKey, inputs, root: worktreeRoot, ...mode };
    const options = { hostId: context.host.id, signal: context.signal, timeoutMs: TIMEOUT_MS };
    const { path } = await host.call("target", input, options);
    if (!await context.experimental_claimPath(path)) return { status: "failed" as const, message: "Worktree directory is already in use." };
    context.report.step(step);
    const { name, baseBranch, wtSetup } = await host.call("create", input, options);
    if (mode.autoName) context.report.step(`Created branch ${name}`);
    if (wtSetup.status !== "missing") {
      if (wtSetup.output) context.report.log(wtSetup.output);
      context.report.step(wtSetup.status === "done" ? "wt setup finished" : "wt setup failed; the worktree is kept");
    }
    return { status: "created" as const, path, ownsPath: true, mergeBaseBranch: baseBranch };
  }

  async function removeWorktree(context: { hostId: string | null; pathKey: string; signal: AbortSignal; report: { step(message: string): void } }) {
    if (context.hostId === null) return { status: "failed" as const, message: "The worktree machine is unknown." };
    context.report.step("Removing worktree (keeping its branch)");
    try {
      return await host.call("remove", { pathKey: context.pathKey },
        { hostId: context.hostId, signal: context.signal, timeoutMs: TIMEOUT_MS });
    } catch (error) {
      context.signal.throwIfAborted();
      return { status: "failed" as const, message: error instanceof Error ? error.message : String(error) };
    }
  }

  bb.experimental_environments.register({
    id: PROVIDER_ID,
    displayName: "Named worktree",
    description: "Create a Git worktree from a base branch you choose, named by you or from the thread title.",
    icon: "FolderGit",
    requires: { gitCheckout: true },
    inputs: inputsSchema,
    policy: { pathKeys: "per-attempt" },
    async validate(context) {
      const { error } = await host.call("validate", { sourcePath: context.projectCheckout.path, inputs: context.inputs,
        root: (await settings.get()).worktreeRoot },
        { hostId: context.host.id });
      return error === null ? { action: "accept" } : { action: "refuse", message: error };
    },
    async create(context) {
      const { inputs } = context;
      if (inputs.name !== "") {
        return provision(context, inputs, { restore: false, autoName: false }, `Creating branch ${inputs.name} from ${inputs.baseBranch || "the default branch"}`);
      }
      const { generalSettings } = await bb.sdk.system.config();
      const name = autoBranchName(context.suggestedBranchName, context.thread.id, generalSettings.managedBranchPrefix);
      return provision(context, { ...inputs, name }, { restore: false, autoName: true }, `Creating a branch from ${inputs.baseBranch || "the default branch"}`);
    },
    async restore(context) {
      const name = context.previous.environment.branchName;
      if (name === null) return { status: "failed", message: "The removed worktree had no branch to restore." };
      return provision(context, { ...context.inputs, name }, { restore: true, autoName: false }, `Restoring branch ${name}`);
    },
    remove: removeWorktree,
  });

  async function provisionExisting(context: Parameters<typeof provision>[0] & { thread: { id: string } }, inputs: ExistingInputs) {
    const { worktreeRoot } = await settings.get();
    const input = { sourcePath: context.projectCheckout.path, pathKey: context.pathKey, ref: inputs.ref, root: worktreeRoot };
    const options = { hostId: context.host.id, signal: context.signal, timeoutMs: TIMEOUT_MS };
    const { path } = await host.call("existingTarget", input, options);
    if (!await context.experimental_claimPath(path)) return { status: "failed" as const, message: "Worktree directory is already in use." };
    context.report.step(`Checking out ${inputs.ref}`);
    const { name, baseBranch, wtSetup } = await host.call("existingCreate", input, options);
    context.report.step(`Checked out ${name}`);
    if (wtSetup.status !== "missing") {
      if (wtSetup.output) context.report.log(wtSetup.output);
      context.report.step(wtSetup.status === "done" ? "wt setup finished" : "wt setup failed; the worktree is kept");
    }
    if (inputs.review) {
      const { resolved } = await host.call("resolveRef", { sourcePath: input.sourcePath, ref: inputs.ref }, options);
      await bb.storage.kv.set(reviewKey(context.thread.id), { branch: name, base: baseBranch, pr: resolved?.pr ?? null });
    }
    return { status: "created" as const, path, ownsPath: true, mergeBaseBranch: baseBranch };
  }

  bb.experimental_environments.register({
    id: EXISTING_PROVIDER_ID,
    displayName: "Existing branch / PR",
    description: "Check out a remote branch or a GitHub pull request into a worktree, to continue its work or review it.",
    icon: "GitPullRequest",
    requires: { gitCheckout: true },
    inputs: existingInputsSchema,
    policy: { pathKeys: "per-attempt" },
    async validate(context) {
      const { resolved, error } = await host.call("resolveRef", { sourcePath: context.projectCheckout.path, ref: context.inputs.ref },
        { hostId: context.host.id });
      if (resolved === null) return { action: "refuse", message: error ?? "Could not resolve that branch or PR." };
      const busy = resolved.busyAt === null ? null : `Branch "${resolved.branch}" is already checked out at ${resolved.busyAt}.`;
      return busy === null ? { action: "accept" } : { action: "refuse", message: busy };
    },
    create: (context) => provisionExisting(context, context.inputs),
    async restore(context) {
      const name = context.previous.environment.branchName;
      if (name === null) return { status: "failed", message: "The removed worktree had no branch to restore." };
      return provision(context, { name, baseBranch: "" }, { restore: true, autoName: false }, `Restoring branch ${name}`);
    },
    remove: removeWorktree,
  });

  // Review is delivered as a message once the thread starts, because a provider cannot change the thread's prompt.
  bb.events.on("thread.active", async ({ thread }) => {
    const pending = await bb.storage.kv.get(reviewKey(thread.id));
    if (pending == null) return;
    await bb.storage.kv.delete(reviewKey(thread.id));
    const review = pendingReviewSchema.parse(pending);
    try {
      await bb.sdk.threads.send({ threadId: thread.id, mode: "auto", input: [{ type: "text", text: reviewPrompt(review), mentions: [] }] });
    } catch (error) {
      bb.log.warn(`could not send the review prompt to ${thread.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
}
