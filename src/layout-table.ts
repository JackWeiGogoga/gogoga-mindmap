/**
 * 表格结构（树状表格）：每个节点是一个格子，格子之间不画连线、边框拼在一起（相邻格子叠 TABLE_LINE，两条边框落在同一条线上）。
 *
 * 两种排法：
 * - table：第几级就在第几列，格子的高度是它下面所有叶子行加起来
 * - table-top（标题在顶部）：根和它的子节点各占一整行（横条），横条从上往下排；再往下的节点照 table 分列，第三级是第一列
 *
 * - 列宽：同一列共用一个宽度，取这一列里最宽的自然宽度；手动拖过宽度（%%w=…%%）的按拖的来，别的格子跟着折行
 * - 跨列的格子（层级浅的叶子一直延伸到最后一列；横条占满整行）比这几列加起来还宽时，多出来的加到最后一列；
 *   最后一列手动拖过就不加，它们自己折行
 * - 格子实际的宽度和自然宽度不一样时，按实际宽度重新量高度（opts.cells.heights）
 * - 行高：叶子按自己的高度；上级的文字比下面几行加起来还高时，多出来的平均分给它的子格子（一路往下分）
 * - 折叠的节点当叶子排
 * - 第一期：表格里面不再嵌别的结构（子节点设的 %%layout%% 当没设）；外框、概要、标注、展开的备注都不画在格子里
 *
 * 根格子的中心在 (0, 0)，和别的结构一样；leftward（挂在父节点左边）时整块水平镜像，第一列在最右边
 */

import type { Bounds, LayoutOptions, LayoutResult, Placed, Size, Structure } from "./layout";
import { type MindNode, NODE_MIN_WIDTH } from "./model";

/** 相邻格子叠在一起的宽度：等于格子的边框粗细，两边的边框画在同一条线上 */
export const TABLE_LINE = 1;

export function isTable(s: Structure | undefined): boolean {
  return s === "table" || s === "table-top";
}

/** 表格向画布要的东西；不给就用节点自己的宽度、自然高度 */
export interface CellSizing {
  /** 手动设的宽度（正在拖的按拖到的算） */
  width(node: MindNode): number | undefined;
  /** 内容折不了行（图片、视频、节点里的表格）：列不能比它窄 */
  rigid(node: MindNode): boolean;
  /** 这些格子在给定宽度下各有多高；一次问完，只强制一次布局 */
  heights(want: Map<MindNode, number>): Map<MindNode, number>;
}

/** 格子在表里的位置，拖宽度时用来找同一列的格子 */
export interface CellInfo {
  /** 第几列（从 0 起） */
  col: number;
  /** 一直延伸到最后一列的格子（浅的叶子、横条）：拖它改的是最后一列 */
  span?: boolean;
  /** 在最后一列 */
  last?: boolean;
  /** 占一整行的标题 */
  band?: boolean;
  /** 横条连同它下面的内容一共多高 */
  block?: number;
}

