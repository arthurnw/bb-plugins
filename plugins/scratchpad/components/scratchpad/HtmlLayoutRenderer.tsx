import {
  createElement,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { AnnotationAnchor } from "@/lib/schema";

const ALLOWED_TAGS = new Set([
  "div",
  "section",
  "article",
  "header",
  "footer",
  "main",
  "aside",
  "nav",
  "details",
  "summary",
  "hr",
  "br",
  "span",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "blockquote",
  "pre",
  "code",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "ins",
  "mark",
  "small",
  "sub",
  "sup",
  "kbd",
  "abbr",
  "time",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "figure",
  "figcaption",
  "a",
]);

const VOID_TAGS = new Set(["br", "hr"]);

const UNSAFE_CSS_VALUE = /(?:url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:)/i;

function parseSafeStyle(raw: string): CSSProperties {
  const result: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const colon = part.indexOf(":");
    if (colon <= 0) continue;
    const prop = part.slice(0, colon).trim();
    const val = part.slice(colon + 1).trim();
    if (!prop || !val) continue;
    if (UNSAFE_CSS_VALUE.test(val)) continue;
    if (prop.startsWith("--")) {
      result[prop] = val;
    } else {
      const camel = prop.replace(/-([a-z])/g, (_, ch: string) =>
        ch.toUpperCase(),
      );
      result[camel] = val;
    }
  }
  return result as CSSProperties;
}

function sanitizeScopedCss(raw: string, scopeAttr: string): string {
  // Strip @import, expression(), javascript:, and url(...) to keep CSS self-contained and safe
  const cleaned = raw
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\s*\([^)]*\)/gi, "")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/javascript:/gi, "");
  // CSS nesting scopes every selector inside the canvas root so styles cannot leak to BB chrome
  return `[data-scratchpad-canvas="${scopeAttr}"] {\n${cleaned}\n}`;
}

function normalizeBlockTags(html: string): string {
  // HTML5 DOMParser does not recognize self-closing custom tags like <block id="x" />
  return html.replace(/<block\b([^>]*?)\/>/gi, "<block$1></block>");
}

function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("#")
  );
}

interface HtmlLayoutRendererProps {
  layout: string;
  scopeId: string;
  renderBlock: (
    blockId: string,
    opts: { framed: boolean },
  ) => ReactNode;
  onAnnotateCanvas: (
    anchor: AnnotationAnchor,
    point?: { x: number; y: number },
  ) => void;
}

export function extractReferencedBlockIds(layout: string): Set<string> {
  const ids = new Set<string>();
  const re = /<block\b[^>]*\bid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s/>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(layout)) !== null) {
    const id = match[1] ?? match[2] ?? match[3];
    if (id) ids.add(id);
  }
  return ids;
}

