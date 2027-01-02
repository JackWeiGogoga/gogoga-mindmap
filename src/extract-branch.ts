/**
 * 把选中的分支拆分为新建脑图文件的纯逻辑模块（不依赖 obsidian / DOM，便于单测）。
 */

import { mapLines, plainText, splitMarkers } from "./inline";
import { isStructure } from "./layout";
import {
  convertAllKinds,
  DEFAULT_STYLE,
  frontmatterValue,
  normalizeKinds,
  serializeMarkdown,
  setFrontmatterValue,
  unquoteMarkerHtml,
} from "./markdown";
import {
  type BranchLayout,
  cloneTree,
  createNode,
  type DocStyle,
  eachRelEnd,
  fileChildren,
  fixTopics,
  isSummaryTopic,
  type MindDoc,
  type MindNode,
  normalizeBoxes,
  ownLayout,
  removeNode,
  topicsOf,
  walkAll,
} from "./model";
import { BACKGROUND_KEY } from "./theme";

export type ExtractOriginalAction = "replace" | "delete" | "keep";
export type ExtractBranchProblem = "readonly" | "root" | "multi" | "summaryTopic" | "unsupported";

export const VISUAL_FRONTMATTER_KEYS = [
  "mindmap-theme",
  "mindmap-structure",
  "mindmap-background",
  "mindmap-edge",
  "mindmap-edge-dash",
  "mindmap-edge-corner",
] as const;

const FRONTMATTER_KEY = "mindmap";
const ICON_KEY = "icon";
const BAD_FILE_CHARS_RE = /[\\/:*?"<>|#^[\]]/;
const BAD_FILE_CHARS_G = /[\\/:*?"<>|#^[\]]+/g;
const TASK_LEAD_RE = /^\[( |x|X)\]\s+/;
const MAX_FILENAME_CHARS = 120;

function hasControlChar(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) < 0x20) return true;
  }
  return false;
}

function replaceControlChars(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    out += s.charCodeAt(i) < 0x20 ? " " : s[i];
  }
  return out;
}

export function extractBranchProblem(opts: {
  editable: boolean;
  locked?: boolean;
  supported: boolean;
  selectedCount: number;
  node: MindNode | null;
}): ExtractBranchProblem | null {
  if (!opts.supported) return "unsupported";
  if (!opts.editable || opts.locked) return "readonly";
  if (opts.selectedCount > 1) return "multi";
  if (!opts.node || !opts.node.parent) return "root";
  if (isSummaryTopic(opts.node)) return "summaryTopic";
  return null;
}

function unwrapInlineDelims(text: string): string {
  return text
    .replace(/\$([^$\n]+)\$/g, "$1")
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "$1")
    .replace(/(?<!\w)_([^_\n]+)_(?!\w)/g, "$1");
}

function sanitizeFileNameBody(raw: string): string {
  return replaceControlChars(raw)
    .replace(BAD_FILE_CHARS_G, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "");
}

function truncateCodePoints(s: string, max: number): string {
  const chars = [...s];
  if (chars.length <= max) return s;
  return chars.slice(0, max).join("").replace(/[.\s]+$/g, "");
}

/** 从节点文字提取安全的默认文件名（去掉行内格式、任务框与文件名非法字符；为空时退回 fallback） */
export function suggestExtractFileName(nodeText: string, fallback: string): string {
  let s = nodeText.trim().replace(TASK_LEAD_RE, "");
  const split = splitMarkers(s);
  s = split.rest.replace(TASK_LEAD_RE, "");
  for (let i = 0; i < 4; i++) {
    const next = unwrapInlineDelims(plainText(s));
    if (next === s) break;
    s = next;
  }
  const clean = truncateCodePoints(sanitizeFileNameBody(s), MAX_FILENAME_CHARS);
  if (clean) return clean;
  return truncateCodePoints(sanitizeFileNameBody(fallback), MAX_FILENAME_CHARS) || fallback;
}

export function validateExtractFileName(raw: string): { ok: true; name: string } | { ok: false; reason: "empty" | "invalidChars" } {
  const name = raw.replace(/[\r\n]+/g, " ").trim().replace(/\.md$/i, "").trim();
  if (!name || /^\.+$/.test(name)) return { ok: false, reason: "empty" };
  if (hasControlChar(name) || BAD_FILE_CHARS_RE.test(name) || /^\.|\.$/.test(name)) return { ok: false, reason: "invalidChars" };
  return { ok: true, name };
}

export function resolveUniqueFileName(baseName: string, exists: (candidate: string) => boolean): string {
  if (!exists(baseName)) return baseName;
  for (let i = 1; ; i++) {
    const candidate = `${baseName} ${i}`;
    if (!exists(candidate)) return candidate;
  }
}

