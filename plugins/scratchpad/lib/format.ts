import type {
  AnnotationAnchor,
  ScratchpadAnnotation,
  ScratchpadBlock,
  ScratchpadDocument,
} from "./schema.ts";

export function formatAnchorLabel(anchor?: AnnotationAnchor): string | null {
  if (!anchor || anchor.kind === "block") return null;
  switch (anchor.kind) {
    case "quote": {
      const trimmed = anchor.quote.replace(/\s+/g, " ").trim();
      const clipped = trimmed.length > 72 ? `${trimmed.slice(0, 72)}…` : trimmed;
      return `“${clipped}”`;
    }
    case "item":
      return anchor.label ? `Item: ${anchor.label}` : `Item #${anchor.itemId}`;
    case "row":
      return anchor.label
        ? `Row ${anchor.rowIndex + 1}: ${anchor.label}`
        : `Row ${anchor.rowIndex + 1}`;
    case "lines":
      return anchor.start === anchor.end
        ? `Line ${anchor.start}`
        : `Lines ${anchor.start}–${anchor.end}`;
    case "point":
      return `Pin (${Math.round(anchor.x)}%, ${Math.round(anchor.y)}%)`;
  }
}

export function blockLabel(block: ScratchpadBlock | undefined, blockId: string): string {
  if (blockId === "__canvas__") return "Canvas";
  if (!block) return `Removed block (${blockId})`;
  if (block.title) return `${block.title} (${block.id})`;
  return `${block.type} (${block.id})`;
}

export function formatAnnotationsForChat(
  doc: ScratchpadDocument,
  onlyUnresolved = true,
): string {
  const blocksById = new Map(doc.blocks.map((b) => [b.id, b]));
  const notes = doc.annotations.filter((a) =>
    onlyUnresolved ? !a.resolved : true,
  );

  const lines: string[] = [];
  lines.push(`Notes from Scratchpad "${doc.title}":`);

  if (notes.length > 0) {
    for (const note of notes) {
      const target = blockLabel(blocksById.get(note.blockId), note.blockId);
      const anchor = formatAnchorLabel(note.anchor);
      const prefix = anchor ? `[${target} — ${anchor}]` : `[${target}]`;
      const imgSuffix =
        note.images && note.images.length > 0
          ? ` (${note.images.length} screenshot${note.images.length === 1 ? "" : "s"}: ${note.images.join(", ")})`
          : "";
      lines.push(`- ${prefix} ${note.body}${imgSuffix}`);
    }
  }

  // Include interactive selections and checklist status
  for (const block of doc.blocks) {
    if (block.type === "decision" && block.selectedOptionId) {
      const opt = block.options.find((o) => o.id === block.selectedOptionId);
      if (opt) {
        lines.push(
          `- [${blockLabel(block, block.id)}] Selected option: ${opt.name}`,
        );
      }
    } else if (block.type === "checklist" && notes.length === 0) {
      const done = block.items.filter((i) => i.status === "done");
      if (done.length > 0) {
        lines.push(
          `- [${blockLabel(block, block.id)}] Checked done (${done.length}/${block.items.length}): ${done.map((i) => i.title).join("; ")}`,
        );
      }
    }
  }

  return lines.join("\n");
}

export function summarizeDocumentForAgent(doc: ScratchpadDocument): string {
  const unresolved = doc.annotations.filter((a) => !a.resolved);
  const resolved = doc.annotations.filter((a) => a.resolved);
  const blocksById = new Map(doc.blocks.map((b) => [b.id, b]));

  const out: string[] = [];
  out.push(
    `# Scratchpad: ${doc.title} (rev ${doc.revision}, ${doc.blocks.length} block(s))`,
  );
  if (doc.subtitle) out.push(doc.subtitle);

  out.push("");
  out.push("## Blocks");
  for (const block of doc.blocks) {
    const label = blockLabel(block, block.id);
    if (block.type === "checklist") {
      const done = block.items.filter((i) => i.status === "done").length;
      out.push(`- **${label}**: ${done}/${block.items.length} done`);
      for (const item of block.items) {
        out.push(`  - [${item.status}] (${item.id}) ${item.title}`);
      }
    } else if (block.type === "decision") {
      const picked = block.selectedOptionId
        ? block.options.find((o) => o.id === block.selectedOptionId)?.name ??
          block.selectedOptionId
        : "none";
      const weights = block.criteria
        .map((c) => `${c.label}=${c.weight}`)
        .join(", ");
      out.push(`- **${label}**: selected=${picked}; weights: ${weights}`);
    } else if (block.type === "html") {
      const stateKeys = block.state ? Object.keys(block.state) : [];
      out.push(
        `- **${label}**: html${block.fullBleed ? " (fullBleed)" : ""}${
          stateKeys.length > 0 ? `; state=${JSON.stringify(block.state)}` : ""
        }`,
      );
    } else {
      out.push(`- **${label}**`);
    }
  }

  out.push("");
  out.push(`## Unresolved annotations (${unresolved.length})`);
  if (unresolved.length === 0) {
    out.push("_None_");
  } else {
    for (const a of unresolved) {
      const target = blockLabel(blocksById.get(a.blockId), a.blockId);
      const anchor = formatAnchorLabel(a.anchor);
      const imgSuffix =
        a.images && a.images.length > 0
          ? ` [screenshots: ${a.images.join(", ")}]`
          : "";
      out.push(
        `- (${a.id}) [${target}${anchor ? ` — ${anchor}` : ""}] (${a.author}): ${a.body}${imgSuffix}`,
      );
    }
  }

  if (resolved.length > 0) {
    out.push("");
    out.push(`## Resolved annotations (${resolved.length})`);
    for (const a of resolved.slice(-10)) {
      const target = blockLabel(blocksById.get(a.blockId), a.blockId);
      out.push(`- (${a.id}) [${target}]: ${a.body}`);
    }
  }

  return out.join("\n");
}
