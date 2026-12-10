# bb-plugins

[BB](https://getbb.app) plugins, one per directory under `plugins/`.

| Plugin | What it does |
| --- | --- |
| [bots](plugins/bots) | Initiative bots: a coordinator thread that delegates code work to visible worker threads, with its state in a bot workspace. Also saved launch configurations and a thread list grouped by bot. Works with or without Launcher. |
| [canvas](plugins/canvas) | Zoomable canvas of your threads: project frames, fork links, live status, pinned chats, and sticky notes. |
| [change-breakdown](plugins/change-breakdown) | Splits a thread's changed lines into Code, Tests, Mocks, Generated, and Docs. |
| [composer-vim](plugins/composer-vim) | Neovim-style modal editing for the composer, with readline insert-mode keys. |
| [inbox](plugins/inbox) | Inbox page for agent threads: live status, filter tabs, and rows with Approve, Reject, Retry, and Open. |
| [message-timestamps-lite](plugins/message-timestamps-lite) | Shows when you sent each message. |
| [nav](plugins/nav) | Ctrl+H/J/K/L focus movement between panes, like vim-tmux-navigator, and Ctrl+N/P in pickers. |
| [permission-gate](plugins/permission-gate) | Switches a Pi thread's permission-gate mode from the composer footer. |
| [scratchpad](plugins/scratchpad) | Persistent, interactive side-panel scratchpad per thread with 11 typed blocks (plans, checklists, tables, decisions, charts, diagrams, code/diffs, images, sandboxed HTML) and non-blocking annotations. |
| [launcher](plugins/launcher) | A floating new-thread composer with model presets, bots, project shortcuts, named Git worktrees, and thread handoff. |
| [tailnet-preview](plugins/tailnet-preview) | Publishes dev servers over `tailscale serve` and opens them in the thread's in-app browser. |
| [thread-cost](plugins/thread-cost) | Estimated API cost of each Pi, Claude Code, and Codex thread, shown in the composer footer. |
| [thread-delete-shortcut](plugins/thread-delete-shortcut) | Adds a confirmation-gated keyboard shortcut for deleting the focused thread. |
| [thread-row-project](plugins/thread-row-project) | Shows each thread's project name on its sidebar row metadata line (needs the `threadRowMetadata` experiment). |

`dev/` holds test fixtures, not plugins. `dev/latency-spa` is a small page and
server for checking tailnet-preview latency through the proxy.

## Install

From a local checkout:

```sh
bb plugin install path:/path/to/bb-plugins --plugin canvas
```

From GitHub:

```sh
bb plugin install git:https://github.com/arthurnw/bb-plugins.git --plugin canvas
```

Each plugin keeps its own `package.json` and lockfile and is listed in
`.bb/plugins.json`. Tag releases per plugin with a prefix, for example
`tailnet-preview/v0.2.0`.

## History

Each plugin was a separate repository before it moved here; its history is
kept under its directory (`git log -- plugins/<name>`).
