import path from "node:path";
import type { BbPluginApi } from "@get-bb/plugin-sdk";

const MAX_SNIPPET_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
};

interface ResolvedRoots {
  hostId?: string;
  workspaceRoot?: string;
  storageRoot?: string;
}

async function resolveThreadRoots(
  bb: BbPluginApi,
  threadId: string,
): Promise<ResolvedRoots> {
  const roots: ResolvedRoots = {};

  try {
    const thread = await bb.sdk.threads.get({ threadId });
    if (thread.environmentId) {
      const env = await bb.sdk.environments.get({
        environmentId: thread.environmentId,
      });
      roots.hostId = env.hostId;
      if (env.path) {
        roots.workspaceRoot = env.path;
      }
    }
  } catch {
    // Thread may have no environment
  }

  try {
    const storage = await bb.sdk.threads.storageLocation({ threadId });
    roots.storageRoot = storage.storageRootPath;
    if (!roots.hostId) {
      roots.hostId = storage.hostId;
    }
  } catch {
    // Storage may not be initialized
  }

  return roots;
}

interface CandidatePath {
  rootPath?: string;
  fullPath: string;
}

function buildCandidates(
  rawPath: string,
  roots: ResolvedRoots,
): CandidatePath[] {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes("\0")) return [];

  const candidates: CandidatePath[] = [];

  // Handle $BB_THREAD_STORAGE/... prefix
  if (
    roots.storageRoot &&
    (trimmed.startsWith("$BB_THREAD_STORAGE/") ||
      trimmed.startsWith("${BB_THREAD_STORAGE}/"))
  ) {
    const rel = trimmed.replace(/^\$\{?BB_THREAD_STORAGE\}?\//, "");
    const resolved = path.posix.resolve(roots.storageRoot, rel);
    candidates.push({ rootPath: roots.storageRoot, fullPath: resolved });
    return candidates;
  }

  if (path.isAbsolute(trimmed)) {
    // Prefer rooted reads when inside the thread workspace, storage, or /tmp
    if (roots.workspaceRoot && isWithin(trimmed, roots.workspaceRoot)) {
      candidates.push({ rootPath: roots.workspaceRoot, fullPath: trimmed });
    }
    if (roots.storageRoot && isWithin(trimmed, roots.storageRoot)) {
      candidates.push({ rootPath: roots.storageRoot, fullPath: trimmed });
    }
    if (isWithin(trimmed, "/private/tmp")) {
      candidates.push({ rootPath: "/private/tmp", fullPath: trimmed });
    } else if (isWithin(trimmed, "/tmp")) {
      // Try /private/tmp first for macOS symlink resolution, then /tmp
      candidates.push({
        rootPath: "/private/tmp",
        fullPath: `/private${trimmed}`,
      });
      candidates.push({ rootPath: "/tmp", fullPath: trimmed });
    }
    // Fall back to an unrooted host read so absolute paths in other worktrees/repos
    // (or symlinks escaping workspaceRoot) still resolve on the thread's host.
    candidates.push({ fullPath: trimmed });
    return candidates;
  }

  // Relative path: try workspace first, then thread storage
  if (roots.workspaceRoot) {
    const resolved = path.resolve(roots.workspaceRoot, trimmed);
    if (isWithin(resolved, roots.workspaceRoot)) {
      candidates.push({ rootPath: roots.workspaceRoot, fullPath: resolved });
    }
  }
  if (roots.storageRoot) {
    const resolved = path.resolve(roots.storageRoot, trimmed);
    if (isWithin(resolved, roots.storageRoot)) {
      candidates.push({ rootPath: roots.storageRoot, fullPath: resolved });
    }
  }

  return candidates;
}

function isWithin(target: string, root: string): boolean {
  const normRoot = path.resolve(root);
  const normTarget = path.resolve(target);
  return (
    normTarget === normRoot || normTarget.startsWith(normRoot + path.sep)
  );
}

export async function readThreadTextSnippet(
  bb: BbPluginApi,
  threadId: string,
  filePath: string,
  from?: number,
  to?: number,
): Promise<{ content: string; path: string; startLine: number }> {
  const roots = await resolveThreadRoots(bb, threadId);
  const candidates = buildCandidates(filePath, roots);
  if (candidates.length === 0) {
    throw new Error(
      `Could not resolve path "${filePath}" in the thread workspace or thread storage`,
    );
  }

  let lastErr: unknown;
  for (const candidate of candidates) {
    try {
      const res = await bb.sdk.files.read({
        hostId: roots.hostId,
        path: candidate.fullPath,
        ...(candidate.rootPath ? { rootPath: candidate.rootPath } : {}),
      });
      if (res.sizeBytes > MAX_SNIPPET_BYTES) {
        throw new Error(`File exceeds ${MAX_SNIPPET_BYTES} byte limit`);
      }
      const text =
        res.contentEncoding === "base64"
          ? Buffer.from(res.content, "base64").toString("utf8")
          : res.content;

      const lines = text.split(/\r?\n/);
      const startLine = Math.max(1, from ?? 1);
      const endLine = Math.min(lines.length, to ?? lines.length);
      const slice =
        from !== undefined || to !== undefined
          ? lines.slice(startLine - 1, endLine).join("\n")
          : text;

      return {
        content: slice,
        path: filePath,
        startLine,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw new Error(
    `Could not read "${filePath}": ${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`,
  );
}

export async function readThreadImage(
  bb: BbPluginApi,
  threadId: string,
  filePath: string,
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const ext = path.extname(filePath).toLowerCase();
  const mimeType = IMAGE_MIME_BY_EXT[ext];
  if (!mimeType) {
    throw new Error(`Unsupported image extension "${ext || "(none)"}"`);
  }

  const roots = await resolveThreadRoots(bb, threadId);
  const candidates = buildCandidates(filePath, roots);
  if (candidates.length === 0) {
    throw new Error(`Could not resolve image path "${filePath}"`);
  }

  let lastErr: unknown;
  for (const candidate of candidates) {
    try {
      const res = await bb.sdk.files.read({
        hostId: roots.hostId,
        path: candidate.fullPath,
        ...(candidate.rootPath ? { rootPath: candidate.rootPath } : {}),
      });
      if (res.sizeBytes > MAX_IMAGE_BYTES) {
        throw new Error(`Image exceeds ${MAX_IMAGE_BYTES} byte limit`);
      }
      const buf =
        res.contentEncoding === "base64"
          ? Buffer.from(res.content, "base64")
          : Buffer.from(res.content, "utf8");
      return { bytes: new Uint8Array(buf), mimeType };
    } catch (err) {
      lastErr = err;
    }
  }

  throw new Error(
    `Could not read image "${filePath}": ${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`,
  );
}
