/**
 * 读取 .xmind 文件（zip 包）：XMind Zen/2020+ 的 content.json 与 XMind 8 的 content.xml 都支持。
 * 解压用浏览器自带的 DecompressionStream，不引第三方库。
 */

import { t } from "./i18n";
import { type Boundary, type RelHolder, type Summary, type BranchLayout, createNode, DocStyle, MindDoc, MindNode } from "./model";
import { isBrace, isFishbone, isTimeline, isTimelineH, type Structure } from "./layout";
import { DEFAULT_STYLE, NO_FILL, serializeMarkdown } from "./markdown";
import { maxHeading as headingMax } from "./heading-limit";

export interface XmindTopic {
  id?: string;
  title: string;
  note?: string;
  color?: string;
  folded?: boolean;
  /** 外框：XMind 的 boundary 挂在父主题上、按子主题下标框一段；这里换算成挂在起始子主题上 */
  box?: { span: number; title: string; /** XMind 里这个外框的 id，关联线连到它时用 */ id?: string };
  /**
   * 概要：同外框，按子主题下标括一段，文字取自 XMind 的概要主题。
   * 概要主题下面还挂着子主题时整个带过来（topic），转成概要主题（%%summary-topic%%）
   */
  summary?: { span: number; text: string; topic?: XmindTopic; /** XMind 里普通概要主题的 id，关联线连到它时用 */ id?: string };
  /** 自由主题（XMind 的 detached，只认中心主题下的）：相对中心主题的位置 */
  float?: { x: number; y: number };
  /** 标注（XMind 的 callout 主题）；一个主题有好几条时按行合并 */
  callout?: string;
  /** 主题上的图片：src 是包里的路径（去掉 xap: 前缀），after 为真时图片排在文字后面 */
  image?: { src: string; width?: number; after?: boolean; side?: boolean };
  /**
   * 主题上的超链接（XMind 的 href / xlink:href），原样留着，转换时再换成节点文字上的链接：
   * 网址、file://、mailto: 这类写成 [文字](地址)；xap: 是包里的附件，存进 vault；xmind:#id 跳到同一张图里的主题
   */
  href?: string;
  /** XMind 的结构（structureClass / structure-class），原样留着，转换时再对应到插件的结构 */
  structure?: string;
  children: XmindTopic[];
}

/**
 * XMind 的结构 → 插件的结构。标识符照 XMind 官方 xmind-model 的 STRUCTURECLASS。
 * 插件没有的方向（树形图向左）换成最接近的；横向时间轴不带 up / down 的是上下交错，
 * 带的是都在一侧（插件只有朝下的一侧）；纵向时间轴按左右交错。电子表格这类插件没有的不认（跟随上级）
 */
const XMIND_STRUCTURES: Record<string, Structure> = {
  "org.xmind.ui.logic.right": "logic-right",
  "org.xmind.ui.logic.left": "logic-left",
  "org.xmind.ui.logic-chart.right": "logic-right",
  "org.xmind.ui.logic-chart.left": "logic-left",
  // 官方 xmind-model 的结构表里没有括号图；这两个标识照几个开源的 XMind 读写工具，没在 XMind 里核对过
  "org.xmind.ui.brace.right": "brace-right",
  "org.xmind.ui.brace.left": "brace-left",
  "org.xmind.ui.map": "mindmap",
  "org.xmind.ui.map.unbalanced": "mindmap",
  "org.xmind.ui.map.clockwise": "mindmap",
  "org.xmind.ui.map.anticlockwise": "mindmap",
  "org.xmind.ui.map.floating": "mindmap",
  "org.xmind.ui.map.floating.clockwise": "mindmap",
  "org.xmind.ui.map.floating.anticlockwise": "mindmap",
  "org.xmind.ui.org-chart.down": "org-down",
  "org.xmind.ui.org-chart.up": "org-up",
  "org.xmind.ui.tree.right": "tree-right",
  "org.xmind.ui.tree.left": "tree-right",
  "org.xmind.ui.timeline.horizontal": "timeline-h-alt",
  "org.xmind.ui.timeline.horizontal.down": "timeline-h",
  "org.xmind.ui.timeline.horizontal.up": "timeline-h",
  "org.xmind.ui.timeline.vertical": "timeline-v-alt",
  "org.xmind.ui.fishbone.leftHeaded": "fishbone-left",
  "org.xmind.ui.fishbone.rightHeaded": "fishbone-right",
  "org.xmind.ui.treetable": "table",
};

/** 整张图（中心主题）的结构；认不出返回 undefined */
export function xmindRootStructure(cls: string | undefined): Structure | undefined {
  return cls ? XMIND_STRUCTURES[cls] : undefined;
}

