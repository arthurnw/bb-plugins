---
name: scratchpad
description: "Draw and maintain a persistent, interactive Scratchpad in the thread's side panel (plans, checklists, tables, decisions, charts, diagrams, code/diffs, images, or sandboxed HTML) and read user edits or annotations."
---

# Scratchpad

Each BB thread has a persistent **Scratchpad** tab in its side panel. Updates mutate in place without cluttering chat. The user can check off tasks, adjust decision weights, pin notes on text/rows/images, edit prose, or ignore it — there is no blocking review loop.

## Rules

- **Inline chat vs. Scratchpad**: prefer normal chat replies or inline UI cards for quick, point-in-time answers that fit comfortably in chat (test runs, build logs, single charts, quick one-off decisions). Use Scratchpad once an artifact outgrows a chat message, replaces a sidebar browser preview, or needs to stay visible and evolve across turns. Never duplicate the same artifact in both.
- **Show, don't write walls of text**: fit the typed block to the data — KPIs → `metrics`, flows → `diagram`, work items/plans → canonical `tasks[]` + `checklist`/`board`/`timeline`, open decisions or clear choices with options (yes/no, A/B/C, "Needs you" lists) → `choices` (**never** bury options in `checklist`, `markdown`, or `table`), weighted multi-criteria matrices → `decision`, visual/copy design options → `variants`, comparisons → `table`, trends → `chart`, verification → `acceptance`, multi-file review → `code_tour`, before/after visuals → `compare`, interactive mockups → `html` (`fullBleed: true` on its own sub-tab). Keep `markdown` blocks short (1–4 lines or tight callouts); use a CSS grid in `layout` for compact density.
- **Don't repeat the canvas in chat**: give a 1–2 sentence verdict in chat and let Scratchpad carry the structured detail.
- **Use stable `id`s** on blocks, tasks, and items so updates preserve user annotations and toggles.
- **Prefer incremental updates**: use `scratchpad_upsert_block` (with optional `pageId`/`pageTitle`) and `scratchpad_task_{add,update,remove}` instead of rewriting the whole canvas.
- **Layout & sub-tabs**: pass `layout` (sanitized HTML/CSS with `<block id="..." />` or `<block id="..." framed />` slots and theme vars like `var(--muted-foreground)`, `var(--border)`, `var(--primary)`). Once the canvas grows long (~5–6+ blocks / ~2–3 screens) or mixes distinct artifacts (e.g. a plan + a UI mockup), split into sub-tabs via `pages: [{ id, title, layout?, blockIds }]`.
- **Feedback loop**: when notified of unread annotations or user edits, call `scratchpad_read` (or use the `(note_...)` IDs included in the chat message), incorporate the feedback, reply in-thread with `scratchpad_reply` (set `resolve: true` once addressed) or resolve with `scratchpad_resolve_annotation`, rather than answering only in chat.

## Block types (all require `{ id, type }`, optional `title`)

- `markdown` — short prose/callout (`tone`, `collapsible`)
- `checklist` / `board` / `timeline` — set `source: "tasks"` (+ optional `filter`) to project/mutate canonical `doc.tasks[]`
- `metrics` — KPI tiles with `delta`, `sparkline`, optional `progress`
- `table` — searchable/sortable structured grid
- `choices` — two-way AskUserQuestion-style decision cards (`questions[]` with `options[]`, `recommended`, `multiSelect`, and custom `allowOther` text input)
- `decision` — weighted criteria matrix with two-way sliders & selection
- `inputs` — two-way interactive form controls (`slider`, `toggle`, `select`, `radio`, `text`, `number`)
- `variants` — two-way flip-through design/copy picker (`markdown`, `html`, `swatches`)
- `acceptance` — two-way verification checklist with `evidence` & `file`
- `code` / `diff` / `code_tour` — live workspace snippets (`path`, `from`, `to`), unified/split diffs, or multi-stage multi-file walkthroughs
- `chart` (`bar` | `line` | `area` | `pie` | `scatter`) & `diagram` (Mermaid)
- `image` & `compare` (before/after wipe slider / side-by-side / blink)
- `html` — sandboxed iframe with theme CSS vars + `window.scratchpad.{getState(), setState(patch), proposeToChat(text)}`; set `fullBleed: true` for full-height mockups

## CLI

`bb scratchpad show [--thread <id>] [--json]` · `bb scratchpad clear [--thread <id>]`
