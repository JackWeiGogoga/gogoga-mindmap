/**
 * 框图结构：有子主题的节点是一个带标题的大框（标题在框内左上角），没有子主题的、折叠的是一张卡片，框套框、不画连线。
 *
 * - 框里的子项（卡片和里层的框）分列排：按笔记里的顺序先从上到下，再换到右边一列；列左对齐、顶对齐
 * - 列数按内容定（pickColumns）：让整个框放进一块 PANEL_ASPECT 比例的画面时最不用缩小，同级很多时不会拉得很长
 * - 同一列的卡片等宽，里层框按自己的内容定宽，不撑开
 * - 展开的备注：卡片的紧贴在标题下面，和卡片一样宽；框的放在标题下面、子项上面
 * - 第一期：框里不再嵌别的结构（子节点设的 %%layout%% 当没设）；外框、概要、标注不画
 *
 * 标题照旧是节点本身（Placed 的 x、y、w、h），大框记在 Placed.panel.frame 里，存的是相对节点左上角的偏移：
 * 分支、自由主题整块平移时大框跟着节点走，不用另外挪。要大框在画布上的位置用 panelFrame()。
 * 根标题的中心在 (0, 0)，和别的结构一样。挂在父节点左边时不镜像（整块贴着放），见 unmirrorPanels
 */

import { branchStructure, floatDefault, growsAgainst, isFishbone, isTimeline, isTimelineH, NOTE_GAP } from "./layout";
import type { Bounds, LayoutOptions, LayoutResult, Placed, PlacedNote, Size, Structure } from "./layout";
import { isTable } from "./layout-table";
import { type MindNode, ownLayout, visibleChildren, visibleTopics } from "./model";

/** 大框四边到内容的留白；标题（或标题下的备注）到子项的距离 */
export const PANEL_PAD = 12;
export const PANEL_HEAD_GAP = 8;
/** 标题右边给折叠按钮留的地方：框再窄，按钮也在框里 */
const TOGGLE_ROOM = 32;
/** 想要的宽高比：屏幕大多是横的 */
export const PANEL_ASPECT = 1.5;

export interface PanelInfo {
  /** 这张框图的根节点 id（整张图是中心主题，分支、自由主题是设了结构的那个节点） */
  root: string;
  /** 有子项的节点的大框：x、y 是相对节点左上角的偏移。没有就是一张卡片 */
  frame?: Bounds;
  /** 在父框里排在第几列（从 0 起；根没有） */
  col?: number;
}

/** 大框在画布上的位置；不是框（卡片、别的结构里的节点）返回 null */
export function panelFrame(p: Placed): Bounds | null {
  const f = p.panel?.frame;
  return f ? { x: p.x + f.x, y: p.y + f.y, w: f.w, h: f.h } : null;
}

/** 里面的东西当一整块看（和外层的兄弟比位置、画占位块时用）：框换成大框的位置，不再带框图的数据 */
export function solidBox(p: Placed): Placed {
  return p.panel ? { ...p, ...outerBox(p), panel: undefined } : p;
}

/** 节点占的地方：框是整个大框，其余就是节点框 */
export function outerBox(p: Placed): Bounds {
  return panelFrame(p) ?? p;
}

/**
 * 分列：items 按顺序排，返回每一列第一个的下标。
 * 一列一列地试：k 列时最矮能排多矮（二分列高，从上往下装、装不下就换列），看整个框（加上 extra 那一圈）的大小，
 * 取放进 PANEL_ASPECT 比例的画面时最不用缩小的。列数再多、已经比画面宽了就停，不用全试。
 * 多一列只好一点点的不换，免得打字时来回跳
 */
