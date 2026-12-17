/**
 * 大图虚拟化的纯逻辑：哪些节点建 DOM、视口什么时候算出界、尺寸变了以哪个节点为锚、节点尺寸的缓存和估算。
 * 不碰 DOM，单测见 scripts/tests/virtual.test.ts。
 *
 * 规则：
 * - 看得见的节点超过 VIRTUAL_THRESHOLD 个才启用；小图照旧全部建 DOM。
 * - 建 DOM 的范围 = 视口上下左右各再加 WINDOW_MARGIN 屏。视口（放大 REFRESH_MARGIN 屏后）出了已建范围才重算，平移中不频繁增删。
 * - 范围里节点太多（缩得很小）时先收掉余量；屏幕上看得见的节点一个都不丢（宁可多建，不能露出空白）。
 * - 钉住的节点（选中、编辑中、播放中的视频……）不管在不在范围里都留着。
 */

import { headingRe } from "./heading-limit";

export const VIRTUAL_THRESHOLD = 300;
export const WINDOW_MARGIN = 0.75;
export const REFRESH_MARGIN = 0.15;
/** 范围里超过这么多个节点时，只留屏幕上的（加一点点余量） */
export const MAX_DOM_NODES = 1500;
/** 镜头飞之前一次建好整段路程：超过这么多个节点就只补建终点附近的（起点的留着，落地后再收） */
export const FLIGHT_MAX_NODES = 600;
const TIGHT_MARGIN = 0.1;
/**
 * 收掉余量以后，视口离已建范围的边不到这么多屏就重算。要比 TIGHT_MARGIN 小，不然原地不动也算出界、每一帧都重算；
 * 又不能小太多：攒到快露白才补，一次要建两百多个，平移会一顿一顿的
 */
const TIGHT_REFRESH = 0.08;
/**
 * 范围里至少这么多个节点（很密：框图缩得很小时）时，平移中只补建、不拆：拆一个节点会让浏览器连带重算一大片样式，
 * 停下来再一起拆（见 canvas 的 refreshWindow）。普通结构缩到最小也就四五百个，走不到
 */
export const DENSE_NODES = 800;
/** 先留着没拆的最多攒这么多个，再多就边平移边拆 */
export const KEEP_EXTRA = 2500;
/** 很密时平移中一帧最多补建这么多个屏幕外的（屏幕上的不受限，当场全建） */
export const BUILD_BATCH = 120;
/** 停下来以后每批拆这么多个 */
export const TRIM_BATCH = 120;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface View {
  tx: number;
  ty: number;
  k: number;
  /** 画布宽高（屏幕像素） */
  w: number;
  h: number;
}

