---
name: scratchpad
description: "Draw and maintain a persistent, interactive Scratchpad in the thread's side panel (plans, checklists, tables, decisions, charts, diagrams, code/diffs, images, or sandboxed HTML) and read user edits or annotations."
---

# Scratchpad

Each BB thread has a persistent **Scratchpad** tab in its side panel. Use it for anything that benefits from living beside the conversation and updating in place — plans, task checklists, comparison matrices, charts, architecture diagrams, code/diff walkthroughs, images, or bespoke HTML widgets.

Unlike chat messages, Scratchpad updates mutate in place without cluttering chat history. The user can check off items, adjust decision weights, pin notes on text/rows/images, or ignore it — there is no blocking review loop.

## Tools

- `scratchpad_set({ title?, subtitle?, layout?, pages?, blocks, clearAnnotations?, open? })` — create or replace the document.
  - **Prefer passing `layout`**: an HTML/CSS layout string with `<block id="..." />` placeholders (add `framed` on `<block id="..." framed />` when you want card chrome). Use `<style>` for scoped CSS (grids, typography, spacing, BB theme vars like `var(--muted-foreground)`, `var(--border)`, `var(--primary)`) — styles are automatically scoped to the canvas and `<script>`/`on*`/external URLs are stripped. Any text in `layout` is highlight-to-annotate, and every `<block id="..." />` mounts the live, strongly-typed interactive block in place.
  - **Sub-tabs (`pages`)**: once a canvas grows long (~5–6+ blocks / ~2–3 screens) or mixes distinct artifacts (e.g. a plan + a UI mockup), pass `pages: [{ id, title, layout?, blockIds }]` to organize blocks into sub-tabs.
  - Preserves existing user annotations on surviving block IDs unless `clearAnnotations: true`.
- `scratchpad_upsert_block({ block, title?, subtitle?, position?, afterBlockId?, pageId?, pageTitle?, open? })` — add or update one block by `id` without touching `layout` or sibling blocks. Pass `pageId` (+ optional `pageTitle`) to place the block on a new or existing sub-tab. Prefer this for incremental updates.
- `scratchpad_remove_block({ blockId })` — remove a block by `id`.
- `scratchpad_read({ includeRawJson? })` — inspect current state, canonical tasks, user checklist toggles, decision weights/selection, HTML widget state, and user annotations.
- `scratchpad_comment({ blockId?, anchor?, body })` — add an agent comment thread on a block or on `__canvas__`.
- `scratchpad_resolve_annotation({ annotationIds, resolved?, reply? })` — mark user annotations resolved once addressed (nesting `reply` inside the comment thread).
- **Canonical Tasks** (shared across `checklist`, `board`, and `timeline` blocks when `source: "tasks"` is set):
  - `scratchpad_task_list({ status?, tag?, priority?, search? })` — query tasks without loading prose.
  - `scratchpad_task_add({ id?, title, detail?, status?, column?, tag?, tone?, dueAt?, files?, priority? })` — add one task atomically.
  - `scratchpad_task_update({ taskId, title?, detail?, status?, column?, tag?, tone?, dueAt?, files?, priority? })` — update one task atomically without rewriting any block.
  - `scratchpad_task_remove({ taskId })` — delete one task.

## Rules

- **Boundary with inline chat UI**: prefer normal chat replies or inline UI cards for quick, point-in-time answers that fit comfortably in chat (test runs, build logs, single charts, quick one-off decisions). Use Scratchpad once an artifact outgrows a chat message, replaces a sidebar browser preview, or needs to stay visible and evolve across turns. Never duplicate the same artifact in both.
- **Show, don't write walls of text**: fit the block to the data instead of dumping long `markdown` prose. KPIs → `metrics`, flows → `diagram`, tasks/plans → canonical `tasks[]` + `checklist`/`board`/`timeline`, tradeoffs → `decision`/`variants`, comparisons → `table`, trends → `chart`, verification → `acceptance`, multi-file walkthrough → `code_tour`, before/after visuals → `compare`, interactive UI mockups → `html` (`fullBleed: true` on its own sub-tab). Keep `markdown` blocks concise (1–4 lines or tight callouts); use a CSS grid in `layout` for compact density.
- **Don't repeat the canvas in chat**: give a 1–2 sentence verdict in chat and let Scratchpad carry the structured detail.
- **Use stable `id`s** on blocks and checklist/decision items so updates preserve user annotations and toggles.
- **Prefer typed blocks** over `html` whenever one fits. Reach for `html` only for interactive UI mockups or bespoke visuals the typed blocks cannot express.
- **When notified of unread annotations or user edits**, call `scratchpad_read` first, incorporate the feedback, and resolve addressed annotations with `scratchpad_resolve_annotation`.