export function HtmlLayoutRenderer({
  layout,
  scopeId,
  renderBlock,
  onAnnotateCanvas,
}: HtmlLayoutRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectionInfo, setSelectionInfo] = useState<{
    quote: string;
    point: { x: number; y: number };
  } | null>(null);

  const safeScopeId = scopeId.replace(/[^a-zA-Z0-9_-]/g, "");

  const parsed = useMemo(() => {
    const normalized = normalizeBlockTags(layout);
    const doc = new DOMParser().parseFromString(normalized, "text/html");
    const styleTexts: string[] = [];
    for (const styleEl of Array.from(doc.querySelectorAll("style"))) {
      if (styleEl.textContent) {
        styleTexts.push(sanitizeScopedCss(styleEl.textContent, safeScopeId));
      }
      styleEl.remove();
    }

    let keyCounter = 0;

    function convertNode(node: Node): ReactNode {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return null;
      }

      const el = node as Element;
      const tag = el.tagName.toLowerCase();

      if (tag === "block") {
        const blockId = el.getAttribute("id")?.trim();
        if (!blockId) return null;
        const framed =
          el.hasAttribute("framed") &&
          el.getAttribute("framed") !== "false";
        return (
          <div key={`block-${blockId}-${keyCounter++}`}>
            {renderBlock(blockId, { framed })}
          </div>
        );
      }

      if (!ALLOWED_TAGS.has(tag)) {
        return null;
      }

      const props: Record<string, unknown> = {
        key: `el-${keyCounter++}`,
      };

      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const value = attr.value;

        if (name.startsWith("on")) continue;
        if (name === "class") {
          props.className = value;
        } else if (name === "style") {
          props.style = parseSafeStyle(value);
        } else if (name === "colspan") {
          const n = Number(value);
          if (Number.isFinite(n)) props.colSpan = n;
        } else if (name === "rowspan") {
          const n = Number(value);
          if (Number.isFinite(n)) props.rowSpan = n;
        } else if (name === "open" && tag === "details") {
          props.open = value !== "false";
        } else if (name === "href" && tag === "a") {
          if (isSafeHref(value)) {
            props.href = value;
            if (!value.startsWith("#")) {
              props.target = "_blank";
              props.rel = "noopener noreferrer";
            }
          }
        } else if (
          name === "id" ||
          name === "title" ||
          name.startsWith("aria-") ||
          name.startsWith("data-")
        ) {
          props[name] = value;
        }
      }

      if (VOID_TAGS.has(tag)) {
        return createElement(tag, props);
      }

      const children: ReactNode[] = [];
      for (const child of Array.from(el.childNodes)) {
        const rendered = convertNode(child);
        if (rendered !== null && rendered !== undefined && rendered !== "") {
          children.push(rendered);
        }
      }

      return createElement(tag, props, ...children);
    }

    const nodes = Array.from(doc.body.childNodes)
      .map(convertNode)
      .filter((n) => n !== null && n !== undefined);

    return {
      scopedCss: styleTexts.join("\n"),
      nodes,
    };
  }, [layout, safeScopeId, renderBlock]);

  function captureSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !containerRef.current || sel.rangeCount === 0) {
      setSelectionInfo(null);
      return;
    }
    const anchorNode = sel.anchorNode;
    if (!anchorNode || !containerRef.current.contains(anchorNode)) {
      setSelectionInfo(null);
      return;
    }
    // Let blocks handle their own selections (e.g. markdown/code blocks)
    const parentEl =
      anchorNode.nodeType === Node.ELEMENT_NODE
        ? (anchorNode as Element)
        : anchorNode.parentElement;
    if (parentEl?.closest("[data-scratchpad-block]")) {
      setSelectionInfo(null);
      return;
    }
    const text = sel.toString().trim();
    if (text.length >= 2) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setSelectionInfo({
        quote: text.slice(0, 500),
        point: {
          x: rect.left + rect.width / 2,
          y: rect.bottom,
        },
      });
    } else {
      setSelectionInfo(null);
    }
  }

  return (
    <div
      ref={containerRef}
      data-scratchpad-canvas={safeScopeId}
      onMouseUp={captureSelection}
      onKeyUp={captureSelection}
      className="scratchpad-canvas space-y-3 text-sm leading-relaxed text-foreground"
    >
      {parsed.scopedCss && <style>{parsed.scopedCss}</style>}

      {selectionInfo && (
        <div
          style={{
            position: "fixed",
            left: Math.max(
              12,
              Math.min(
                (typeof window !== "undefined" ? window.innerWidth : 1200) - 240,
                selectionInfo.point.x - 90,
              ),
            ),
            top: Math.max(12, selectionInfo.point.y + 8),
            zIndex: 45,
          }}
          className="flex items-center gap-1.5 rounded-md border border-primary/50 bg-card px-2 py-1 text-xs shadow-lg"
        >
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-6 shrink-0 gap-1 px-2 text-[11px]"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const info = selectionInfo;
              setSelectionInfo(null);
              window.getSelection()?.removeAllRanges();
              onAnnotateCanvas({ kind: "quote", quote: info.quote }, info.point);
            }}
          >
            <Icon name="MessageSquarePlus" className="size-3" />
            Annotate quote
          </Button>
        </div>
      )}

      {parsed.nodes}
    </div>
  );
}