export function pickColumns(items: readonly Size[], gapX: number, gapY: number, extra: { w: number; h: number; minW: number }): number[] {
  if (items.length < 2) return items.length ? [0] : [];
  let sum = -gapY;
  let tallest = 0;
  for (const it of items) {
    sum += it.h + gapY;
    tallest = Math.max(tallest, it.h);
  }
  /** 列高不超过 max 时怎么分；超过 limit 列就放弃 */
  const fill = (max: number, limit: number): number[] | null => {
    const starts = [0];
    let h = -gapY;
    for (let i = 0; i < items.length; i++) {
      const next = h + gapY + items[i].h;
      if (next > max + 0.01 && h >= 0) {
        if (starts.length === limit) return null;
        starts.push(i);
        h = items[i].h;
      } else h = next;
    }
    return starts;
  };
  const sizeOf = (starts: readonly number[]): Size => {
    let w = -gapX;
    let h = 0;
    starts.forEach((s, c) => {
      const end = starts[c + 1] ?? items.length;
      let cw = 0;
      let ch = -gapY;
      for (let i = s; i < end; i++) {
        cw = Math.max(cw, items[i].w);
        ch += items[i].h + gapY;
      }
      w += cw + gapX;
      h = Math.max(h, ch);
    });
    return { w: Math.max(w, extra.minW) + extra.w, h: h + extra.h };
  };
  let best = [0];
  let size = sizeOf(best);
  let score = Math.max(size.w, size.h * PANEL_ASPECT);
  let bestScore = score;
  let hi = sum;
  for (let k = 2; k <= items.length && size.w < size.h * PANEL_ASPECT; k++) {
    // 每列高到「平均 + 最高的一个」一定装得下
    let lo = Math.max(tallest, sum / k - gapY);
    hi = Math.min(hi, Math.max(tallest, sum / k + tallest + gapY));
    let cols = fill(hi, k);
    while (cols && hi - lo > 0.5) {
      const mid = (lo + hi) / 2;
      const got = fill(mid, k);
      if (got) {
        cols = got;
        hi = mid;
      } else lo = mid;
    }
    if (!cols) break;
    size = sizeOf(cols);
    score = Math.max(size.w, size.h * PANEL_ASPECT);
    if (score < bestScore * 0.98) {
      best = cols;
      bestScore = score;
    }
  }
  return best;
}

interface Block extends Size {
  node: MindNode;
  title: Size;
  note: Size | null;
  /** 有子项的框才有 */
  cols?: { kids: Block[]; cardW: number; w: number }[];
}

export function layoutPanels(
  root: MindNode,
  measure: (node: MindNode) => Size,
  opts: Pick<LayoutOptions, "gapSibling">,
  skip?: Set<MindNode>,
  measureNote?: (node: MindNode) => Size | null,
): LayoutResult {
  const gapY = opts.gapSibling;
  const gapX = opts.gapSibling + 4;

  const build = (node: MindNode): Block => {
    const s = measure(node);
    // 量到的宽度取整过，正好设成它时最后一个字会折到下一行，多留 1px（和表格的格子一样）
    const title = { w: s.w + 1, h: s.h };
    const note = node.note && measureNote ? measureNote(node) : null;
    const kids = visibleChildren(node).filter((c) => !(node === root && skip?.has(c)));
    if (!kids.length) return { node, title, note, w: Math.max(title.w, note?.w ?? 0), h: title.h + (note?.h ?? 0) };
    const blocks = kids.map(build);
    const headH = title.h + (note ? NOTE_GAP + note.h : 0) + PANEL_HEAD_GAP;
    const minW = Math.max(title.w + TOGGLE_ROOM, note?.w ?? 0);
    const starts = pickColumns(blocks, gapX, gapY, { w: 2 * PANEL_PAD, h: headH + 2 * PANEL_PAD, minW });
    let w = -gapX;
    let h = 0;
    const cols = starts.map((from, c) => {
      const list = blocks.slice(from, starts[c + 1]);
      let cardW = 0;
      let colW = 0;
      let colH = -gapY;
      for (const b of list) {
        if (!b.cols) cardW = Math.max(cardW, b.w);
        colW = Math.max(colW, b.w);
        colH += b.h + gapY;
      }
      w += colW + gapX;
      h = Math.max(h, colH);
      return { kids: list, cardW, w: colW };
    });
    return { node, title, note, cols, w: Math.max(w, minW) + 2 * PANEL_PAD, h: headH + h + 2 * PANEL_PAD };
  };

  const placed = new Map<string, Placed>();
  const notes: PlacedNote[] = [];
  const put = (b: Block, x: number, y: number, cardW: number, col?: number): void => {
    const base = { node: b.node, side: "right", toggle: "right" } as const;
    const info: PanelInfo = { root: root.id, ...(col === undefined ? {} : { col }) };
    if (!b.cols) {
      placed.set(b.node.id, { ...base, x, y, w: cardW, h: b.title.h, panel: info });
      if (b.note) notes.push({ node: b.node, far: false, x, y: y + b.title.h, w: cardW, h: b.note.h });
      return;
    }
    const tx = x + PANEL_PAD;
    const ty = y + PANEL_PAD;
    placed.set(b.node.id, { ...base, x: tx, y: ty, w: b.title.w, h: b.title.h, panel: { ...info, frame: { x: -PANEL_PAD, y: -PANEL_PAD, w: b.w, h: b.h } } });
    let top = ty + b.title.h;
    if (b.note) {
      notes.push({ node: b.node, far: false, x: tx, y: top + NOTE_GAP, w: b.note.w, h: b.note.h });
      top += NOTE_GAP + b.note.h;
    }
    top += PANEL_HEAD_GAP;
    let cx = tx;
    for (const [i, col] of b.cols.entries()) {
      let cy = top;
      for (const k of col.kids) {
        put(k, cx, cy, col.cardW, i);
        cy += k.h + gapY;
      }
      cx += col.w + gapX;
    }
  };
  const top = build(root);
  const off = top.cols ? PANEL_PAD : 0;
  const x = -off - (top.cols ? top.title.w : top.w) / 2;
  const y = -off - top.title.h / 2;
  put(top, x, y, top.w);
  return { placed, boxes: [], summaries: [], callouts: [], notes, bounds: { x, y, w: top.w, h: top.h } };
}