/** 分支的结构：左右分布只认自由主题上的（普通分支上不认）；鱼骨图在分支上不分鱼头朝向 */
export function xmindBranchLayout(cls: string | undefined, float = false): BranchLayout | undefined {
  const s = xmindRootStructure(cls);
  if (!s) return undefined;
  if (s === "mindmap") return float ? "mindmap" : undefined;
  if (s === "fishbone-left" || s === "fishbone-right") return "fishbone";
  return s;
}

/** 插件还不支持、打开和转换时会丢掉的内容，按条数统计，用来提示用户 */
export interface XmindLost {
  detached: number;
  relationships: number;
  summaries: number;
  comments: number;
  /** 主题上有图片、包里却找不到图片文件的 */
  images: number;
  /** 带不过来的超链接：跳到别的 XMind 文件、跳到找不到的主题、包里缺附件 */
  links: number;
}

/** XMind 的关联线：两端是主题或外框的 id */
export interface XmindRelationship {
  from: string;
  to: string;
  title: string;
}

export interface XmindSheet {
  title: string;
  root: XmindTopic;
  lost: XmindLost;
  /** 转换时两端都找得到（主题或外框）的才画出来，找不到的算进 lost.relationships */
  relationships?: XmindRelationship[];
  /** 这张图用到、包里也找得到的图片：包内路径 → 文件内容 */
  images?: Map<string, Uint8Array>;
  /** 主题上的附件（超链接是 xap:attachments/…）：包内路径 → 文件内容 */
  files?: Map<string, Uint8Array>;
}

const noLoss = (): XmindLost => ({ detached: 0, relationships: 0, summaries: 0, comments: 0, images: 0, links: 0 });

/** "xap:resources/a.png" → "resources/a.png"；不是包内图片（外链等）返回 null */
function packagePath(src: string | undefined): string | null {
  const m = /^xap:(.+)$/.exec((src ?? "").trim());
  return m ? m[1] : null;
}

function imageOf(src: string | undefined, width: number | undefined, align: string | undefined): XmindTopic["image"] {
  const path = packagePath(src);
  if (!path) return undefined;
  const w = Number.isFinite(width) && width! > 0 ? Math.round(width!) : undefined;
  // XMind 默认图片在文字上方；align 为 bottom / right 时在文字后面，left / right 是左右排（#84，写成 img=side）
  return { src: path, width: w, after: align === "bottom" || align === "right" || undefined, side: align === "left" || align === "right" || undefined };
}

