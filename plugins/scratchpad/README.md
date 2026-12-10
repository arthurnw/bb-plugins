# Scratchpad

A persistent, interactive side-panel surface per BB thread. Agents draw and update structured blocks — plans, checklists, metrics, tables, weighted decisions, code snippets, diffs, SVG charts, Mermaid diagrams, images, or sandboxed HTML — and you can interact or leave Plannotator-style notes without a blocking review loop.

## Features

- **11 typed block types** with stable IDs for incremental updates (`scratchpad_set`, `scratchpad_upsert_block`, `scratchpad_remove_block`).
- **Two-way interactive state** persisted per thread in SQLite: check off tasks, tune decision weights or pick an option, or persist state from a sandboxed `html` widget via `window.scratchpad.setState(...)`.
- **Non-blocking annotations**: highlight text in Markdown, click items/rows, or pin `(x, y)` coordinates on images to attach notes. Notes reach the agent passively on the next turn (via `contributeInstructions` + `scratchpad_read`) or on demand via **Insert** / **Send**.
- **Full-bleed HTML escape hatch**: a single `html` block with `fullBleed: true` takes over the entire side panel inside a strict no-network sandbox with BB's live theme variables injected.

## Install

```sh
bb plugin install path:/path/to/bb-plugins --plugin scratchpad
```
