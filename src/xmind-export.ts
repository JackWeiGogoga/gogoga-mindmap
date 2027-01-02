/**
 * 导出成 .xmind（XMind Zen / 2020 之后的格式：zip 包里一个 content.json，图片放 resources/）。
 * 字段照 XMind 官方的 xmind-generator 和 xmind-model；读取在 xmind.ts。
 * 这里只管把图换成 XMind 的数据、打包；图片文件由宿主读（loadImage），方便单测。
 */
import { t } from "./i18n";
import { highlightColor } from "./format";
import { IMAGE_MIN_WIDTH, isPdfCrop, mayBeMap, mediaKind, plainText, splitMarkers } from "./inline";
import { floatDefault, type Structure } from "./layout";
import { panelRoles } from "./layout-panels";
import { NO_FILL, unescapeNote, unquoteMarkerHtml } from "./markdown";
import { type Boundary, boxGroups, type BranchLayout, type RelHolder, isFloatTopic, MindDoc, MindNode, numberLabel, ownLayout, summaryGroups } from "./model";
import { HTML_FORMAT_GROUP, HTML_FORMAT_TAGS, TOKEN_RE } from "./tokens";

/** 读好的图片：XMind 认得的格式（png / jpg / gif），宽高是原图的像素 */
export interface XmindImageFile {
  data: Uint8Array;
  ext: string;
  width: number;
  height: number;
}

export interface XmindExportOptions {
  /** 工作表的名字（笔记名） */
  title: string;
  structure: Structure;
  loadImage: (link: string) => Promise<XmindImageFile | null>;
  /** 没单独设宽度的图片在图上最宽多少（和脑图里的缩略图一样，高度最多是它的 3/4） */
  thumbWidth?: number;
  /** 图片宽度的上限（设置里的） */
  maxWidth?: number;
}

/** 带不过去、或者换了样子的内容，按条数统计，导出完提示用户 */
export interface XmindExportLost {
  /** 节点里的第二张及以后的图片：一个主题只能放一张，放成了子主题 */
  moreImages: number;
  /** 读不到、转不了的图片 */
  images: number;
  noteImages: number;
  tables: number;
  math: number;
  /** 视频、音频、嵌入的脑图、PDF 截图：只留名字 */
  media: number;
  /** 指向别的笔记、文件的链接：别人电脑上打不开，只留文字 */
  links: number;
  /** 跨分支概要、框住几个自由主题的外框：XMind 没有 */
  summaries: number;
  /** 连着跨分支概要（或自由主题普通概要）的关联线 */
  summaryRels: number;
  frames: number;
  /** 连着那种外框的关联线：外框没有了，线也没处连 */
  frameRels: number;
  /** 框图：没有核对过 XMind 里的对应结构，换成了逻辑图（整张图、分支、自由主题各算一处） */
  panels: number;
}

const LOST_KEYS = ["moreImages", "images", "noteImages", "tables", "math", "media", "links", "summaries", "summaryRels", "frames", "frameRels", "panels"] as const;

/** 导出后提示里列的内容；都带过去了返回空串 */
export function describeExportLost(lost: XmindExportLost): string {
  const items = LOST_KEYS.filter((k) => lost[k] > 0).map((k) => t(`xmind.export.${k}`, { n: lost[k] }));
  return items.length ? t("xmind.export.lost", { items: items.join(t("xmind.lost.sep")) }) : "";
}

const STRUCTURE_CLASS: Record<Structure, string> = {
  "logic-right": "org.xmind.ui.logic.right",
  "logic-left": "org.xmind.ui.logic.left",
  // 官方 xmind-model 的结构表里没有括号图；这两个标识照几个开源的 XMind 读写工具，没在 XMind 里核对过
  "brace-right": "org.xmind.ui.brace.right",
  "brace-left": "org.xmind.ui.brace.left",
  mindmap: "org.xmind.ui.map.unbalanced",
  "org-down": "org.xmind.ui.org-chart.down",
  "org-up": "org.xmind.ui.org-chart.up",
  "tree-right": "org.xmind.ui.tree.right",
  "timeline-h": "org.xmind.ui.timeline.horizontal.down",
  "timeline-h-alt": "org.xmind.ui.timeline.horizontal",
  // XMind 的纵向时间轴只有一种，左右交错
  "timeline-v-right": "org.xmind.ui.timeline.vertical",
  "timeline-v-left": "org.xmind.ui.timeline.vertical",
  "timeline-v-alt": "org.xmind.ui.timeline.vertical",
  "timeline-v-both": "org.xmind.ui.timeline.vertical",
  "fishbone-left": "org.xmind.ui.fishbone.leftHeaded",
  "fishbone-right": "org.xmind.ui.fishbone.rightHeaded",
  // 官方 xmind-model 的结构表里没有树状表格，这个标识没在 XMind 里核对过
  table: "org.xmind.ui.treetable",
  // XMind 里标题在顶部的树状表格是另一个标识，没核对过；先按普通的树状表格导出
  "table-top": "org.xmind.ui.treetable",
  // 没有核对过的对应结构，按逻辑图导出，导出后提示（XmindExportLost.panels）
  panels: "org.xmind.ui.logic.right",
};
const classOf = (s: BranchLayout | Structure) => STRUCTURE_CLASS[s === "fishbone" ? "fishbone-left" : s];