export function layoutTable(root: MindNode, measure: (node: MindNode) => Size, opts: Pick<LayoutOptions, "structure" | "leftward" | "cells">, skip?: Set<MindNode>): LayoutResult {
  const L = TABLE_LINE;
  const leftward = !!opts.leftward;
  const top = opts.structure === "table-top";
  const kidsOf = (n: MindNode): MindNode[] => {
    if (n.folded) return [];
    return n === root && skip?.size ? n.children.filter((c) => !skip.has(c)) : n.children;
  };
  const sizes = new Map<string, Size>();
  const sizeOf = (n: MindNode): Size => {
    let s = sizes.get(n.id);
    if (!s) {
      s = measure(n);
      sizes.set(n.id, s);
    }
    return s;
  };
  const given = (n: MindNode) => (opts.cells ? opts.cells.width(n) : n.width);
  /**
   * 格子至少要多宽：量到的宽度是 offsetWidth（取整过），一行字的节点实际可能宽零点几像素，
   * 格子正好设成取整后的宽度时最后一个字会折到下一行。多留 1px
   */
  const needW = (n: MindNode) => given(n) ?? sizeOf(n).w + 1;

  // 每个格子在第几列；一共几列
  const bands: MindNode[] = top ? [root, ...kidsOf(root)] : [];
  const isBand = new Set(bands);
  const col = new Map<MindNode, number>();
  const cells: MindNode[] = [];
  let cols = 1;
  const visit = (n: MindNode, d: number) => {
    col.set(n, d);
    cells.push(n);
    cols = Math.max(cols, d + 1);
    for (const c of kidsOf(n)) visit(c, d + 1);
  };
  if (top) {
    for (const b of bands) {
      col.set(b, 0);
      cells.push(b);
      if (b !== root) for (const c of kidsOf(b)) visit(c, 0);
    }
  } else visit(root, 0);
  // 只有横条、没有下级时，横条就是那唯一一列
  const onlyBands = top && cells.length === bands.length;
  const isSpan = (n: MindNode) => (isBand.has(n) ? !onlyBands : !kidsOf(n).length && col.get(n)! < cols - 1);

  // 列宽
  const groups: MindNode[][] = Array.from({ length: cols }, () => []);
  const spans: MindNode[] = [];
  for (const n of cells) (isSpan(n) ? spans : groups[col.get(n)!]).push(n);
  /** 拖过宽度的格子里最宽的；折不了行的内容照样要放得下 */
  const fixedW = (list: MindNode[]): number | null => {
    let w = 0;
    for (const n of list) w = Math.max(w, given(n) ?? 0);
    if (!w) return null;
    w = Math.max(w, NODE_MIN_WIDTH);
    for (const n of list) if (given(n) === undefined && opts.cells?.rigid(n)) w = Math.max(w, needW(n));
    return w;
  };
  let lastFixed = false;
  const colW = groups.map((list, i) => {
    const f = fixedW(list);
    if (f !== null && i === cols - 1) lastFixed = true;
    if (f !== null) return f;
    let w = 0;
    for (const n of list) w = Math.max(w, needW(n));
    return w;
  });
  /** 从第 d 列一直到最后一列合起来的宽度 */
  const spanW = (d: number) => {
    let w = 0;
    for (let i = d; i < cols; i++) w += colW[i];
    return w - (cols - 1 - d) * L;
  };
  let short = 0;
  for (const n of spans) if (!lastFixed || opts.cells?.rigid(n)) short = Math.max(short, needW(n) - spanW(col.get(n)!));
  if (short > 0) colW[cols - 1] += short;
  const colX: number[] = [0];
  for (let i = 1; i < cols; i++) colX[i] = colX[i - 1] + colW[i - 1] - L;
  const widthOf = (n: MindNode) => (isSpan(n) ? spanW(col.get(n)!) : colW[col.get(n)!]);

  // 实际宽度下的高度：变窄的要多折几行，变宽的（跨列的）折过行的可以少折
  const want = new Map<MindNode, number>();
  if (opts.cells) {
    let line = Infinity;
    for (const n of cells) line = Math.min(line, sizeOf(n).h);
    for (const n of cells) {
      const w = widthOf(n);
      const s = sizeOf(n);
      if (w < s.w || (w > s.w + 1 && s.h > line + 1)) want.set(n, w);
    }
  }
  const fitted = want.size ? opts.cells!.heights(want) : null;
  const ownH = (n: MindNode) => fitted?.get(n) ?? sizeOf(n).h;

  // 行高：下面几行（叠掉中间的边框）和自己的文字取高的；横条只算自己那一行
  const need = new Map<MindNode, number>();
  const measureH = (n: MindNode): number => {
    const kids = kidsOf(n);
    let sum = 0;
    for (const c of kids) sum += measureH(c);
    if (kids.length) sum -= (kids.length - 1) * L;
    const h = Math.max(ownH(n), sum);
    need.set(n, h);
    return h;
  };

  const placed = new Map<string, Placed>();
  const side = leftward ? "left" : "right";
  const place = (n: MindNode, x0: number, y: number, h: number, block?: number) => {
    const d = col.get(n)!;
    const w = widthOf(n);
    const x = x0 + colX[d];
    const span = isSpan(n);
    const info: CellInfo = { col: d, ...(span ? { span } : {}), ...(!span && d === cols - 1 ? { last: true } : {}), ...(isBand.has(n) ? { band: true, block: block ?? h } : {}) };
    placed.set(n.id, { node: n, x: leftward ? -(x + w) : x, y, w, h, side, cell: root.id, cellInfo: info });
  };
  const put = (n: MindNode, x0: number, y0: number, h: number) => {
    place(n, x0, y0, h);
    const kids = kidsOf(n);
    if (!kids.length) return;
    let sum = 0;
    for (const c of kids) sum += need.get(c)!;
    sum -= (kids.length - 1) * L;
    const extra = (h - sum) / kids.length;
    let y = y0;
    for (const c of kids) {
      const ch = need.get(c)! + extra;
      put(c, x0, y, ch);
      y += ch - L;
    }
  };

  const width = spanW(0);
  let x0: number;
  let y0: number;
  let total: number;
  if (top) {
    x0 = -width / 2;
    y0 = -ownH(root) / 2;
    let y = y0 + ownH(root) - L;
    for (const b of bands) {
      if (b === root) continue;
      const start = y;
      y += ownH(b) - L;
      for (const c of kidsOf(b)) {
        const h = measureH(c);
        put(c, x0, y, h);
        y += h - L;
      }
      place(b, x0, start, ownH(b), y + L - start);
    }
    total = y + L - y0;
    place(root, x0, y0, ownH(root), total);
  } else {
    total = measureH(root);
    x0 = -colW[0] / 2;
    y0 = -total / 2;
    put(root, x0, y0, total);
  }

  const bounds: Bounds = { x: leftward ? -(x0 + width) : x0, y: y0, w: width, h: total };
  return { placed, boxes: [], summaries: [], callouts: [], notes: [], bounds };
}

/**
 * 拖 node 的宽度时改的是哪一列：holders 是决定这一列宽度的全部格子，target 是宽度存在哪个格子上，
 * before 是 node 左边（它跨着的前几列）已经占掉的宽度：列宽 = node 的宽度 - before。不在表格里返回 null
 */
export function tableColumn(placed: Map<string, Placed>, node: MindNode): { holders: MindNode[]; target: MindNode; before: number } | null {
  const p = placed.get(node.id);
  if (!p?.cell || !p.cellInfo) return null;
  const mates = [...placed.values()].filter((q) => q.cell === p.cell && q.cellInfo);
  if (!p.cellInfo.span && !p.cellInfo.last) return { holders: mates.filter((q) => !q.cellInfo!.span && q.cellInfo!.col === p.cellInfo!.col).map((q) => q.node), target: node, before: 0 };
  const last = mates.filter((q) => q.cellInfo!.last);
  const holders = [...last, ...mates.filter((q) => q.cellInfo!.span)].map((q) => q.node);
  const target = p.cellInfo.last ? node : (last.find((q) => q.node.width) ?? last[0])?.node;
  const lastW = last[0]?.w ?? p.w;
  return target ? { holders, target, before: p.w - lastW } : null;
}
