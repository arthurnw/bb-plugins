import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PREFS, parsePrefs } from "./thread-list-prefs.ts";

test("a bad value for one key falls back for that key only", () => {
  const prefs = parsePrefs({ organizationMode: "galaxy", chronologicalSort: "alpha", collapsedThreads: "nope", rowActions: ["bb--core/pin"] });
  assert.equal(prefs.organizationMode, DEFAULT_PREFS.organizationMode);
  assert.deepEqual(prefs.collapsedThreads, DEFAULT_PREFS.collapsedThreads);
  assert.equal(prefs.chronologicalSort, "alpha");
  assert.deepEqual(prefs.rowActions, ["bb--core/pin"]);
});

test("missing keys and a non-object read as defaults", () => {
  assert.deepEqual(parsePrefs({}), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs(null), DEFAULT_PREFS);
  assert.equal(parsePrefs({ environmentGrouping: true }).environmentGrouping, true);
  assert.deepEqual(parsePrefs({ threadLifecycles: [] }).threadLifecycles, ["active"]);
});

test("bb 0.50.1's listPreferences output parses without falling back", () => {
  const prefs = parsePrefs({
    showProviderIcons: true, showRowMetadata: true, showEmptyProjects: true, threadLifecycles: ["active"], organizationMode: "chronological",
    environmentGrouping: true, groupByReadStatus: false, chronologicalSort: "updated", sortDirection: "descending",
    sectionOrder: ["pinned", "projects", "threads"], manualSectionOrder: ["pinned", "section:sec_1", "threads"], machineSectionOrder: ["pinned", "machines", "threads"],
    hiddenGroups: ["project:proj_1"], rowActions: ["bb--core/read", "bb--core/archive"], collapsedSections: [], collapsedProjects: [],
    collapsedThreads: ["thr_1"], collapsedEnvironments: [], collapsedThreadSections: [], collapsedMachines: [],
  });
  assert.equal(prefs.showRowMetadata, true);
  assert.equal(prefs.sortDirection, "descending");
  assert.deepEqual(prefs.rowActions, ["bb--core/read", "bb--core/archive"]);
});