/** 视口在世界坐标里的矩形，每边再加 margin 屏 */
export function worldRect(v: View, margin: number): Rect {
  const k = v.k || 1;
  return {
    x: (-v.tx - margin * v.w) / k + 0,
    y: (-v.ty - margin * v.h) / k + 0,
    w: (v.w * (1 + 2 * margin)) / k,
    h: (v.h * (1 + 2 * margin)) / k,
  };
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function contains(outer: Rect, inner: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

export interface Placed {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 要建 DOM 的节点和这次覆盖到的世界矩形。
 * 先按正常余量取；超过上限就收成几乎只有屏幕那么大（屏幕上的节点一个不少）。
 * refresh：这样建的话，视口离边还剩多少屏时重算，传给 needsRefresh
 */
export function selectWindow(placed: Iterable<Placed>, v: View, pinned: Iterable<string>, max = MAX_DOM_NODES): { ids: Set<string>; covered: Rect; refresh: number } {
  const list = [...placed];
  let covered = worldRect(v, WINDOW_MARGIN);
  let ids = new Set<string>();
  for (const p of list) if (intersects(p, covered)) ids.add(p.id);
  let refresh = REFRESH_MARGIN;
  if (ids.size > max) {
    refresh = TIGHT_REFRESH;
    covered = worldRect(v, TIGHT_MARGIN);
    ids = new Set<string>();
    for (const p of list) if (intersects(p, covered)) ids.add(p.id);
  }
  for (const id of pinned) ids.add(id);
  return { ids, covered, refresh };
}

/**
 * 这一帧先建哪些：碰到屏幕的全要，再按离屏幕由近到远补到 limit 个
 */
export function buildOrder(ids: string[], placed: ReadonlyMap<string, Rect>, v: View, limit: number): string[] {
  const s = worldRect(v, 0);
  const far = (id: string): number => {
    const p = placed.get(id);
    if (!p || intersects(p, s)) return -1;
    return Math.max(s.x - p.x - p.w, p.x - s.x - s.w, s.y - p.y - p.h, p.y - s.y - s.h, 0);
  };
  const list = ids.map((id) => ({ id, d: far(id) })).sort((a, b) => a.d - b.d);
  const seen = list.findIndex((it) => it.d >= 0);
  return list.slice(0, Math.max(limit, seen < 0 ? list.length : seen)).map((it) => it.id);
}

/**
 * 镜头从 from 飞到 to（演示、平滑居中）：能同时框住起点和终点两个画面的视口。
 * 飞之前按它一次建好，路上每一帧就不用再建、拆节点（一帧建拆上百个，iPhone 上 Obsidian 会崩溃重启）
 */
export function flightView(from: View, to: View): View {
  const a = worldRect(from, 0);
  const b = worldRect(to, 0);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.max(a.x + a.w, b.x + b.w) - x;
  const h = Math.max(a.y + a.h, b.y + b.h) - y;
  const k = Math.min(from.w / w, from.h / h);
  return { k, tx: -x * k + (from.w - w * k) / 2, ty: -y * k + (from.h - h * k) / 2, w: from.w, h: from.h };
}

/** 视口（每边再加 margin 屏）还在已建范围里就不用动 */
export function needsRefresh(covered: Rect | null, v: View, margin = REFRESH_MARGIN): boolean {
  if (!covered) return true;
  return !contains(covered, worldRect(v, margin));
}

/**
 * 尺寸变了重新排版时，屏幕上不动的那个节点：选中的在屏幕上就是它，否则屏幕上离中心最近的（只在 candidates 里挑）
 */
export function pickAnchor(placed: ReadonlyMap<string, Rect>, candidates: Iterable<string>, preferred: string | null, v: View): string | null {
  const screen = worldRect(v, 0);
  const pref = preferred ? placed.get(preferred) : undefined;
  if (preferred && pref && intersects(pref, screen)) return preferred;
  const cx = screen.x + screen.w / 2;
  const cy = screen.y + screen.h / 2;
  let best: string | null = null;
  let bestD = Infinity;
  for (const id of candidates) {
    const p = placed.get(id);
    if (!p || !intersects(p, screen)) continue;
    const d = (p.x + p.w / 2 - cx) ** 2 + (p.y + p.h / 2 - cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

// ---------- 尺寸 ----------

export interface Size {
  w: number;
  h: number;
}

/** 53 位的 FNV-1a，节点内容签名很长，存盘时换成短的 key */
export function hashKey(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822507);
  }
  return ((h2 >>> 0) & 0x1fffff).toString(36) + (h1 >>> 0).toString(36);
}

interface Entry extends Size {
  /** 量过 DOM 的真实尺寸；估算的不算 */
  real: boolean;
  /** 从本机缓存读进来、这次还没在页面上核对过 */
  stored: boolean;
  used: number;
}

/**
 * 节点尺寸，按「尺寸签名」（内容 + 影响大小的外观，见 canvas 的 sizeKey）记。
 * 真实尺寸不会被估算盖掉；从本机缓存读进来的也算真实，但页面上量到不一样时以页面为准。
 */
export class SizeStore {
  private map = new Map<string, Entry>();
  private gen = 0;
  /** 有新的真实尺寸还没存盘 */
  dirty = false;

  beginPass(): void {
    this.gen++;
  }

  get(key: string): (Size & { real: boolean; stored: boolean }) | undefined {
    const e = this.map.get(key);
    if (!e) return undefined;
    e.used = this.gen;
    return { w: e.w, h: e.h, real: e.real, stored: e.stored };
  }

  /** 量到的真实尺寸；返回和之前记的是否不同（之前没有也算不同） */
  setReal(key: string, s: Size): boolean {
    const e = this.map.get(key);
    const changed = !e || Math.abs(e.w - s.w) > 0.5 || Math.abs(e.h - s.h) > 0.5;
    if (changed || !e?.real) this.dirty = true;
    this.map.set(key, { w: s.w, h: s.h, real: true, stored: false, used: this.gen });
    return changed;
  }

  setEstimate(key: string, s: Size): void {
    if (this.map.get(key)?.real) return;
    this.map.set(key, { w: s.w, h: s.h, real: false, stored: false, used: this.gen });
  }

  /** 从本机缓存读进来的（真实尺寸，但还没核对） */
  load(entries: Record<string, [number, number]>): void {
    for (const [k, [w, h]] of Object.entries(entries)) {
      if (this.map.get(k)?.real && !this.map.get(k)?.stored) continue;
      this.map.set(k, { w, h, real: true, stored: true, used: this.gen });
    }
  }

  /** 存盘用：只要真实尺寸、只要 keys 里的（这张图现在用到的） */
  dump(keys: Iterable<string>): Record<string, [number, number]> {
    const out: Record<string, [number, number]> = {};
    for (const k of keys) {
      const e = this.map.get(k);
      if (e?.real) out[k] = [e.w, e.h];
    }
    return out;
  }

  /** 丢掉从本机缓存读进来、还没核对过的（发现外观变了，缓存整份不可信） */
  dropStored(): void {
    for (const [k, e] of this.map) if (e.stored) this.map.delete(k);
  }

  dropEstimates(): void {
    for (const [k, e] of this.map) if (!e.real) this.map.delete(k);
  }

  /** 超过 limit 条时丢掉这一轮没用到的 */
  prune(limit: number): void {
    if (this.map.size <= limit) return;
    for (const [k, e] of this.map) if (e.used !== this.gen) this.map.delete(k);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

/** 估算一个节点的尺寸要用到的这一层的外观（从页面上同一层的真实节点读出来） */
export interface TierMetrics {
  /** canvas 的 font 写法 */
  font: string;
  /** 一行的高度 */
  lineH: number;
  /** 左右内边距 + 边框 */
  padX: number;
  /** 上下内边距 + 边框 */
  padY: number;
  /** 节点（外框）最大宽度；0 表示不限 */
  maxW: number;
  /** 节点最小宽度、高度 */
  minW: number;
  minH: number;
  /** 文字字号（像素），估公式宽度用 */
  px: number;
}

/**
 * 节点文字粗略变成显示出来的样子：去掉 Markdown 记号、链接只留显示文字、公式按长度折算。
 * 只用来估尺寸，差一点没关系（建 DOM 后会量真实的）
 */
export function displayText(text: string): { text: string; mathEm: number } {
  let mathEm = 0;
  let s = text.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_m, a: string | undefined, b: string | undefined) => {
    const tex = (a ?? b ?? "").replace(/\\[a-zA-Z]+/g, "x").replace(/[{}^_\s]/g, "");
    mathEm += Math.max(1, tex.length * 0.55);
    return "";
  });
  s = s
    .replace(/%%[\s\S]*?%%/g, "")
    .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|==|`)/g, "")
    .replace(/(^|\s)[*_]([^*_]+)[*_]/g, "$1$2")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+(\[[ xX]\]\s*)?/gm, "")
    .replace(headingRe("^#{H}\\s+", "gm"), "");
  return { text: s, mathEm };
}

/**
 * 估一个节点的尺寸：按最大宽度折行，行数 × 行高。measure 量一段文字的宽度（canvas measureText）
 */
export function estimateSize(text: string, m: TierMetrics, measure: (s: string) => number): Size {
  const { text: shown, mathEm } = displayText(text);
  const maxText = m.maxW > 0 ? Math.max(20, m.maxW - m.padX) : Infinity;
  let lines = 0;
  let widest = 0;
  const paras = shown.split("\n");
  paras.forEach((para, i) => {
    let w = measure(para);
    if (i === 0) w += mathEm * m.px;
    if (w <= maxText) {
      lines += 1;
      widest = Math.max(widest, w);
    } else {
      lines += Math.ceil(w / maxText);
      widest = maxText;
    }
  });
  const w = Math.max(m.minW, Math.ceil(widest + m.padX));
  const h = Math.max(m.minH, Math.ceil(Math.max(1, lines) * m.lineH + m.padY));
  return { w: m.maxW > 0 ? Math.min(w, m.maxW) : w, h };
}