/** 把 XMind 的 boundary range 落到子主题上："(0,2)" 框住第 0–2 个子主题，"master" 框住主题自己 */
function applyBoundary(topic: XmindTopic, range: string | undefined, title: string, id?: string): void {
  const m = /^\(\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(range ?? "");
  const box = (span: number) => ({ span: Math.max(1, span), title: cleanTitle(title).replace(/["%]/g, ""), ...(id ? { id } : {}) });
  if (!m) {
    if (range === "master" && !topic.box) topic.box = box(1);
    return;
  }
  const a = Number(m[1]);
  const b = Math.min(Number(m[2]), topic.children.length - 1);
  const start = topic.children[a];
  if (start && b >= a && !start.box) start.box = box(b - a + 1);
}

/**
 * XMind 的概要：父主题上记 range "(0,2)" 和概要主题的 id，概要主题本身放在 children.summary 里。
 * 概要主题下面还挂着子主题的，sub 是整个概要主题，转成概要主题；没有子主题的只取文字（普通概要）
 */
function applySummary(topic: XmindTopic, range: string | undefined, text: string, sub?: XmindTopic, id?: string): void {
  const m = /^\(\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(range ?? "");
  if (!m) return;
  const a = Number(m[1]);
  const b = Math.min(Number(m[2]), topic.children.length - 1);
  const start = topic.children[a];
  if (!start || b < a || start.summary) return;
  start.summary = { span: b - a + 1, text: cleanTitle(text).replace(/["%]/g, ""), ...(id ? { id } : {}) };
  if (sub?.children.length) start.summary.topic = sub;
}

function collectIds(t: XmindTopic, out: Set<string>): void {
  if (t.id) out.add(t.id);
  if (t.box?.id) out.add(t.box.id);
  if (t.summary && !t.summary.topic && t.summary.id) out.add(t.summary.id);
  for (const c of t.children) {
    collectIds(c, out);
    if (c.summary?.topic) collectIds(c.summary.topic, out);
  }
}

// ---------- zip ----------

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZip(buf: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const dv = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(t("xmind.notZip"));
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = new Map<string, Uint8Array>();
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error(t("xmind.zipCorrupt"));
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nlen));
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const data = bytes.subarray(start, start + csize);
    if (method === 0) entries.set(name, data);
    else if (method === 8) entries.set(name, await inflateRaw(data));
    else throw new Error(t("xmind.unsupportedCompression", { method }));
    p += 46 + nlen + elen + clen;
  }
  return entries;
}

// ---------- content.json (XMind Zen / 2020+) ----------

interface JsonTopic {
  id?: string;
  title?: string;
  boundaries?: { id?: string; range?: string; title?: string }[];
  summaries?: { range?: string; topicId?: string }[];
  comments?: unknown[];
  notes?: { plain?: { content?: string } };
  image?: { src?: string; width?: number; height?: number; align?: string };
  children?: { attached?: JsonTopic[]; detached?: JsonTopic[]; summary?: JsonTopic[]; callout?: JsonTopic[] };
  structureClass?: string;
  position?: { x?: number; y?: number };
  branch?: string;
  style?: { properties?: Record<string, string> };
  labels?: string[];
  href?: string;
}

interface JsonSheet {
  title?: string;
  rootTopic?: JsonTopic;
  relationships?: { end1Id?: string; end2Id?: string; title?: string }[];
}

function cleanTitle(s: string | undefined): string {
  return (s ?? "").replace(/\s*[\r\n]+\s*/g, " ").trim();
}

/** 标注文字保留换行（标题里的换行在别处会被压成空格） */
function calloutText(titles: (string | undefined)[]): string | undefined {
  const text = titles
    .map((s) => (s ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n");
  return text || undefined;
}

/** 自由主题的位置；文件里没写就在中心主题右下方依次往下排 */
function floatPos(x: number | undefined, y: number | undefined, i: number): { x: number; y: number } {
  return Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x!), y: Math.round(y!) } : { x: 360, y: 160 + i * 80 };
}

function fromJsonTopic(t: JsonTopic, lost: XmindLost = noLoss(), isRoot = false): XmindTopic {
  // XMind 写的是 svg:fill
  const fill = t.style?.properties?.["svg:fill"] ?? t.style?.properties?.["fill"];
  // 填充写着 none、或者全透明的：无背景
  const color = !fill ? undefined : /^(?:none|transparent|#[0-9a-f]{6}00)$/i.test(fill) ? NO_FILL : /^#[0-9a-f]{6}/i.test(fill) ? fill.slice(0, 7).toLowerCase() : undefined;
  const notes: string[] = [];
  const plain = t.notes?.plain?.content?.trim();
  if (plain) notes.push(plain);
  if (t.labels?.length) notes.push(t.labels.map((l) => `#${l.replace(/\s+/g, "-")}`).join(" "));
  // 中心主题下的自由主题转成带位置的自由主题；别处的（很少见）还显示不了，算丢掉
  const detached = t.children?.detached ?? [];
  if (!isRoot) lost.detached += detached.length;
  lost.comments += t.comments?.length ?? 0;
  const topic: XmindTopic = {
    id: t.id,
    title: cleanTitle(t.title),
    note: notes.length ? notes.join("\n\n") : undefined,
    color,
    folded: t.branch === "folded" || undefined,
    callout: calloutText((t.children?.callout ?? []).map((c) => c.title)),
    image: imageOf(t.image?.src, t.image?.width, t.image?.align),
    href: t.href?.trim() || undefined,
    structure: t.structureClass || undefined,
    children: [
      ...(t.children?.attached ?? []).map((c) => fromJsonTopic(c, lost)),
      ...(isRoot ? detached.map((d, i) => ({ ...fromJsonTopic(d, lost), float: floatPos(d.position?.x, d.position?.y, i) })) : []),
    ],
  };
  for (const b of t.boundaries ?? []) applyBoundary(topic, b.range, b.title ?? "", b.id);
  for (const s of t.summaries ?? []) {
    const st = t.children?.summary?.find((x) => x.id === s.topicId);
    applySummary(topic, s.range, st?.title ?? "", st?.children?.attached?.length ? fromJsonTopic(st, lost) : undefined, st?.id);
  }
  return topic;
}

/** 两端都是这张图里的主题、外框或概要的关联线留下；找不到的算丢掉 */
function withRelationships(sheet: XmindSheet, rels: XmindRelationship[]): XmindSheet {
  const ids = new Set<string>();
  collectIds(sheet.root, ids);
  const ok = rels.filter((r) => r.from && r.to && r.from !== r.to && ids.has(r.from) && ids.has(r.to));
  sheet.lost.relationships += rels.length - ok.length;
  if (ok.length) sheet.relationships = ok;
  return sheet;
}

function parseContentJson(text: string): XmindSheet[] {
  const sheets = JSON.parse(text) as JsonSheet[];
  return sheets
    .filter((s) => s.rootTopic)
    .map((s, i) => {
      const lost = noLoss();
      const relationships = (s.relationships ?? []).map((r) => ({ from: r.end1Id ?? "", to: r.end2Id ?? "", title: cleanTitle(r.title) }));
      const root = fromJsonTopic(s.rootTopic!, lost, true);
      return withRelationships({ title: cleanTitle(s.title) || t("xmind.sheet", { n: i + 1 }), root, lost }, relationships);
    });
}

// ---------- content.xml (XMind 8) ----------

interface XEl {
  name: string;
  attrs: Record<string, string>;
  children: XEl[];
  /** 直接子文本节点拼接 */
  text: string;
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (m, e: string) => {
    const low = e.toLowerCase();
    if (low === "lt") return "<";
    if (low === "gt") return ">";
    if (low === "amp") return "&";
    if (low === "quot") return '"';
    if (low === "apos") return "'";
    if (low.startsWith("#x")) return String.fromCodePoint(parseInt(low.slice(2), 16));
    if (low.startsWith("#")) return String.fromCodePoint(parseInt(low.slice(1), 10));
    return m;
  });
}

/** 够用的 XML 解析：元素、属性、文本、CDATA、注释、处理指令；不做校验 */
function parseXml(src: string): XEl {
  const root: XEl = { name: "#root", attrs: {}, children: [], text: "" };
  const stack: XEl[] = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt < 0) {
      top().text += decodeEntities(src.slice(i));
      break;
    }
    if (lt > i) top().text += decodeEntities(src.slice(i, lt));
    if (src.startsWith("<!--", lt)) {
      const end = src.indexOf("-->", lt);
      i = end < 0 ? src.length : end + 3;
      continue;
    }
    if (src.startsWith("<![CDATA[", lt)) {
      const end = src.indexOf("]]>", lt);
      top().text += src.slice(lt + 9, end < 0 ? src.length : end);
      i = end < 0 ? src.length : end + 3;
      continue;
    }
    if (src.startsWith("<?", lt) || src.startsWith("<!", lt)) {
      const end = src.indexOf(">", lt);
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    // 找标签结尾，跳过引号里的 >
    let j = lt + 1;
    let quote = "";
    while (j < src.length) {
      const ch = src[j];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") break;
      j++;
    }
    const tag = src.slice(lt + 1, j).trim();
    i = j + 1;
    if (tag.startsWith("/")) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const selfClose = tag.endsWith("/");
    const body = selfClose ? tag.slice(0, -1) : tag;
    const m = /^(\S+)\s*([\s\S]*)$/.exec(body);
    if (!m) continue;
    const attrs: Record<string, string> = {};
    for (const a of m[2].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decodeEntities(a[2] ?? a[3] ?? "");
    const el: XEl = { name: m[1].replace(/^.*:/, ""), attrs, children: [], text: "" };
    top().children.push(el);
    if (!selfClose) stack.push(el);
  }
  return root;
}

function childrenByName(el: XEl, name: string): XEl[] {
  return el.children.filter((c) => c.name === name);
}

function fromXmlTopic(el: XEl, lost: XmindLost = noLoss(), isRoot = false): XmindTopic {
  const title = cleanTitle(childrenByName(el, "title")[0]?.text ?? "");
  const notesEl = childrenByName(el, "notes")[0];
  const plain = notesEl ? childrenByName(notesEl, "plain")[0]?.text.trim() : undefined;
  const children: XmindTopic[] = [];
  const floats: XmindTopic[] = [];
  const callouts: string[] = [];
  for (const ch of childrenByName(el, "children")) {
    for (const topics of childrenByName(ch, "topics")) {
      if (topics.attrs["type"] === "callout") {
        for (const t of childrenByName(topics, "topic")) callouts.push(childrenByName(t, "title")[0]?.text ?? "");
        continue;
      }
      if (topics.attrs["type"] === "detached") {
        if (!isRoot) {
          lost.detached += childrenByName(topics, "topic").length;
          continue;
        }
        for (const t of childrenByName(topics, "topic")) {
          const pos = childrenByName(t, "position")[0];
          floats.push({ ...fromXmlTopic(t, lost), float: floatPos(Number(pos?.attrs["svg:x"]), Number(pos?.attrs["svg:y"]), floats.length) });
        }
        continue;
      }
      if (topics.attrs["type"] !== "attached") continue;
      for (const t of childrenByName(topics, "topic")) children.push(fromXmlTopic(t, lost));
    }
  }
  // 自由主题排在普通子主题之后，外框 / 概要按下标换算时不受影响
  children.push(...floats);
  const img = childrenByName(el, "img")[0];
  const topic: XmindTopic = {
    id: el.attrs["id"],
    title,
    note: plain || undefined,
    image: img ? imageOf(img.attrs["xhtml:src"] ?? img.attrs["src"], Number(img.attrs["svg:width"]), img.attrs["align"]) : undefined,
    href: (el.attrs["xlink:href"] ?? el.attrs["href"])?.trim() || undefined,
    folded: el.attrs["branch"] === "folded" || undefined,
    callout: calloutText(callouts),
    structure: el.attrs["structure-class"] || undefined,
    children,
  };
  for (const bs of childrenByName(el, "boundaries")) {
    for (const b of childrenByName(bs, "boundary")) applyBoundary(topic, b.attrs["range"], childrenByName(b, "title")[0]?.text ?? "", b.attrs["id"]);
  }
  // 概要主题在 <children><topics type="summary"> 里，<summaries> 用 topic-ref 指过去
  const summaryTopics = childrenByName(el, "children")
    .flatMap((ch) => childrenByName(ch, "topics"))
    .filter((ts) => ts.attrs["type"] === "summary")
    .flatMap((ts) => childrenByName(ts, "topic"));
  for (const s of childrenByName(el, "summaries")) {
    for (const sm of childrenByName(s, "summary")) {
      const st = summaryTopics.find((x) => x.attrs["id"] === sm.attrs["topic-ref"]);
      const hasKids = !!st && childrenByName(st, "children").some((ch) => childrenByName(ch, "topics").some((ts) => childrenByName(ts, "topic").length));
      applySummary(topic, sm.attrs["range"], st ? (childrenByName(st, "title")[0]?.text ?? "") : "", st && hasKids ? fromXmlTopic(st, lost, false) : undefined, st?.attrs["id"]);
    }
  }
  return topic;
}

function parseContentXml(text: string): XmindSheet[] {
  const root = parseXml(text);
  const content = root.children.find((c) => c.name === "xmap-content") ?? root;
  return childrenByName(content, "sheet")
    .map((s, i) => {
      const topic = childrenByName(s, "topic")[0];
      if (!topic) return null;
      const lost = noLoss();
      const relationships = childrenByName(s, "relationships")
        .flatMap((r) => childrenByName(r, "relationship"))
        .map((r) => ({ from: r.attrs["end1"] ?? "", to: r.attrs["end2"] ?? "", title: cleanTitle(childrenByName(r, "title")[0]?.text ?? "") }));
      const root = fromXmlTopic(topic, lost, true);
      return withRelationships({ title: cleanTitle(childrenByName(s, "title")[0]?.text ?? "") || t("xmind.sheet", { n: i + 1 }), root, lost }, relationships);
    })
    .filter((s): s is XmindSheet => !!s);
}

export async function parseXmind(buf: ArrayBuffer): Promise<XmindSheet[]> {
  const entries = await readZip(buf);
  const decoder = new TextDecoder();
  const json = entries.get("content.json");
  const xml = entries.get("content.xml");
  const sheets = json ? parseContentJson(decoder.decode(json)) : xml ? parseContentXml(decoder.decode(xml)) : null;
  if (!sheets) throw new Error(t("xmind.noContent"));
  for (const sheet of sheets) {
    attachImages(sheet, sheet.root, entries);
    attachFiles(sheet, entries);
  }
  // XMind 8 的评论在单独的 comments.xml 里，按 object-id 归到所在的工作表
  const comments = entries.get("comments.xml");
  if (comments) {
    const targets = [...decoder.decode(comments).matchAll(/<(?:\w+:)?comment\b[^>]*\bobject-id\s*=\s*"([^"]*)"/g)].map((m) => m[1]);
    for (const sheet of sheets) {
      const ids = new Set<string>();
      collectIds(sheet.root, ids);
      sheet.lost.comments += targets.filter((id) => ids.has(id)).length;
    }
  }
  return sheets;
}

/** 把主题用到的图片从包里取出来挂到工作表上；包里没有的去掉，算进丢失 */
function attachImages(sheet: XmindSheet, topic: XmindTopic, entries: Map<string, Uint8Array>): void {
  if (topic.image) {
    const data = entries.get(topic.image.src);
    if (data) (sheet.images ??= new Map()).set(topic.image.src, data);
    else {
      sheet.lost.images += 1;
      topic.image = undefined;
    }
  }
  for (const c of topic.children) attachImages(sheet, c, entries);
}

/** 这张图里所有主题（含概要主题） */
function eachTopic(t: XmindTopic, fn: (t: XmindTopic) => void): void {
  fn(t);
  if (t.summary?.topic) eachTopic(t.summary.topic, fn);
  for (const c of t.children) eachTopic(c, fn);
}

/** XMind 主题内部链接 "xmind:#id"（同一个文件里）→ id；跳到别的文件的（xmind:路径#id、xmind:#sheet 外的）返回 null */
function topicLinkId(href: string): string | null | undefined {
  if (!/^xmind:/i.test(href)) return undefined;
  const m = /^xmind:#([^#/?]+)$/i.exec(href);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * 超链接里带不过来的算进丢失并去掉：附件包里没有、跳到别的 XMind 文件、跳到这张图里没有的主题。
 * 附件取出来挂到工作表上，转换时存进 vault
 */
function attachFiles(sheet: XmindSheet, entries: Map<string, Uint8Array>): void {
  const byId = new Map<string, XmindTopic>();
  eachTopic(sheet.root, (t) => t.id && byId.set(t.id, t));
  // 目标自己也带超链接、图片，或文字里有 [ ] | # ^ 的：转成标题后 [[#标题]] 写不出来，也算带不过来（先记下原来的，下面会去掉一些 href）
  const unlinkable = new Set<XmindTopic>();
  eachTopic(sheet.root, (t) => (t.href || t.image || /[[\]|#^]/.test(t.title)) && unlinkable.add(t));
  eachTopic(sheet.root, (t) => {
    if (!t.href) return;
    const path = packagePath(t.href);
    if (path) {
      const data = entries.get(path);
      if (data) (sheet.files ??= new Map()).set(path, data);
      else {
        sheet.lost.links += 1;
        t.href = undefined;
      }
      return;
    }
    const id = topicLinkId(t.href);
    if (id === undefined) return;
    const to = id === null ? undefined : byId.get(id);
    if (!to || to === t || unlinkable.has(to)) {
      sheet.lost.links += 1;
      t.href = undefined;
    }
  });
}

/** 要存进 vault 的附件：包内路径、文件名（取自用到它的第一个主题的文字）、内容 */
export function sheetFiles(sheet: XmindSheet): { src: string; name: string; data: Uint8Array }[] {
  const names = new Map<string, string>();
  eachTopic(sheet.root, (t) => {
    const path = t.href ? packagePath(t.href) : null;
    if (path && !names.has(path)) names.set(path, xmindFileName(path, t.title));
  });
  return [...(sheet.files ?? [])].map(([src, data]) => ({ src, name: names.get(src) ?? xmindFileName(src, ""), data }));
}

/** 附件存成文件时用的名字：XMind 里附件主题的文字一般就是文件名，没扩展名时补上包里的 */
export function xmindFileName(src: string, title: string): string {
  const base = src.split("/").pop() ?? "attachment";
  const ext = /\.([A-Za-z0-9]{1,8})$/.exec(base)?.[1];
  const clean = title.replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return base;
  return ext && !clean.toLowerCase().endsWith(`.${ext.toLowerCase()}`) ? `${clean}.${ext}` : clean;
}

const IMAGE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  avif: "image/avif",
};

/** 按扩展名猜图片类型；认不出返回空串 */
export function imageMime(path: string): string {
  return IMAGE_TYPES[imageExt(path)] ?? "";
}

export function imageExt(src: string): string {
  return /\.([a-z0-9]+)$/i.exec(src)?.[1].toLowerCase() ?? "png";
}

/**
 * 只读显示用：把工作表里的图片做成 blob: 地址。不往 vault 里写文件；
 * 换工作表、关掉视图时调 revoke 释放
 */
export function sheetImageUrls(sheet: XmindSheet): { link: (src: string) => string | null; revoke: () => void } {
  const urls = new Map<string, string>();
  for (const [src, data] of sheet.images ?? []) {
    urls.set(src, URL.createObjectURL(new Blob([data as BlobPart], { type: IMAGE_TYPES[imageExt(src)] ?? "application/octet-stream" })));
  }
  return {
    link: (src) => urls.get(src) ?? null,
    revoke: () => {
      for (const u of urls.values()) URL.revokeObjectURL(u);
      urls.clear();
    },
  };
}

/** 提示里列出的丢失项；没有返回空串 */
export function describeLost(lost: XmindLost): string {
  const items = (["detached", "relationships", "summaries", "comments", "images", "links"] as const)
    .filter((k) => lost[k] > 0)
    .map((k) => t(`xmind.lost.${k}`, { n: lost[k] }));
  return items.length ? t("xmind.lost", { items: items.join(t("xmind.lost.sep")) }) : "";
}

// ---------- → Markdown ----------

/** 节点文字加上图片：`![[链接|宽度]]` 按 XMind 里的位置放在文字前或后 */
function withImage(title: string, image: XmindTopic["image"], link: string | null): string {
  if (!image || !link) return title;
  const img = `![[${link}${image.width ? `|${image.width}` : ""}]]`;
  if (!title) return img;
  return image.after ? `${title} ${img}` : `${img} ${title}`;
}

/** 链接文字里的方括号、反斜杠转义，免得提前结束 [文字] */
const mdLinkText = (s: string) => s.replace(/[\\[\]]/g, (c) => `\\${c}`);
/** 链接地址带空格、括号时用 <…> 包起来（CommonMark 的写法），里面的 < > 编码掉 */
function mdDest(url: string): string {
  return /[\s()<>]/.test(url) ? `<${url.replace(/</g, "%3C").replace(/>/g, "%3E")}>` : url;
}
/** 双链的显示文字里去掉会提前结束链接的字符 */
const wikiAlias = (s: string) => s.replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim();

/**
 * 节点文字加上超链接：网址、本地文件、mailto 写成 [文字](地址)；包里的附件写成 [[附件|文字]]；
 * 没文字时用地址 / 附件名当文字。跳到主题的（xmind:#id）这里不管，建完整棵树再补
 */
function withLink(title: string, href: string | undefined, fileLink?: (src: string) => string | null): string {
  if (!href || /^xmind:/i.test(href)) return title;
  const path = packagePath(href);
  if (path) {
    const link = fileLink?.(path);
    if (!link) return title;
    const alias = wikiAlias(title);
    return alias && alias !== link ? `[[${link}|${alias}]]` : `[[${link}]]`;
  }
  return `[${mdLinkText(title || href)}](${mdDest(href)})`;
}

/**
 * imageLink：把包内图片路径换成节点里能用的链接（只读显示用 blob: 地址，转换时用存进 vault 的附件）；
 * 不给或返回 null 时只留文字
 */
export function xmindSheetToDoc(
  sheet: XmindSheet,
  style: Partial<DocStyle> = {},
  imageLink?: (src: string) => string | null,
  fileLink?: (src: string) => string | null,
): MindDoc {
  const st: DocStyle = { ...DEFAULT_STYLE, ...style };
  const maxHeading = Math.min(headingMax(), Math.max(1, st.maxHeadingLevel));
  const byId = new Map<string, MindNode>();
  /** 连着关联线的外框、普通概要：XMind 的 id → 转出来的对象 */
  const boxById = new Map<string, Boundary>();
  const sumById = new Map<string, Summary>();
  /** 跳到别的主题的链接：建完整棵树、知道目标节点是标题还是列表项后再写 */
  const topicLinks: { node: MindNode; id: string; title: string }[] = [];
  const rootStructure = xmindRootStructure(sheet.root.structure);
  /**
   * 分支的结构（%%layout=…%%）：和它在父节点那一层本来就是的结构一样时不写；
   * 时间轴、鱼骨图的主主题插件里还不能单独设，也不写（自由主题可以）。
   * inner：t 的子节点按什么排；axis：t 是时间轴 / 鱼骨图的根（它的子节点是主主题）
   */
  const layoutOf = (t: XmindTopic, inner: Structure, axis: boolean, float: boolean): BranchLayout | undefined => {
    const own = xmindBranchLayout(t.structure, float);
    if (!own || (axis && !float)) return undefined;
    const same = own === inner || (own === "fishbone" && isFishbone(inner));
    // 朝父节点那边长、会撞上连向父节点的线的（插件里分支结构菜单不让选），跟随上级
    if (!float && (own === "logic-left" || own === "brace-left") && (inner === "logic-right" || inner === "brace-right" || inner === "mindmap" || inner === "tree-right")) return undefined;
    if (!float && own === "org-up" && inner === "org-down") return undefined;
    if (!float && inner === "org-up" && (own === "org-down" || own === "tree-right" || own.startsWith("timeline-v"))) return undefined;
    return same ? undefined : own;
  };
  /** s 排在 t 上时，t 下面再往下一层按什么排：时间轴、鱼骨图的分支里面是树形图 / 逻辑图 */
  const below = (s: Structure): Structure => (isTimelineH(s) || isFishbone(s) ? "tree-right" : isTimeline(s) ? "logic-right" : s === "mindmap" ? "logic-right" : s);
  const axisOf = (s: Structure) => isTimeline(s) || isFishbone(s);
  const build = (t: XmindTopic, parent: MindNode | null, depth: number, inner: Structure = rootStructure ?? "logic-right", axis = false): MindNode => {
    const asHeading = depth + 1 <= maxHeading;
    const isFloat = !!(parent && !parent.parent && t.float);
    // 自由主题跟着整张图的结构单独排（组织结构图、树形图照旧，其余按逻辑图）
    const ctx: Structure = isFloat ? (inner === "org-down" || inner === "org-up" || inner === "tree-right" || inner === "logic-left" || isBrace(inner) ? inner : "logic-right") : inner;
    const layout = parent ? layoutOf(t, ctx, axis, isFloat) : undefined;
    const node = createNode({
      parent,
      text: withImage(withLink(t.title, t.href, fileLink), t.image, t.image && imageLink ? imageLink(t.image.src) : null),
      note: t.note ?? "",
      // 图片在文字左右（XMind 的 left / right）：有文字时才排得开
      imgSide: t.image?.side && t.title && imageLink ? true : undefined,
      color: t.color,
      folded: !!t.folded,
      box: t.box && { span: t.box.span, title: t.box.title },
      // 概要主题和括住的兄弟同一层：父节点、层级都跟起始节点一样
      summary: t.summary && (t.summary.topic ? { span: t.summary.span, text: "", topic: build(t.summary.topic, parent, depth) } : { span: t.summary.span, text: t.summary.text }),
      float: parent && !parent.parent && t.float ? { ...t.float } : undefined,
      callout: t.callout,
      layout,
      kind: asHeading ? "heading" : "list",
      level: asHeading ? depth + 1 : 0,
    });
    if (t.id) byId.set(t.id, node);
    if (t.box?.id && node.box) boxById.set(t.box.id, node.box);
    if (t.summary?.id && node.summary && !node.summary.topic) sumById.set(t.summary.id, node.summary);
    const target = t.href ? topicLinkId(t.href) : undefined;
    if (target) topicLinks.push({ node, id: target, title: t.title });
    // 子节点：中心主题下按整张图的结构；设了自己结构的按它的；其余往下一层（时间轴、鱼骨图的分支里面换成树形图 / 逻辑图）
    const mine: Structure | undefined = !parent ? (rootStructure ?? "logic-right") : layout ? (layout === "fishbone" ? "fishbone-left" : layout) : undefined;
    const kidsInner = mine ?? (axis ? below(inner) : ctx);
    const kidsAxis = !!mine && axisOf(mine);
    node.children = t.children.map((c) => build(c, node, depth + 1, kidsInner, kidsAxis));
    return node;
  };
  const root = build(sheet.root, null, 0);
  if (!root.text) root.text = sheet.title;
  // 跳到别的主题：目标是标题写 [[#标题|文字]]，是列表项给它加块 id 写 [[#^块id|文字]]
  let k = 0;
  for (const l of topicLinks) {
    const to = byId.get(l.id);
    if (!to || to === l.node) continue;
    let ref: string;
    // 解析时已经把写不出来的（目标带链接、图片、特殊字符）去掉了，标题文字就是 XMind 里的文字
    if (to.kind === "heading") ref = `#${to.text.trim()}`;
    else ref = `#^${(to.blockId ??= `xm${++k}`)}`;
    const alias = wikiAlias(l.title);
    const link = alias ? `[[${ref}|${alias}]]` : `[[${ref}]]`;
    if (l.title) l.node.text = l.node.text.replace(l.title, () => link);
    else l.node.text = l.node.text ? `${l.node.text} ${link}` : link;
  }
  let n = 0;
  let nb = 0;
  let ns = 0;
  for (const r of sheet.relationships ?? []) {
    const from: RelHolder | undefined = byId.get(r.from) ?? boxById.get(r.from) ?? sumById.get(r.from);
    const to: RelHolder | undefined = byId.get(r.to) ?? boxById.get(r.to) ?? sumById.get(r.to);
    if (!from || !to) continue;
    // 外框和普通概要不管是哪一头都要有自己的标识，写回时靠它和节点的线分开
    if (!byId.has(r.from)) from.anchor ??= boxById.has(r.from) ? `_box${++nb}` : `_sum${++ns}`;
    to.anchor ??= byId.has(r.to) ? `r${++n}` : boxById.has(r.to) ? `_box${++nb}` : `_sum${++ns}`;
    (from.rels ??= []).push({ to: to.anchor, label: r.title.replace(/["%]/g, "").trim() });
  }
  // XMind 里设了整张图的结构：记进 frontmatter（和在结构菜单里选的一样）
  const fm = rootStructure ? `---\nmindmap: true\nmindmap-structure: ${rootStructure}\n---` : "---\nmindmap: true\n---";
  return { root, frontmatter: fm, preamble: "", rootFromHeading: true, style: st };
}

export function xmindSheetToMarkdown(
  sheet: XmindSheet,
  style: Partial<DocStyle> = {},
  imageLink?: (src: string) => string | null,
  fileLink?: (src: string) => string | null,
): string {
  return serializeMarkdown(xmindSheetToDoc(sheet, style, imageLink, fileLink));
}