/** 颜色名 → 色值，和 styles.css 里的 --mm-c-* 一样 */
const NAMED: Record<string, string> = {
  red: "#f9a3a3",
  orange: "#fbc98d",
  yellow: "#f7e48e",
  green: "#a3e5a2",
  teal: "#93e3d6",
  blue: "#8edbf7",
  purple: "#d4b5f5",
  pink: "#f8b8da",
  gray: "#dcdce2",
};

function hexOf(color: string | undefined): string | null {
  if (!color) return null;
  const c = (NAMED[color] ?? color).toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(c)) return `#${[...c.slice(1)].map((x) => x + x).join("")}`;
  return /^#[0-9a-f]{6}/.test(c) ? c.slice(0, 7) : null;
}

/** 底色上的字用深色还是白色（和脑图里一样算）；不写的话 XMind 按它的主题来，浅底上可能是白字 */
function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? "#1f1f1f" : "#ffffff";
}

type Json = Record<string, unknown>;

function newXmindId(): string {
  return [...crypto.getRandomValues(new Uint8Array(13))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fillStyle(color: string | undefined): Json | undefined {
  // 无背景（%%none%%）
  if (color === NO_FILL) return { id: newXmindId(), properties: { "svg:fill": "none" } };
  const hex = hexOf(color);
  return hex ? { id: newXmindId(), properties: { "svg:fill": hex, "fill-pattern": "solid", "fo:color": textOn(hex) } } : undefined;
}

interface ImageRef {
  link: string;
  width: number | null;
  /** 图片前面有文字：放在文字后面 */
  after: boolean;
}

/** 一段行内 Markdown 换成纯文字时，顺手收集的东西 */
interface Flat {
  images: ImageRef[];
  href?: string;
  /** 跳到这张图里别的节点：[[#标题]]、[[#^块id]] */
  jump?: string;
  math: number;
  media: number;
  links: number;
}
const newFlat = (): Flat => ({ images: [], math: 0, media: 0, links: 0 });

const isWeb = (url: string) => /^(https?|mailto|file|ftp):/i.test(url);
const lastSeg = (s: string) => s.slice(s.lastIndexOf("|") + 1).trim();

/**
 * 行内 Markdown → 纯文字。note 为真是备注：链接地址写在文字后面（备注里没有地方放超链接）；
 * 节点文字里第一个网址当主题的超链接，再有的才写在文字后面
 */
function flatten(text: string, out: Flat, note: boolean): string {
  const embed = (link: string, param: string | undefined, name: string, before: string): string => {
    if (isPdfCrop(link) || mediaKind(link) || (mayBeMap(link) && !/^(data|blob|app):/i.test(link))) {
      out.media++;
      return name;
    }
    const w = param && /^\d+$/.test(lastSeg(param)) ? Number(lastSeg(param)) : null;
    out.images.push({ link, width: w, after: !!plainText(before.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, "")).trim() });
    return note ? name : "";
  };
  const web = (label: string, url: string): string => {
    if (!note && !out.href) {
      out.href = url;
      return label;
    }
    return label === url ? label : `${label} (${url})`;
  };
  const inner = (s: string) => flatten(s, out, note);
  const flat = text.replace(TOKEN_RE, (...a: unknown[]) => {
    const m = a as (string | undefined)[];
    const all = m[0]!;
    // 倒数第二、三个参数里有匹配位置（没有命名分组时是倒数第二个）
    const at = a.find((x) => typeof x === "number") as number;
    const before = text.slice(0, at);
    if (m[1] !== undefined) return embed(m[1].trim(), m[2], m[1].split("/").pop()!.trim(), before);
    if (m[4] !== undefined) {
      const alt = (m[3] ?? "").replace(/\|\d+$/, "");
      let link = m[4];
      if (!/^[a-z][\w+.-]*:/i.test(link)) {
        try {
          link = decodeURI(link);
        } catch {
          // 不是合法的转义：原样
        }
      }
      return embed(link, /\|\d+$/.test(m[3] ?? "") ? m[3] : undefined, alt || link.split("/").pop()!, before);
    }
    if (m[5] !== undefined) {
      out.math++;
      return all;
    }
    if (m[6] !== undefined) {
      if (!note && m[6].startsWith("#") && !out.jump) out.jump = m[6].slice(1);
      else out.links++;
      return (m[7] ?? m[6].replace(/^#\^?/, "")).trim();
    }
    if (m[9] !== undefined) {
      const label = inner(m[8] ?? "");
      if (isWeb(m[9])) return web(label, m[9]);
      out.links++;
      return label;
    }
    if (m[12] !== undefined) return m[12];
    if (m[14] !== undefined) return inner(m[14].slice(highlightColor(m[14])?.length ?? 0));
    if (m[17] !== undefined) return all;
    if (m[18] !== undefined) return web(m[18], m[18]);
    if (m[19] !== undefined) {
      const attr = (k: string) => new RegExp(`(?:^|\\s)${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(m[19]!);
      const hit = attr("src");
      const src = hit?.[1] ?? hit?.[2] ?? "";
      const title = attr("title");
      if (!isWeb(src)) return "";
      return web(title?.[1] ?? title?.[2] ?? src, src);
    }
    if (m[20] !== undefined) return m[20];
    for (const i of [10, 11, 13, 15, 16, 22, 24, 25, 26, 28, 30, 31, 32, 34, 36, ...HTML_FORMAT_TAGS.map((_, n) => HTML_FORMAT_GROUP + n)]) if (m[i] !== undefined) return inner(m[i]);
    return all;
  });
  return flat;
}

const breaks = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/&nbsp;/gi, " ")
    .split("\n")
    .map((l) => l.replace(/[ \t]{2,}/g, " ").trim())
    .join("\n")
    .trim();

/** 节点文字：任务框换成 ☐ ☑，标记（emoji）照样留在文字里，哪个软件打开都看得到 */
function titleText(text: string, out: Flat): string {
  const { markers, rest } = splitMarkers(text);
  const task = /^\[( |x|X)\]\s+/.exec(rest);
  const body = breaks(flatten(task ? rest.slice(task[0].length) : rest, out, false));
  return [task ? (task[1] === " " ? "☐" : "☑") : "", ...markers, body].filter(Boolean).join(" ");
}

/** 备注：去掉格式记号和注释，列表、换行照留；代码块里的原样 */
export function noteToPlain(note: string, out: Flat = newFlat()): string {
  const src = unescapeNote(note)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/%%[\s\S]*?%%/g, "");
  let fence: string | null = null;
  const lines: string[] = [];
  for (const l of src.split("\n")) {
    const f = /^\s*(?:>\s*)*(`{3,}|~{3,})/.exec(l);
    if (f && (!fence || f[1].startsWith(fence))) {
      fence = fence ? null : f[1];
      continue;
    }
    if (fence) {
      lines.push(l);
      continue;
    }
    if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.includes("|")) continue;
    let s = l.replace(/^\s*(?:>\s?)+/, "").replace(/^\[![^\]]*\][+-]?\s*/, "").replace(/^\s*#{1,6}\s+/, "");
    if (/^\s*\|.*\|\s*$/.test(s)) {
      const cells = s.trim().slice(1, -1).split(/(?<!\\)\|/);
      lines.push(cells.map((c) => breaks(flatten(c.replace(/\\\|/g, "|"), out, true)).replace(/\n/g, " ")).join(" | "));
      continue;
    }
    const lead = /^\s*/.exec(s)![0];
    s = s.slice(lead.length).replace(/^((?:[-*+]|\d+[.)])\s+)\[( |x|X)\]\s+/, (_: string, b: string, c: string) => `${b}${c === " " ? "☐" : "☑"} `);
    lines.push(lead + flatten(s, out, true).replace(/<br\s*\/?>/gi, "\n").replace(/&nbsp;/gi, " ").trimEnd());
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export interface XmindExport {
  /** content.json 的内容 */
  sheets: Json[];
  /** resources/ 下的图片：包内路径 → 内容 */
  resources: Map<string, Uint8Array>;
  lost: XmindExportLost;
}

/** 整张图换成 XMind 的数据。隐藏的节点（%%hide%%）不带，和图上看到的一样 */
export async function docToXmind(doc: MindDoc, opts: XmindExportOptions): Promise<XmindExport> {
  const lost: XmindExportLost = { moreImages: 0, images: 0, noteImages: 0, tables: 0, math: 0, media: 0, links: 0, summaries: 0, summaryRels: 0, frames: 0, frameRels: 0, panels: 0 };
  const resources = new Map<string, Uint8Array>();
  const thumb = opts.thumbWidth ?? 240;
  const maxWidth = opts.maxWidth ?? 800;
  const ids = new Map<MindNode, string>();
  /** 外框、普通概要 → 写出去的 id：关联线连到它上面 */
  const boxIds = new Map<RelHolder, string>();
  const summaryIds = new Map<RelHolder, string>();
  const lostSummaries: RelHolder[] = [];
  const jumps: { topic: Json; target: string }[] = [];
  const frames = new Map<string, MindNode[]>();
  const loaded = new Map<string, Promise<{ src: string; width: number; height: number } | null>>();

  const load = (link: string) => {
    let p = loaded.get(link);
    if (!p) {
      p = opts
        .loadImage(link)
        .catch(() => null)
        .then((f) => {
          if (!f || !(f.width > 0) || !(f.height > 0)) return null;
          const path = `resources/${newXmindId()}.${f.ext}`;
          resources.set(path, f.data);
          return { src: `xap:${path}`, width: f.width, height: f.height };
        });
      loaded.set(link, p);
    }
    return p;
  };
  /** 主题上的图片；尺寸和脑图里看到的一样大 */
  const imageJson = async (ref: ImageRef, root: boolean, side: boolean): Promise<Json | null> => {
    const f = await load(ref.link);
    if (!f) return null;
    let w: number;
    if (ref.width) w = Math.max(IMAGE_MIN_WIDTH, Math.min(maxWidth, ref.width));
    else {
      const box = root ? (thumb * 4) / 3 : thumb;
      w = Math.min(f.width, box, (thumb * 0.75 * f.width) / f.height);
    }
    const width = Math.max(1, Math.round(w));
    const align = side ? (ref.after ? "right" : "left") : ref.after ? "bottom" : "top";
    return { src: f.src, width, height: Math.max(1, Math.round((width * f.height) / f.width)), align };
  };
  const tally = (f: Flat) => {
    lost.math += f.math;
    lost.media += f.media;
    lost.links += f.links;
  };
  /** 概要、标注这类只有文字的主题 */
  const plainTopic = (text: string, color?: string): Json => {
    const f = newFlat();
    const title = breaks(flatten(text, f, false));
    tally(f);
    lost.images += f.images.length;
    const style = fillStyle(color);
    return { id: newXmindId(), class: "topic", title, ...(f.href ? { href: f.href } : {}), ...(style ? { style } : {}) };
  };

  const roles = panelRoles(doc.root, opts.structure);
  const build = async (node: MindNode): Promise<Json> => {
    const id = newXmindId();
    ids.set(node, id);
    const f = newFlat();
    const isRoot = !node.parent;
    const float = isFloatTopic(node);
    const num = numberLabel(node);
    let title = titleText(node.text, f);
    const topic: Json = { id, class: "topic" };

    const extra: Json[] = [];
    for (const ref of f.images) {
      const img = await imageJson(ref, isRoot && !topic.image, !!node.imgSide && !!title);
      if (!img) {
        lost.images++;
        // 整个节点就是这张图：留下文件名，免得变成空节点
        if (!title && f.images.length === 1) title = ref.link.startsWith("data:") ? "" : ref.link.split("/").pop()!;
      } else if (!topic.image) topic.image = img;
      else {
        lost.moreImages++;
        extra.push({ id: newXmindId(), class: "topic", title: "", image: { ...img, align: "top" } });
      }
    }
    if (node.table) {
      lost.tables++;
      title ||= t("xmind.export.tableTitle");
    }
    topic.title = num ? `${num} ${title}`.trim() : title;
    if (node.note) {
      const nf = newFlat();
      const plain = noteToPlain(node.note, nf);
      tally(nf);
      lost.noteImages += nf.images.length;
      if (plain) topic.notes = { plain: { content: plain } };
    }
    if (f.href) topic.href = f.href;
    else if (f.jump) jumps.push({ topic, target: f.jump });
    if (f.jump && f.href) f.links++;
    tally(f);
    const style = fillStyle(node.color);
    if (style) topic.style = style;
    if (node.folded && node.children.length) topic.branch = "folded";
    const own = ownLayout(node);
    if (isRoot) topic.structureClass = classOf(opts.structure);
    else if (own) topic.structureClass = classOf(own);
    else if (float) topic.structureClass = classOf(floatDefault(opts.structure));
    // 一张框图只算一次：它的根在框图里，根的上级不在（自由主题各自是一张）
    if (roles.has(node) && (float || !node.parent || !roles.has(node.parent))) lost.panels++;
    if (float) topic.position = { x: Math.round(node.float!.x), y: Math.round(node.float!.y) };

    const shown = node.children.filter((c) => !c.hidden);
    const attached = shown.filter((c) => !isFloatTopic(c));
    const floats = shown.filter((c) => isFloatTopic(c));
    const kids: Json = {};
    const attachedJson: Json[] = [];
    for (const c of attached) attachedJson.push(await build(c));
    attachedJson.push(...extra);
    if (attachedJson.length) kids.attached = attachedJson;
    const detached: Json[] = [];
    for (const c of floats) detached.push(await build(c));
    if (detached.length) kids.detached = detached;

    // 外框、概要：XMind 按子主题的下标记范围，起始节点往后数，和图上画的分组一样
    const ranges = (groups: Map<string, MindNode>): [MindNode, string][] => {
      const r = new Map<MindNode, [number, number]>();
      attached.forEach((c, i) => {
        const start = groups.get(c.id);
        if (!start) return;
        const old = r.get(start);
        if (old) old[1] = i;
        else r.set(start, [i, i]);
      });
      return [...r].map(([start, [a, b]]) => [start, `(${a},${b})`]);
    };
    const boundaries: Json[] = [];
    const addBoundary = (box: Boundary, range: string) => {
      const boxId = newXmindId();
      boxIds.set(box, boxId);
      boundaries.push({ id: boxId, class: "boundary", range, title: plainText(box.title) });
    };
    // 中心主题、自由主题自己的外框：框住自己这一支
    const self = isRoot || float ? node.box : undefined;
    if (self) addBoundary(self, "master");
    for (const [start, range] of ranges(boxGroups(attached))) {
      addBoundary(start.box!, range);
    }
    const summaries: Json[] = [];
    const summaryTopics: Json[] = [];
    for (const [start, range] of ranges(summaryGroups(attached))) {
      const s = start.summary!;
      const st = s.topic ? await build(s.topic) : plainTopic(unquoteMarkerHtml(s.text));
      if (!s.topic) summaryIds.set(s, st.id as string);
      summaryTopics.push(st);
      summaries.push({ id: newXmindId(), class: "summary", range, topicId: st.id });
    }
    if (summaries.length) {
      topic.summaries = summaries;
      kids.summary = summaryTopics;
    }
    if (boundaries.length) topic.boundaries = boundaries;
    if (node.callout) kids.callout = [plainTopic(node.callout.replace(/\n/g, "<br>"), node.calloutColor)];
    if (Object.keys(kids).length) topic.children = kids;

    if (node.xsummary) {
      lost.summaries++;
      lostSummaries.push(node.xsummary);
    }
    if (float && node.summary) {
      lost.summaries++;
      if (!node.summary.topic) lostSummaries.push(node.summary);
    }
    if (float && node.frame) frames.set(node.frame.id, [...(frames.get(node.frame.id) ?? []), node]);
    return topic;
  };

  const rootTopic = await build(doc.root);
  lost.frames = frames.size;

  // 跳到图里别的节点：块 id 或标题对得上的写成 xmind:#id，对不上的只留文字
  if (jumps.length) {
    const byBlock = new Map<string, string>();
    const byTitle = new Map<string, string>();
    const norm = (s: string) => plainText(s).replace(/[#|^[\]]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    for (const [n, id] of ids) {
      if (n.blockId) byBlock.set(n.blockId, id);
      const k = norm(n.text);
      if (n.kind === "heading" && k && !byTitle.has(k)) byTitle.set(k, id);
    }
    for (const j of jumps) {
      const id = j.target.startsWith("^") ? byBlock.get(j.target.slice(1)) : byTitle.get(norm(j.target.split("#").pop()!));
      if (id) j.topic.href = `xmind:#${id}`;
      else lost.links++;
    }
  }

  const byAnchor = new Map<string, string>();
  const holders: [RelHolder, string][] = [...ids, ...boxIds, ...summaryIds];
  for (const [n, id] of holders) if (n.anchor && !byAnchor.has(n.anchor)) byAnchor.set(n.anchor, id);
  // 自由主题的外框、跨分支概要 / 自由主题普通概要没写出去：连着它们的线跟着丢，提示里说一声
  const frameLinks = [...frames.values()].map(([m]) => m.frame!);
  const frameAnchors = new Set(frameLinks.map((f) => f.anchor).filter(Boolean));
  const summaryAnchors = new Set(lostSummaries.map((s) => s.anchor).filter(Boolean));
  for (const f of frameLinks) lost.frameRels += f.rels?.length ?? 0;
  for (const s of lostSummaries) lost.summaryRels += s.rels?.length ?? 0;
  const relationships: Json[] = [];
  for (const [n, id] of holders) {
    for (const r of n.rels ?? []) {
      const to = byAnchor.get(r.to);
      if (!to && frameAnchors.has(r.to)) lost.frameRels++;
      else if (!to && summaryAnchors.has(r.to)) lost.summaryRels++;
      if (!to || to === id) continue;
      const line = hexOf(r.color);
      relationships.push({
        id: newXmindId(),
        class: "relationship",
        end1Id: id,
        end2Id: to,
        title: breaks(flatten(unquoteMarkerHtml(r.label), newFlat(), true)),
        ...(line ? { style: { id: newXmindId(), properties: { "line-color": line } } } : {}),
      });
    }
  }
  const sheet: Json = { id: newXmindId(), class: "sheet", title: opts.title, rootTopic };
  if (relationships.length) sheet.relationships = relationships;
  return { sheets: [sheet], resources, lost };
}

// ---------- 打包 ----------

let crcTable: Uint32Array | null = null;
function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[i] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 不压缩的 zip（XMind 官方的生成器也是这样存的；图片本来就压过了） */
export function writeZip(files: Map<string, Uint8Array>): ArrayBuffer {
  const enc = new TextEncoder();
  const list = [...files].map(([name, data]) => ({ name: enc.encode(name), data, crc: crc32(data), at: 0 }));
  const size = list.reduce((n, f) => n + 76 + f.name.length * 2 + f.data.length, 22);
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  const out = new Uint8Array(buf);
  let p = 0;
  const u16 = (v: number) => {
    dv.setUint16(p, v, true);
    p += 2;
  };
  const u32 = (v: number) => {
    dv.setUint32(p, v >>> 0, true);
    p += 4;
  };
  const put = (b: Uint8Array) => {
    out.set(b, p);
    p += b.length;
  };
  /** 版本、标志（名字是 UTF-8）、不压缩、时间（固定写 1980-01-01）、校验、大小、名字长度 */
  const meta = (f: (typeof list)[number]) => {
    u16(20);
    u16(0x0800);
    u16(0);
    u16(0);
    u16(0x21);
    u32(f.crc);
    u32(f.data.length);
    u32(f.data.length);
    u16(f.name.length);
    u16(0);
  };
  for (const f of list) {
    f.at = p;
    u32(0x04034b50);
    meta(f);
    put(f.name);
    put(f.data);
  }
  const dir = p;
  for (const f of list) {
    u32(0x02014b50);
    u16(20);
    meta(f);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(f.at);
    put(f.name);
  }
  const dirSize = p - dir;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(list.length);
  u16(list.length);
  u32(dirSize);
  u32(dir);
  u16(0);
  return buf;
}

/** 数据 → .xmind 文件 */
export function packXmind(x: Pick<XmindExport, "sheets" | "resources">): ArrayBuffer {
  const enc = new TextEncoder();
  const json = (v: unknown) => enc.encode(JSON.stringify(v));
  const entries: Json = { "content.json": {}, "metadata.json": {} };
  for (const path of x.resources.keys()) entries[path] = {};
  return writeZip(
    new Map([
      ["content.json", json(x.sheets)],
      ["metadata.json", json({ creator: { name: "gogoga Mind Map" }, dataStructureVersion: "2" })],
      ["manifest.json", json({ "file-entries": entries })],
      ...x.resources,
    ]),
  );
}
