// The Launcher's model presets and last selection for the app: one shared cache.
import { useRpc } from "@get-bb/plugin-sdk/app";
import { useEffect, useSyncExternalStore } from "react";
import type { ModelState } from "@arthurnw/bb-shared/selection";
import type { quickComposeRpcContract } from "./server";

let modelState: ModelState | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => modelState;

export const publishModelState = (next: ModelState) => {
  modelState = next;
  listeners.forEach((listener) => listener());
};

/** Last known model state (presets, selection, display names), or null until first read. */
export const useCachedModelState = () => useSyncExternalStore(subscribe, snapshot, snapshot);

/** Keeps the model state cache warm; mount once in an always-present surface. */
export function ModelStateSync() {
  const rpc = useRpc<typeof quickComposeRpcContract>();
  useEffect(() => {
    const load = () => { rpc.call("getModelState", {}).then(publishModelState, () => {}); };
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [rpc]);
  return null;
}
