---
name: scratchpad
description: "Draw and maintain a persistent, interactive Scratchpad in the thread's side panel (plans, checklists, tables, decisions, charts, diagrams, code/diffs, images, or sandboxed HTML) and read user edits or annotations."
---

# Scratchpad

Each BB thread has a persistent **Scratchpad** tab in its side panel. Updates mutate in place without cluttering chat. The user can check off tasks, adjust decision weights, pin notes on text/rows/images, edit prose, or ignore it — there is no blocking review loop.

## Rules

- **Inline chat vs. Scratchpad**: prefer normal chat replies or inline UI cards for quick, point-in-time answers that fit comfortably in chat (test runs, build logs, single charts, quick one-off decisions). Use Scratchpad once an artifact outgrows a chat message, replaces a sidebar browser preview, or needs to stay visible and evolve across turns. Never duplicate the same artifact in both.
- **Match the canvas shape to the task**: (1) *Focused working note* — 1–2 blocks for co-editing a draft or single diagram (don't invent tabs or KPIs); (2) *Living tracker / war-room* — keep `Overview` strictly to current state + active decisions, collapsing (`collapsed: true`) or removing settled deep-dives; (3) *Synthesis / architecture canvas* — start with a tight 1-page frame and branch into tabs as topics grow, rather than dumping 5 tabs and 10 open questions on rev 1.
- **Treat Scratchpad as current state, not an append-only log**: always set a 1-line `subtitle` stating the current goal or status. When a decision lands or work finishes, reconcile dependent blocks in the same turn and either remove or collapse (`collapsed: true`, supported on any block) superseded deep-dives so resolved history doesn't compete with active work. Keep each decision next to its evidence and avoid scattering `choices` across 3+ tabs.
- **Show, don't write walls of text**: fit the typed block to the data — KPIs → `metrics`, flows → `diagram`, work items/plans → canonical `tasks[]` + `checklist`/`board`/`timeline` (don't render two projections of the same `tasks[]` on the same tab), open decisions or clear choices with options (yes/no, A/B/C, "Needs you" lists) → `choices` (**never** bury options in `checklist`, `markdown`, or `table`), weighted multi-criteria matrices → `decision`, visual/copy design options → `variants`, comparisons → `table`, trends → `chart`, verification → `acceptance`, multi-file review → `code_tour`, guided tours / reviews / presentation decks → `slideshow`, before/after visuals → `compare`, interactive mockups → `html` (`fullBleed: true` on its own sub-tab). Keep `markdown` blocks short (1–4 lines or tight callouts); use `layout` for CSS grid arrangement rather than hiding substantive prose outside addressable blocks.
- **Don't repeat the canvas in chat**: give a 1–2 sentence verdict in chat and let Scratchpad carry the structured detail.
- **Use stable `id`s** on blocks, tasks, and items so updates preserve user annotations and toggles.
- **Prefer incremental updates**: use `scratchpad_upsert_block` (with optional `pageId`/`pageTitle`), `scratchpad_remove_block`, `scratchpad_checklist_status`, and `scratchpad_task_{add,update,remove}` instead of rewriting the whole canvas.
- **Layout & sub-tabs**: pass `layout` (sanitized HTML/CSS with `<block id="..." />` or `<block id="..." framed />` slots and theme vars like `var(--muted-foreground)`, `var(--border)`, `var(--primary)`) or per-block `width: "full" | "half"` and `column: "left" | "right"`. Once the canvas grows long (~5–6+ blocks / ~2–3 screens) or mixes distinct artifacts (e.g. a plan + a UI mockup), split into sub-tabs via `pages: [{ id, title, layout?, blockIds }]`.
- **Feedback loop**: when notified of unread annotations or user edits, call `scratchpad_read` (or use the `(note_...)` IDs included in the chat message), incorporate the feedback, reply in-thread with `scratchpad_reply` (set `resolve: true` once addressed) or resolve with `scratchpad_resolve_annotation`, rather than answering only in chat.

## Block types (all require `{ id, type }`, optional `title`, `collapsible`, `collapsed`, `width`, `column`)

- `markdown` — short prose/callout (`tone`, optional `frameless: true` for borderless text)
- `checklist` / `board` / `timeline` — set `source: "tasks"` (+ optional `filter`) to project/mutate canonical `doc.tasks[]`
- `metrics` — KPI tiles with `delta`, `sparkline`, optional `progress`
- `table` — searchable/sortable structured grid
- `choices` — two-way AskUserQuestion-style decision cards (`questions[]` with `options[]`, `recommended`, `multiSelect`, and custom `allowOther` text input)
- `decision` — weighted criteria matrix with two-way sliders & selection
- `inputs` — two-way interactive form controls (`slider`, `toggle`, `select`, `radio`, `text`, `number`)
- `variants` — two-way flip-through design/copy picker (`markdown`, `html`, `swatches`)
- `acceptance` — two-way verification checklist with `evidence` & `file`
- `code` / `diff` / `code_tour` — live file snippets (`path`, `from`, `to` — supports workspace-relative paths, `$BB_THREAD_STORAGE/...`, or any absolute path on the thread's host), unified/split diffs, or multi-stage multi-file walkthroughs
- `slideshow` — guided tours, reviews, or shareable presentation decks (`slides[]` with `title`, optional `subtitle`/`note`, and embedded `blocks[]`; supports overview mode & fullscreen Present mode; optional `aspect: "auto" | "16:9"`)
- `chart` (`bar` | `line` | `area` | `pie` | `scatter`) & `diagram` (Mermaid — default to `flowchart TD` for >4 nodes or multi-stage pipelines; only use `LR` for ≤4 short nodes; wrap long node labels with `<br/>` and stack subgraphs vertically)
- `image` & `compare` (before/after wipe slider / side-by-side / blink; supports workspace-relative, `$BB_THREAD_STORAGE/...`, or absolute host paths)
- `html` — sandboxed iframe with theme CSS vars + `window.scratchpad.{getState(), setState(patch), proposeToChat(text)}`; set `fullBleed: true` for full-height mockups

## CLI

`bb scratchpad show|clear|set|comment|reply` (run `bb scratchpad <cmd> --help` for flags)
