import { test } from "node:test";
import assert from "node:assert/strict";
import { changeBrowserDimmingModalCount } from "./browser-dimming-modal.ts";

const COUNT_KEY = Symbol.for("bb.browser-dimming-modal-count.v1");
const CHANGE_EVENT = "bb:browser-dimming-modal-change";

test("changeBrowserDimmingModalCount tracks open modals and notifies bb's browser panel", () => {
  const owner = new EventTarget() as EventTarget & { [COUNT_KEY]?: number };
  let events = 0;
  owner.addEventListener(CHANGE_EVENT, () => { events += 1; });

  changeBrowserDimmingModalCount(1, owner);
  assert.equal(owner[COUNT_KEY], 1);
  assert.equal(events, 1);

  changeBrowserDimmingModalCount(1, owner);
  assert.equal(owner[COUNT_KEY], 2);
  assert.equal(events, 2);

  changeBrowserDimmingModalCount(-1, owner);
  assert.equal(owner[COUNT_KEY], 1);
  assert.equal(events, 3);

  changeBrowserDimmingModalCount(-1, owner);
  assert.equal(owner[COUNT_KEY], 0);
  assert.equal(events, 4);

  changeBrowserDimmingModalCount(-1, owner);
  assert.equal(owner[COUNT_KEY], 0);
  assert.equal(events, 5);
});
