import {
  Markdown,
  definePluginApp,
  experimental_Diff as HostDiff,
  experimental_Icon as HostIcon,
  experimental_copyToClipboard as copyToClipboard,
  experimental_saveFile as saveFile,
  experimental_showErrorToast as showErrorToast,
  experimental_useAppPanel as useAppPanel,
  experimental_useCodeTheme as useCodeTheme,
  experimental_usePluginId,
  useComposer,
  useRealtime,
  useRealtimeConnectionState,
  useRpc,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import type { SelectedLineRange } from "@pierre/diffs";
import { File as PierreFile } from "@pierre/diffs/react";
import {
  SCRATCHPAD_CHANNEL,
  type ScratchpadDocument,
  type ScratchpadUpdateSignal,
} from "@arthurnw/scratchpad-core/schema";
import { formatAnnotationsForChat } from "@arthurnw/scratchpad-core/format";
import { slugifyFilename } from "@arthurnw/scratchpad-core/export";
import {
  ScratchpadAdapterProvider,
  ScratchpadView,
  type ScratchpadAdapter,
} from "@arthurnw/scratchpad-ui";
import { ScratchpadMermaid } from "@arthurnw/scratchpad-ui/mermaid";
import { PersonalNotesEditor } from "@arthurnw/scratchpad-ui/personal-notes";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { rpcContract } from "@/server";
import "./app.css";

const SCRATCHPAD_TAB = {
  id: "scratchpad",
  context: { kind: "thread" as const },
  availability: "fixed" as const,
};

function PencilIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="-2 -2 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

function FileTextIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </svg>
  );
}

function ListTodoIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="3" y="5" width="6" height="6" rx="1" />
      <path d="m3 17 2 2 4-4" />
      <path d="M13 6h8" />
      <path d="M13 12h8" />
      <path d="M13 18h8" />
    </svg>
  );
}

function TableIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M12 3v18" />
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M3 9h18" />
      <path d="M3 15h18" />
    </svg>
  );
}

function AlignLeftIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M15 12H3" />
      <path d="M17 18H3" />
      <path d="M21 6H3" />
    </svg>
  );
}

function KanbanIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M9 3v18" />
      <path d="M15 3v18" />
    </svg>
  );
}

function ShieldCheckIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function ImageIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

function BbIcon({
  name,
  fallback,
  className,
}: {
  name: string;
  fallback?: string;
  className?: string;
}) {
  if (name === "Pencil") {
    return <PencilIcon className={className} />;
  }
  if (name === "FileText") {
    return <FileTextIcon className={className} />;
  }
  if (name === "AlignLeft") {
    return <AlignLeftIcon className={className} />;
  }
  if (name === "ListTodo" || name === "CheckSquare") {
    return <ListTodoIcon className={className} />;
  }
  if (name === "Table" || name === "Grid3x3") {
    return <TableIcon className={className} />;
  }
  if (name === "Kanban" || name === "Columns3") {
    return <KanbanIcon className={className} />;
  }
  if (name === "ShieldCheck" || name === "CheckCircle2") {
    return <ShieldCheckIcon className={className} />;
  }
  if (name === "Clock") {
    return <ClockIcon className={className} />;
  }
  if (name === "Image") {
    return <ImageIcon className={className} />;
  }
  return <HostIcon name={name} fallback={fallback} className={className} />;
}

function BbCode({
  content,
  path: filePath,
  themeMode,
  selectedRange,
  onSelectLines,
}: {
  content: string;
  path: string;
  baseLine: number;
  themeMode: "light" | "dark";
  selectedRange?: { start: number; end: number } | null;
  onSelectLines?: (range: { start: number; end: number } | null) => void;
}) {
  const codeTheme = useCodeTheme();
  const fileObj = useMemo(
    () => ({ name: filePath, contents: content }),
    [filePath, content],
  );
  const options = useMemo(
    () => ({
      theme: (themeMode === "light" ? "github-light" : codeTheme.name) as never,
      themeType: themeMode,
      overflow: "scroll" as const,
      disableFileHeader: true,
      enableLineSelection: true,
      onLineSelectionEnd: (range: SelectedLineRange | null) => {
        onSelectLines?.(range ? { start: range.start, end: range.end } : null);
      },
    }),
    [codeTheme.name, themeMode, onSelectLines],
  );
  return (
    <PierreFile
      file={fileObj}
      selectedLines={selectedRange ?? null}
      options={options}
    />
  );
}

