import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const uiDir = fs.realpathSync(
  path.resolve(here, "../node_modules/@arthurnw/scratchpad-ui/src"),
);
const outFile = path.resolve(here, "../tw-ui-tokens.ts");

const tokens = new Set();

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walk(p);
    } else if (/\.(tsx|ts)$/.test(ent.name)) {
      const s = fs.readFileSync(p, "utf8");
      for (const m of s.matchAll(/className\s*=\s*(?:"([^"]+)"|\{`([^`]+)`\})/g)) {
        const raw = (m[1] || m[2] || "").replace(/\$\{[^}]+\}/g, " ");
        for (const t of raw.split(/\s+/)) {
          if (t && /^[a-zA-Z0-9_:\[\]\/.\-%!#(),]+$/.test(t)) tokens.add(t);
        }
      }
      for (const m of s.matchAll(/"([a-z0-9:_\[\]\/.\-%!\s-]+)"/g)) {
        if (m[1].includes(" ")) {
          for (const t of m[1].split(/\s+/)) {
            if (
              /^(?:[a-z]+:)*(?:bg|text|border|ring|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|flex|grid|items|justify|rounded|shadow|w|h|min-|max-|size-|font-|leading-|tracking-|opacity-|hover:|focus:|group-hover|dark:|sm:|md:|lg:|z-|top-|right-|bottom-|left-|inset-|overflow-|truncate|shrink|grow|inline|block|hidden|relative|absolute|fixed|sticky|cursor-|select-|transition|duration-|space-|divide-|underline|line-through|backdrop-)/.test(
                t,
              )
            ) {
              tokens.add(t);
            }
          }
        }
      }
    }
  }
}

walk(uiDir);
const sorted = [...tokens].sort();
fs.writeFileSync(
  outFile,
  `// Auto-generated Tailwind token manifest for @arthurnw/scratchpad-ui (run: npm run sync:tw-tokens)\nexport const TW_UI_TOKENS = ${JSON.stringify(sorted.join(" "))};\n`,
);
console.log(`Synced ${sorted.length} Tailwind tokens -> ${path.relative(process.cwd(), outFile)}`);