export function formatExtractTargetPath(folderPath: string, fileName: string): string {
  const cleanFolder = folderPath.trim().replace(/^\/+|\/+$/g, "");
  return cleanFolder ? `${cleanFolder}/${fileName}.md` : `${fileName}.md`;
}

/** 构造新脑图的 frontmatter：始终含 mindmap: true，遵循 listIcon，仅继承视觉类字段 */
export function buildExtractedFrontmatter(opts: {
  sourceFrontmatter: string;
  listIcon: string;
  branchLayout?: BranchLayout;
}): string {
  let fm = setFrontmatterValue("", FRONTMATTER_KEY, "true");
  const icon = opts.listIcon.trim();
  if (icon) fm = setFrontmatterValue(fm, ICON_KEY, icon);

  for (const key of VISUAL_FRONTMATTER_KEYS) {
    const val = frontmatterValue(opts.sourceFrontmatter, key);
    if (val === null || val === "") continue;
    if (key === BACKGROUND_KEY) {
      fm = setFrontmatterValue(fm, key, `"${val.replace(/"/g, "")}"`);
    } else {
      fm = setFrontmatterValue(fm, key, val);
    }
  }

  if (opts.branchLayout) {
    const mapped = opts.branchLayout === "fishbone" ? "fishbone-right" : opts.branchLayout;
    if (isStructure(mapped)) fm = setFrontmatterValue(fm, "mindmap-structure", mapped);
  }
  return fm;
}

/** 清理子树里指向外部或已不存在目标的关联线、跨级概要，以及不再被引用的孤立 id= */
export function pruneSubtreeLinks(root: MindNode): void {
  // 两阶段清理（与 src/model.ts 的 pruneRels 一致）：
  // 1) 先清掉挂在新根上或目标节点已不在子树内的跨分支概要，再收集存活端点 anchor，防止指向已失效 _xsumN 的外链漏删；
  // 2) 过滤悬空 / 自指关联线，清理无引用的孤立 id=（有出线的非节点端点保留 id= 以区分归属）。
  const nonRootNodeAnchors = new Set<string>();
  walkAll(root, (n) => {
    if (n !== root && n.anchor) nonRootNodeAnchors.add(n.anchor);
  });
  walkAll(root, (n) => {
    if (n === root) n.xsummary = undefined;
    else if (n.xsummary && !nonRootNodeAnchors.has(n.xsummary.to)) n.xsummary = undefined;
  });

  const anchors = new Set<string>();
  eachRelEnd(root, (h) => {
    if (h.anchor) anchors.add(h.anchor);
  });

  const targets = new Set<string>();
  eachRelEnd(root, (h, end) => {
    if (end.kind === "node" && end.node.xsummary) targets.add(end.node.xsummary.to);
    if (h.rels) {
      h.rels = h.rels.filter((r) => anchors.has(r.to) && r.to !== h.anchor);
      if (!h.rels.length) h.rels = undefined;
      for (const r of h.rels ?? []) targets.add(r.to);
    }
  });

  eachRelEnd(root, (h, end) => {
    if (h.anchor && !targets.has(h.anchor) && (end.kind === "node" || !h.rels)) h.anchor = undefined;
  });
}

function refreshSubtreeDepth(node: MindNode, depth = 0): void {
  node.depth = depth;
  for (const h of node.hiddenFirst ?? []) refreshSubtreeDepth(h, depth + 1);
  for (const c of node.children) {
    refreshSubtreeDepth(c, depth + 1);
    for (const h of c.hiddenAfter ?? []) refreshSubtreeDepth(h, depth + 1);
  }
  for (const t of topicsOf(node)) refreshSubtreeDepth(t, depth);
}

function hasRootOnlyMarkers(root: MindNode): boolean {
  return !!(
    root.color ||
    root.borderColor ||
    root.borderWidth !== undefined ||
    root.borderStyle ||
    root.width !== undefined ||
    root.textScale !== undefined ||
    root.imgSide ||
    root.callout !== undefined ||
    root.calloutColor ||
    root.table ||
    root.progress ||
    root.anchor ||
    root.rels?.length ||
    (root.numbered && (root.numStyle !== undefined || !fileChildren(root).length))
  );
}

function needsHeadingRoot(root: MindNode, fileName: string): boolean {
  return root.text.trim() !== fileName.trim() || hasRootOnlyMarkers(root);
}

