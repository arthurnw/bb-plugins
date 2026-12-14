import { useLayoutEffect } from "react";

const COUNT_KEY = Symbol.for("bb.browser-dimming-modal-count.v1");
const CHANGE_EVENT = "bb:browser-dimming-modal-change";

type ModalOwner = EventTarget & { [COUNT_KEY]?: number };

export function changeBrowserDimmingModalCount(delta: number, owner: ModalOwner = window): void {
  owner[COUNT_KEY] = Math.max(0, (owner[COUNT_KEY] ?? 0) + delta);
  owner.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Tells bb's desktop browser side panel (a native Electron WebContentsView,
 * which always paints above DOM z-index) to hide while this modal is open.
 */
export function useBrowserDimmingModal(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return;
    changeBrowserDimmingModalCount(1);
    return () => changeBrowserDimmingModalCount(-1);
  }, [active]);
}