/**
 * 排好的一块马上要整块水平镜像（x → -(x + w)）时先调一次：把里面的框图各自在原地翻一遍，
 * 镜像以后正好翻回来，等于整块只平移，列的先后、标题在左上角都不变。没有框图时原样返回
 */
export function unmirrorPanels(r: LayoutResult): LayoutResult {
  const blocks = new Map<string, Bounds>();
  for (const p of r.placed.values()) if (p.panel?.root === p.node.id) blocks.set(p.node.id, outerBox(p));
  if (!blocks.size) return r;
  const flip = (q: Bounds, root: string): number => {
    const b = blocks.get(root)!;
    return 2 * b.x + b.w - (q.x + q.w);
  };
  const placed = new Map<string, Placed>();
  for (const [id, p] of r.placed) placed.set(id, p.panel ? { ...p, x: flip(p, p.panel.root) } : p);
  const notes = r.notes.map((n) => {
    const root = r.placed.get(n.node.id)?.panel?.root;
    return root === undefined ? n : { ...n, x: flip(n, root) };
  });
  return { ...r, placed, notes };
}

export type PanelRole = "head" | "card";

/**
 * 图里哪些节点排在框图里，是大框的标题还是一张卡片。排版之前就要知道（标题和卡片的样式不同，量出来的大小也不同），
 * 所以按结构往下推，规则和 layout.ts 一样：时间轴、鱼骨图的主主题设的结构不算，表格、框图里面不再嵌别的结构
 */
export function panelRoles(base: MindNode, map: Structure): Map<MindNode, PanelRole> {
  const roles = new Map<MindNode, PanelRole>();
  const floats = new Set(base.parent ? [] : visibleChildren(base).filter((c) => c.float));
  const kidsOf = (n: MindNode) => (n === base && floats.size ? visibleChildren(n).filter((c) => !floats.has(c)) : visibleChildren(n));
  const mark = (n: MindNode): void => {
    const kids = kidsOf(n);
    roles.set(n, kids.length ? "head" : "card");
    kids.forEach(mark);
  };
  /** n 的子节点按 s 排；up：组织结构图（向上） */
  const visit = (n: MindNode, s: Structure, up: boolean): void => {
    if (s === "panels") return mark(n);
    if (isTable(s)) return;
    if (s === "org-up") return visit(n, "org-down", true);
    const axis = isTimeline(s) || isFishbone(s);
    const inner: Structure = isTimelineH(s) || isFishbone(s) ? "tree-right" : axis ? "logic-right" : s;
    for (const c of kidsOf(n)) {
      const own = ownLayout(c);
      if (own && !axis && !growsAgainst(own, s, false, up)) visit(c, branchStructure(own, false).structure, false);
      else visit(c, inner, up);
    }
    for (const t of visibleTopics(n)) visit(t, s === "org-down" ? "org-down" : "logic-right", false);
  };
  visit(base, map, false);
  for (const f of floats) {
    const own = ownLayout(f);
    visit(f, own ? branchStructure(own, false).structure : floatDefault(map), false);
  }
  return roles;
}