function promoteToH1(root: MindNode): void {
  if (root.kind === "list") {
    root.text = root.text.replace(/(^|[ \t])(#+)$/, "$1\\$2");
    root.hardBreak = undefined;
    root.bullet = "";
  }
  root.kind = "heading";
  root.level = 1;
}

export interface RebaseLinksOptions {
  /** 链接里的路径（没解码过的已经解码）在新笔记里该怎么写；在新笔记里照样找得到同一个文件就返回 null（不改） */
  retarget: (path: string, wiki: boolean) => string | null;
  /** 只写了 #… 的链接，指的东西有没有一起搬过来 */
  hasSubpath: (subpath: string) => boolean;
  /** 原笔记在新笔记里的写法（[[…]] 里的、(…) 里的）；原来不在笔记里（白板的文本卡片）就是 null */
  source: { wiki: string; md: string } | null;
}

const LINKS_RE = /(`+)[^`\n](?:.*?[^`])?\1(?!`)|(!?)\[\[([^\]|\n]*?)(\\?\|[^\]\n]*)?\]\]|(\]\()(<[^>\n]+>|[^)\s]+)(?=[)\s])/g;

const decodePath = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
const encodePath = (s: string) => s.replace(/[%\s()<>]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));

/** 分支搬到新笔记以后，相对路径、同名文件、[[#…]] 指的东西就变了：改成在新笔记里还指向原来那个。代码里的不动 */
export function rebaseLinks(md: string, o: RebaseLinksOptions): string {
  let fence: string | null = null;
  return md
    .split("\n")
    .map((line) => {
      const f = /^[ \t>]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)*(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence) {
        if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null;
        return line;
      }
      if (f && !(f[1][0] === "`" && f[2].includes("`"))) {
        fence = f[1];
        return line;
      }
      return line.replace(LINKS_RE, (all: string, code: string | undefined, bang: string, target: string | undefined, alias: string | undefined, open: string | undefined, dest: string | undefined) => {
        if (code) return all;
        const wiki = target !== undefined;
        const angled = !wiki && dest!.startsWith("<");
        const raw = wiki ? target : angled ? dest!.slice(1, -1) : dest!;
        if (!wiki && /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) return all;
        const at = raw.indexOf("#");
        const path = at < 0 ? raw : raw.slice(0, at);
        const sub = at < 0 ? "" : raw.slice(at);
        let next: string | null;
        if (path.trim()) next = o.retarget(wiki ? path.trim() : decodePath(path), wiki);
        else next = o.source && sub.length > 1 && !o.hasSubpath(wiki ? sub : decodePath(sub)) ? (wiki ? o.source.wiki : o.source.md) : null;
        if (next === null) return all;
        // [[#甲]] 显示成「甲」，补上笔记名以后照样显示「甲」。表格里的 | 要转义
        const label = alias ?? (!path.trim() && !bang ? `${/^\s*\|/.test(line) ? "\\" : ""}|${sub.replace(/^#\^?/, "").replace(/#/g, " > ")}` : "");
        if (wiki) return `${bang}[[${next}${sub}${label}]]`;
        return angled ? `${open}<${next}${sub}>` : `${open}${encodePath(next)}${sub}`;
      });
    })
    .join("\n");
}

export interface BuildExtractedOptions {
  node: MindNode;
  sourceFrontmatter: string;
  fileName: string;
  listIcon: string;
  newMapFormat: "heading" | "list";
  style?: Partial<DocStyle>;
  /** 原分支随后要删掉：只框着它一个的外框标题、只括着它一个的概要文字也收进新脑图，不然两边都没有了 */
  removing?: boolean;
}