## Block types

All blocks require `{ id, type }` and accept an optional `title`.

1. `markdown`: `{ content, tone?: "default"|"info"|"success"|"warning"|"danger", collapsible?, collapsed? }`
2. `checklist`: `{ items: [{ id, title, detail?, status: "todo"|"in_progress"|"done"|"blocked", files?, tag? }] }` *(two-way: user can toggle items)*
3. `metrics`: `{ items: [{ label, value, unit?, delta?, tone?, sparkline?: number[] }], progress?: { value, max?, label? } }`
4. `table`: `{ columns: [{ key, label, align? }], rows: [{ ... }], searchable?, sortable? }`
5. `decision`: `{ criteria: [{ id, label, weight }], options: [{ id, name, summary?, scores: { [criterionId]: 0..10 }, pros?, cons? }], selectedOptionId? }` *(two-way: user adjusts weights & picks option)*
6. `code`: `{ language?, content? }` OR `{ path, from?, to?, highlight?: [start, end] }` (loads from workspace, `$BB_THREAD_STORAGE`, or `/tmp`)
7. `diff`: `{ path, patch, view?: "unified"|"split" }`
8. `chart`: `{ chartType: "bar"|"line"|"area"|"pie"|"scatter", data: [{ ... }], xKey, series: [{ key, label? }], unit?, height? }`
9. `diagram`: `{ mermaid, caption?, details?: { [nodeId]: string } }`
10. `image`: `{ src, alt?, caption? }` (`src` may be a workspace/storage/`/tmp` path, `https://`, or `data:image/`; user can drop spatial pin notes on it)
11. `inputs`: `{ fields: [{ id, type: "slider"|"toggle"|"select"|"radio"|"text"|"number", label, detail?, defaultValue?, min?, max?, step?, unit?, options?: [{ value, label, detail? }], placeholder?, multiline? }], values?: { [fieldId]: string|number|boolean } }` *(two-way interactive form/controls synced to agent)*
12. `board`: `{ columns: [{ id, title, cards: [{ id, title, detail?, tag?, tone? }] }] }` *(two-way draggable Kanban board synced to agent)*
13. `compare`: `{ beforeSrc, afterSrc, beforeLabel?, afterLabel?, mode?: "slider"|"side-by-side"|"blink", caption? }` *(visual before/after wipe slider & blink diff for screenshots)*
14. `timeline`: `{ events: [{ id, at, title, detail?, tone?, tag? }] }` *(chronological milestones / incident log)*
15. `acceptance`: `{ items: [{ id, criterion, status: "passed"|"failed"|"blocked"|"claimed"|"pending", evidence?, file? }] }` *(two-way verification checklist with evidence)*
16. `code_tour`: `{ steps: [{ id, title, note, path?, from?, to?, content?, patch?, files?: [{ path, label?, from?, to?, content?, patch?, view? }] }] }` *(multi-stage, multi-file Guided Code Review supporting both live snippets and unified diffs)*
17. `variants`: `{ options: [{ id, label, detail?, markdown?, html?, swatches? }], selectedId? }` *(two-way flip-through design/copy variant picker)*
18. `html`: `{ html, height?, fullBleed?: boolean, state?: {} }` — sandboxed iframe with BB theme CSS variables injected (`--background`, `--foreground`, `--primary`, `--border`, etc.) and `window.scratchpad.{getState(), setState(patch), proposeToChat(text)}`. Set `fullBleed: true` on a single `html` block to take the entire side-panel viewport.

## CLI

- `bb scratchpad show [--thread <id>] [--json]`
- `bb scratchpad clear [--thread <id>]`
