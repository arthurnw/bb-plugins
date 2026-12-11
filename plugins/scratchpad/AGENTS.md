# Scratchpad BB Plugin — Agent Guidelines

This plugin wraps `@arthurnw/scratchpad-core` and `@arthurnw/scratchpad-ui` (symlinked from `~/code/arthurnw/scratchpad`) into a BB thread side-panel plugin.

## Rules when updating or syncing from `@arthurnw/scratchpad-ui`

1. **Check every `<Icon name="..." />` against BB's host icon registry.**
   - BB's `experimental_Icon` does **not** include the full Lucide icon set. Unknown icon names silently render BB's lightning-bolt fallback icon instead of failing at compile time.
   - Whenever new `<Icon name="..." />` usages are added in `@arthurnw/scratchpad-ui`, verify they render properly in BB. If an icon name isn't in BB's registry (e.g., `"Pencil"`), add an inline SVG branch for it in `BbIcon` in `app.tsx`.
2. **Keep `ScratchpadTransport` and `rpcContract` in parity.**
   - Whenever a method is added to `ScratchpadTransport` in `@arthurnw/scratchpad-ui` (including optional methods like `updateAnnotation` / `updateAnnotationReply`), add the matching RPC contract + handler in `server.ts` and wire it in `app.tsx`.
3. **Sync Tailwind tokens after UI class changes.**
   - Run `npm run sync:tw-tokens` in `plugins/scratchpad` whenever classes change in `@arthurnw/scratchpad-ui` so `tw-ui-tokens.ts` stays up to date for BB's Tailwind build.
4. **Verify, build, and reload:**
   ```sh
   npx tsc --noEmit
   bb plugin build .
   bb plugin reload scratchpad
   ```