export function buildExtractedDoc(opts: BuildExtractedOptions): MindDoc {
  const newRoot = cloneTree(opts.node, null);
  const branchLayout = ownLayout(opts.node);

  // 清理新根节点不适用的标记与原位置上下文（保留 hiddenFirst 作为隐藏子节点，丢弃原图兄弟 hiddenAfter）
  if (opts.removing) {
    const { box, summary } = opts.node;
    if (box?.title && box.span <= 1) newRoot.note = [box.title, newRoot.note].filter(Boolean).join("\n\n");
    if (summary?.text && !summary.topic && summary.span <= 1) {
      newRoot.children.push(createNode({ parent: newRoot, text: mapLines(unquoteMarkerHtml(summary.text), (l) => l.trim()), kind: newRoot.children[newRoot.children.length - 1]?.kind ?? "list" }));
    }
  }
  newRoot.parent = null;
  newRoot.depth = 0;
  newRoot.lead = "";
  newRoot.side = undefined;
  newRoot.float = undefined;
  newRoot.frame = undefined;
  newRoot.box = undefined;
  newRoot.summary = undefined;
  newRoot.xsummary = undefined;
  newRoot.folded = false;
  newRoot.foldId = undefined;
  newRoot.hidden = undefined;
  newRoot.hiddenAfter = undefined;
  newRoot.topicOf = undefined;
  newRoot.topicSpan = undefined;
  newRoot.layout = undefined;
  newRoot.review = undefined;
  newRoot.reviewId = undefined;
  newRoot.markerGap = undefined;
  newRoot.blockId = undefined;

  refreshSubtreeDepth(newRoot, 0);
  pruneSubtreeLinks(newRoot);

  const frontmatter = buildExtractedFrontmatter({
    sourceFrontmatter: opts.sourceFrontmatter,
    listIcon: opts.listIcon,
    branchLayout,
  });

  const style: DocStyle = {
    ...DEFAULT_STYLE,
    ...opts.style,
    headingsOnly: undefined,
    foldIds: undefined,
    listRoot: opts.newMapFormat === "list" || undefined,
  };

  if (opts.newMapFormat === "heading") {
    promoteToH1(newRoot);
    const newDoc: MindDoc = { root: newRoot, frontmatter, preamble: "", rootFromHeading: true, style };
    normalizeKinds(newDoc);
    convertAllKinds(newDoc, "heading");
    normalizeKinds(newDoc);
    return newDoc;
  }

  // list 写法：若根节点文字与文件名不同，或带样式/备注标记/锚点/关联线等必须落盘在标题标记行上的信息，
  // 用一级标题保留根节点完整内容与标记，子树全部转为列表；否则用文件名作根节点、整篇纯列表。
  if (needsHeadingRoot(newRoot, opts.fileName)) {
    promoteToH1(newRoot);
    const newDoc: MindDoc = { root: newRoot, frontmatter, preamble: "", rootFromHeading: true, style };
    convertAllKinds(newDoc, "list");
    return newDoc;
  }

  newRoot.kind = "heading";
  newRoot.level = 0;
  newRoot.hardBreak = undefined;
  newRoot.bullet = "";
  const newDoc: MindDoc = { root: newRoot, frontmatter, preamble: "", rootFromHeading: false, style };
  convertAllKinds(newDoc, "list");
  return newDoc;
}

export function buildExtractedMarkdown(opts: BuildExtractedOptions): string {
  return serializeMarkdown(buildExtractedDoc(opts));
}

function shrinkCoveringGroups(parent: MindNode, idx: number): void {
  parent.children.forEach((s, i) => {
    if (i >= idx) return;
    if (s.box && i + s.box.span > idx) {
      s.box.span = Math.max(1, s.box.span - 1);
      s.box.raw = undefined;
    }
    if (s.summary && i + s.summary.span > idx) {
      s.summary.span = Math.max(1, s.summary.span - 1);
      s.summary.raw = undefined;
    }
  });
}

function handStartingGroupsToNext(node: MindNode, parent: MindNode, idx: number): void {
  const next = parent.children[idx + 1];
  if (!next) return;
  if (node.box && node.box.span > 1 && !next.box) {
    next.box = { ...node.box, span: node.box.span - 1, raw: undefined };
    node.box = undefined;
  }
  if (node.summary && node.summary.span > 1 && !next.summary) {
    next.summary = { ...node.summary, span: node.summary.span - 1, raw: undefined };
    if (next.summary.topic) next.summary.topic.topicOf = next;
    node.summary = undefined;
  }
}

/** 按用户选择的原节点处理方式更新原脑图树（由调用方在单次 render + notify 内提交以支持单次撤销） */
export function applyOriginalAfterExtract(
  doc: MindDoc,
  node: MindNode,
  action: ExtractOriginalAction,
  linkText: string,
  hooks?: { retargetCrosses?: (victims: MindNode[]) => void },
): { changed: boolean; nextSelected: MindNode } {
  if (action === "keep") return { changed: false, nextSelected: node };

  if (action === "replace") {
    const victims = [...node.children, ...(node.hiddenFirst ?? [])];
    if (victims.length) hooks?.retargetCrosses?.(victims);
    node.text = linkText;
    node.children = [];
    node.hiddenFirst = undefined;
    node.folded = false;
    node.foldId = undefined;
    node.note = "";
    node.tail = "";
    node.table = undefined;
    node.progress = undefined;
    node.numbered = undefined;
    node.numStyle = undefined;
    node.layout = undefined;
    node.imgSide = undefined;
    pruneSubtreeLinks(doc.root);
    normalizeBoxes(doc.root);
    fixTopics(doc.root);
    return { changed: true, nextSelected: node };
  }

  // delete
  if (!node.parent) return { changed: false, nextSelected: node };
  const parent = node.parent;
  const idx = parent.children.indexOf(node);
  if (idx < 0) return { changed: false, nextSelected: node };

  hooks?.retargetCrosses?.([node]);
  shrinkCoveringGroups(parent, idx);
  handStartingGroupsToNext(node, parent, idx);
  removeNode(node);
  pruneSubtreeLinks(doc.root);
  normalizeBoxes(doc.root);
  fixTopics(doc.root);

  const nextSelected = parent.children[Math.min(Math.max(0, idx), parent.children.length - 1)] ?? parent;
  return { changed: true, nextSelected };
}