function BbScratchpadHost({ threadId }: { threadId: string }) {
  const pluginId = experimental_usePluginId();
  const rpc = useRpc<typeof rpcContract>();
  const sdk = useSdk();
  const composer = useComposer();
  const panel = useAppPanel();
  const codeTheme = useCodeTheme();
  const connectionState = useRealtimeConnectionState();

  const listenersRef = useRef<Set<(signal: ScratchpadUpdateSignal) => void>>(
    new Set(),
  );
  const prevConnRef = useRef(connectionState);

  useRealtime(SCRATCHPAD_CHANNEL, (raw) => {
    const signal = raw as ScratchpadUpdateSignal | null;
    if (!signal) return;
    for (const fn of listenersRef.current) fn(signal);
  });

  useEffect(() => {
    const prev = prevConnRef.current;
    prevConnRef.current = connectionState;
    if (prev !== "connected" && connectionState === "connected") {
      for (const fn of listenersRef.current) {
        fn({ threadId, revision: -1, source: "user" });
      }
    }
  }, [connectionState, threadId]);

  const adapter = useMemo<ScratchpadAdapter>(() => {
    return {
      transport: {
        get: (id) => rpc.call("get", { threadId: id }),
        upsertBlock: (id, input) =>
          rpc.call("upsertBlock", {
            threadId: id,
            block: input.block,
            ...(input.pageId !== undefined ? { pageId: input.pageId } : {}),
            ...(input.pageTitle !== undefined
              ? { pageTitle: input.pageTitle }
              : {}),
            ...(input.afterBlockId !== undefined
              ? { afterBlockId: input.afterBlockId }
              : {}),
            ...(input.position !== undefined
              ? { position: input.position }
              : {}),
          }),
        removeBlock: (id, blockId) =>
          rpc.call("removeBlock", { threadId: id, blockId }),
        reorderBlocks: (id, blockIds, pageId) =>
          rpc.call("reorderBlocks", {
            threadId: id,
            blockIds,
            ...(pageId !== undefined ? { pageId } : {}),
          }),
        toggleChecklistItem: (id, blockId, itemId, status) =>
          rpc.call("toggleChecklistItem", { threadId: id, blockId, itemId, status }),
        editChecklist: (id, blockId, action) =>
          rpc.call("editChecklist", { threadId: id, blockId, action }),
        updateMarkdown: (id, blockId, content) =>
          rpc.call("updateMarkdown", { threadId: id, blockId, content }),
        updateTableCell: (id, blockId, rowIndex, colKey, value) =>
          rpc.call("updateTableCell", { threadId: id, blockId, rowIndex, colKey, value }),
        editTableRows: (id, blockId, action) =>
          rpc.call("editTableRows", { threadId: id, blockId, action }),
        updateDecision: (id, blockId, patch) =>
          rpc.call("updateDecision", {
            threadId: id,
            blockId,
            ...(patch.weights !== undefined ? { weights: patch.weights } : {}),
            ...(patch.selectedOptionId !== undefined
              ? { selectedOptionId: patch.selectedOptionId }
              : {}),
          }),
        updateChoice: (id, blockId, questionId, patch) =>
          rpc.call("updateChoice", {
            threadId: id,
            blockId,
            questionId,
            ...(patch.selectedIds !== undefined
              ? { selectedIds: patch.selectedIds }
              : {}),
            ...(patch.otherText !== undefined
              ? { otherText: patch.otherText }
              : {}),
          }),
        updateInputs: (id, blockId, values) =>
          rpc.call("updateInputs", { threadId: id, blockId, values }),
        moveBoardCard: (id, blockId, cardId, targetColumnId, targetIndex) =>
          rpc.call("moveBoardCard", {
            threadId: id,
            blockId,
            cardId,
            targetColumnId,
            ...(targetIndex !== undefined ? { targetIndex } : {}),
          }),
        updateAcceptanceStatus: (id, blockId, itemId, status) =>
          rpc.call("updateAcceptanceStatus", {
            threadId: id,
            blockId,
            itemId,
            status,
          }),
        selectVariant: (id, blockId, selectedId) =>
          rpc.call("selectVariant", { threadId: id, blockId, selectedId }),
        updateHtmlState: (id, blockId, state) =>
          rpc.call("updateHtmlState", { threadId: id, blockId, state }),
        updateLayout: (id, layout, meta) =>
          rpc.call("updateLayout", {
            threadId: id,
            layout,
            ...(meta?.summary !== undefined ? { summary: meta.summary } : {}),
            ...(meta?.before !== undefined ? { before: meta.before } : {}),
            ...(meta?.after !== undefined ? { after: meta.after } : {}),
          }),
        addAnnotation: (id, blockId, body, anchor, images) =>
          rpc.call("addAnnotation", {
            threadId: id,
            blockId,
            body,
            ...(anchor !== undefined ? { anchor } : {}),
            ...(images && images.length > 0 ? { images } : {}),
          }),
        updateAnnotation: (id, annotationId, patch) =>
          rpc.call("updateAnnotation", {
            threadId: id,
            annotationId,
            ...(patch.body !== undefined ? { body: patch.body } : {}),
            ...(patch.images !== undefined ? { images: patch.images } : {}),
          }),
        updateAnnotationReply: (id, annotationId, replyId, patch) =>
          rpc.call("updateAnnotationReply", {
            threadId: id,
            annotationId,
            replyId,
            ...(patch.body !== undefined ? { body: patch.body } : {}),
            ...(patch.images !== undefined ? { images: patch.images } : {}),
          }),
        resolveAnnotation: (id, annotationId, resolved) =>
          rpc.call("resolveAnnotation", { threadId: id, annotationId, resolved }),
        deleteAnnotation: (id, annotationId) =>
          rpc.call("deleteAnnotation", { threadId: id, annotationId }),
        replyAnnotation: (id, annotationId, body, images) =>
          rpc.call("replyAnnotation", {
            threadId: id,
            annotationId,
            body,
            ...(images && images.length > 0 ? { images } : {}),
          }),
        uploadNoteImage: (id, dataUrl) =>
          rpc.call("uploadNoteImage", { threadId: id, dataUrl }),
        clearPendingEdits: (id) =>
          rpc.call("clearPendingEdits", { threadId: id }),
        clear: (id) => rpc.call("clear", { threadId: id }),
        loadSnippet: (id, path, from, to) =>
          rpc.call("loadSnippet", {
            threadId: id,
            path,
            ...(from !== undefined ? { from } : {}),
            ...(to !== undefined ? { to } : {}),
          }),
        listRevisions: (id) => rpc.call("listRevisions", { threadId: id }),
        restoreRevision: (id, revision) =>
          rpc.call("restoreRevision", { threadId: id, revision }),
        addTask: (id, input) =>
          rpc.call("addTask", {
            threadId: id,
            title: input.title,
            ...(input.id !== undefined ? { id: input.id } : {}),
            ...(input.detail !== undefined ? { detail: input.detail } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.column !== undefined ? { column: input.column } : {}),
            ...(input.tag !== undefined ? { tag: input.tag } : {}),
            ...(input.tone !== undefined ? { tone: input.tone } : {}),
            ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
            ...(input.files !== undefined ? { files: input.files } : {}),
            ...(input.priority !== undefined ? { priority: input.priority } : {}),
          }),
        updateTask: (id, taskId, patch) =>
          rpc.call("updateTask", {
            threadId: id,
            taskId,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.detail !== undefined ? { detail: patch.detail } : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.column !== undefined ? { column: patch.column } : {}),
            ...(patch.tag !== undefined ? { tag: patch.tag } : {}),
            ...(patch.tone !== undefined ? { tone: patch.tone } : {}),
            ...(patch.dueAt !== undefined ? { dueAt: patch.dueAt } : {}),
            ...(patch.files !== undefined ? { files: patch.files } : {}),
            ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          }),
        removeTask: (id, taskId) =>
          rpc.call("removeTask", { threadId: id, taskId }),
        reorderTasks: (id, taskIds) =>
          rpc.call("reorderTasks", { threadId: id, taskIds }),
        getPrefs: () => rpc.call("getPrefs", null),
        updatePrefs: (patch) => rpc.call("updatePrefs", patch),
        getPersonalNotes: (id) => rpc.call("getPersonalNotes", { threadId: id }),
        savePersonalNotes: (id, html) =>
          rpc.call("savePersonalNotes", { threadId: id, html }),
        subscribe: (_id, onSignal) => {
          listenersRef.current.add(onSignal);
          return () => {
            listenersRef.current.delete(onSignal);
          };
        },
        resolveImageUrl: (id, src) => {
          if (
            src.startsWith("https://") ||
            src.startsWith("http://") ||
            src.startsWith("data:image/")
          ) {
            return src;
          }
          const params = new URLSearchParams({ threadId: id, path: src });
          return `/api/v1/plugins/${encodeURIComponent(pluginId)}/http/image?${params.toString()}`;
        },
        resolveNoteImageUrl: (relPath) => {
          const params = new URLSearchParams({ path: relPath });
          return `/api/v1/plugins/${encodeURIComponent(pluginId)}/http/note-image?${params.toString()}`;
        },
      },
      renderers: {
        Markdown,
        Diff: HostDiff,
        Code: BbCode,
        Diagram: ScratchpadMermaid,
        PersonalNotes: PersonalNotesEditor,
        Icon: BbIcon,
        codeTheme: { mode: codeTheme.mode, name: codeTheme.name },
      },
      onExportHtml: async (id, title, renderedDiagrams, options) => {
        const url = `/api/v1/plugins/${encodeURIComponent(pluginId)}/http/export`;
        const fileName = slugifyFilename(title);
        const resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            threadId: id,
            renderedDiagrams: renderedDiagrams ?? {},
            ...(options?.pageId ? { pageId: options.pageId } : {}),
            ...(options?.blockId ? { blockId: options.blockId } : {}),
          }),
        });
        if (!resp.ok) {
          throw new Error((await resp.text()) || `HTTP ${resp.status}`);
        }
        const blob = await resp.blob();
        const res = await saveFile({ fileName, blob });
        if (res === "started") {
          toast.success(`Exported ${fileName}`);
        }
      },
      onInsertToChat: (text) => {
        composer.insert(text, { at: "end", block: true });
        composer.focus();
      },
      onSendToAgent: async (text) => {
        await sdk.threads.send({
          threadId,
          mode: "auto",
          input: [{ type: "text", text, mentions: [] }],
        });
      },
      onCopyText: (text) => copyToClipboard({ text }),
      onToastSuccess: (msg) => toast.success(msg),
      onToastError: (fallbackMessage, error) =>
        showErrorToast({ error, fallbackMessage }),
      onAgentAutoOpen: () => {
        panel.openTab({ tab: SCRATCHPAD_TAB });
      },
    };
  }, [pluginId, rpc, sdk, composer, panel, codeTheme.mode, codeTheme.name, threadId]);

  return (
    <ScratchpadAdapterProvider adapter={adapter}>
      <ScratchpadView threadId={threadId} />
    </ScratchpadAdapterProvider>
  );
}

function ScratchpadTabIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" />
      <path d="M2 6h4" />
      <path d="M2 10h4" />
      <path d="M2 14h4" />
      <path d="M2 18h4" />
      <path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
    </svg>
  );
}

function ScratchpadPendingEditsBanner() {
  const composer = useComposer();
  const rpc = useRpc<typeof rpcContract>();
  const sdk = useSdk();
  const connectionState = useRealtimeConnectionState();
  const threadId =
    composer.scope.kind === "thread" ? composer.scope.threadId : null;

  const [doc, setDoc] = useState<ScratchpadDocument | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchDoc = useCallback(async () => {
    if (!threadId) {
      setDoc(null);
      return;
    }
    try {
      const next = await rpc.call("get", { threadId });
      setDoc(next);
    } catch {
      // ignore transient RPC errors in banner
    }
  }, [rpc, threadId]);

  useEffect(() => {
    void fetchDoc();
  }, [fetchDoc]);

  useRealtime(SCRATCHPAD_CHANNEL, (payload) => {
    const signal = payload as Partial<ScratchpadUpdateSignal> | null;
    if (!signal || !threadId || signal.threadId !== threadId) return;
    void fetchDoc();
  });

  const prevConnectionRef = useRef(connectionState);
  useEffect(() => {
    const prev = prevConnectionRef.current;
    prevConnectionRef.current = connectionState;
    if (connectionState === "connected" && prev !== "connected") {
      void fetchDoc();
    }
  }, [connectionState, fetchDoc]);

  const pendingEdits = doc?.pendingEdits ?? [];
  if (!threadId || !doc || pendingEdits.length === 0) return null;

  const firstSummary = pendingEdits[0]?.summary ?? "";
  const countLabel = `${pendingEdits.length} unsent Scratchpad edit${pendingEdits.length === 1 ? "" : "s"}`;

  async function handleAttach() {
    if (!threadId || !doc || busy) return;
    setBusy(true);
    try {
      const payload = formatAnnotationsForChat(doc, true);
      composer.insert(payload, { at: "end", block: true });
      composer.focus();
      const cleared = await rpc.call("clearPendingEdits", { threadId });
      setDoc(cleared);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not attach Scratchpad edits" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSend() {
    if (!threadId || !doc || busy) return;
    setBusy(true);
    try {
      const payload = formatAnnotationsForChat(doc, true);
      await sdk.threads.send({
        threadId,
        mode: "auto",
        input: [{ type: "text", text: payload, mentions: [] }],
      });
      const cleared = await rpc.call("clearPendingEdits", { threadId });
      setDoc(cleared);
      toast.success("Sent Scratchpad edits");
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not send Scratchpad edits" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDismiss() {
    if (!threadId || busy) return;
    setBusy(true);
    try {
      const cleared = await rpc.call("clearPendingEdits", { threadId });
      setDoc(cleared);
    } catch (error) {
      showErrorToast({ error, fallbackMessage: "Could not clear pending edits" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
      <div className="flex min-w-0 items-center gap-1.5 text-foreground">
        <ScratchpadTabIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="shrink-0 font-medium">{countLabel}</span>
        {firstSummary ? (
          <span className="truncate text-muted-foreground">
            · {firstSummary}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleAttach()}
          className="rounded px-2 py-0.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
        >
          Attach
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSend()}
          className="rounded bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          Send
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleDismiss()}
          title="Clear pending edits without sending"
          aria-label="Clear pending edits"
          className="rounded px-1 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export default definePluginApp((app) => {
  app.experimental_icons.register({
    name: "scratchpad/notebook",
    component: ScratchpadTabIcon,
  });
  app.composer.customize({
    id: "scratchpad-pending-edits",
    scopes: ["thread"],
    banners: [
      {
        id: "pending-edits",
        component: ScratchpadPendingEditsBanner,
      },
    ],
  });
  app.slots.experimental_tab({
    context: { kind: "thread" },
    availability: "fixed",
    id: "scratchpad",
    title: "Scratchpad",
    icon: "scratchpad/notebook",
    tooltip: "Thread scratchpad",
    layout: "flush",
    component: ({ threadId }) => <BbScratchpadHost threadId={threadId} />,
  });
});
