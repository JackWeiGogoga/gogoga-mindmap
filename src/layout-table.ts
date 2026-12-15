/**
 * 表格结构（树状表格）：每个节点是一个格子，第几级就在第几列；格子的高度是它下面所有叶子行加起来，
 * 格子之间不画连线、边框拼在一起（相邻格子叠 TABLE_LINE，两条边框落在同一条线上）。
 *
 * - 列宽：同一级共用一个宽度，取这一列有子节点的格子（和最后一列的格子）里最宽的自然宽度
 * - 层级深浅不一：浅的叶子一直延伸到最后一列；它比这几列加起来还宽时，多出来的加到最后一列
 * - 行高：叶子按自己的高度；上级的文字比下面几行加起来还高时，多出来的平均分给它的子格子（一路往下分）
 * - 折叠的节点当叶子排
 * - 第一期：表格里面不再嵌别的结构（子节点设的 %%layout%% 当没设）；外框、概要、标注、展开的备注都不画在格子里
 *
 * 根格子的中心在 (0, 0)，和别的结构一样；leftward（挂在父节点左边）时整块水平镜像，根格子在最右边一列
 */

import type { Bounds, LayoutResult, Placed, Size } from "./layout";
import type { MindNode } from "./model";

/** 相邻格子叠在一起的宽度：等于格子的边框粗细，两边的边框画在同一条线上 */
export const TABLE_LINE = 1;

export function layoutTable(root: MindNode, measure: (node: MindNode) => Size, leftward = false, skip?: Set<MindNode>): LayoutResult {
  const L = TABLE_LINE;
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
  /**
   * 格子至少要多宽：量到的宽度是 offsetWidth（取整过），一行字的节点实际可能宽零点几像素，
   * 格子正好设成取整后的宽度时最后一个字会折到下一行。多留 1px
   */
  const needW = (n: MindNode) => sizeOf(n).w + 1;

  // 每个格子在第几列（相对根）；一共几列
  const col = new Map<string, number>();
  let cols = 1;
  const visit = (n: MindNode, d: number) => {
    col.set(n.id, d);
    cols = Math.max(cols, d + 1);
    for (const c of kidsOf(n)) visit(c, d + 1);
  };
  visit(root, 0);

  // 列宽：有子节点的格子只占自己这一列；最后一列的格子也只占这一列
  const colW = new Array<number>(cols).fill(0);
  const leaves: MindNode[] = [];
  const widen = (n: MindNode) => {
    const d = col.get(n.id)!;
    if (kidsOf(n).length || d === cols - 1) colW[d] = Math.max(colW[d], needW(n));
    else leaves.push(n);
    for (const c of kidsOf(n)) widen(c);
  };
  widen(root);
  /** 从第 d 列一直到最后一列合起来的宽度 */
  const spanW = (d: number) => {
    let w = 0;
    for (let i = d; i < cols; i++) w += colW[i];
    return w - (cols - 1 - d) * L;
  };
  let short = 0;
  for (const n of leaves) short = Math.max(short, needW(n) - spanW(col.get(n.id)!));
  if (short > 0) colW[cols - 1] += short;
  const colX: number[] = [0];
  for (let i = 1; i < cols; i++) colX[i] = colX[i - 1] + colW[i - 1] - L;

  // 行高：下面几行（叠掉中间的边框）和自己的文字取高的
  const need = new Map<string, number>();
  const measureH = (n: MindNode): number => {
    const kids = kidsOf(n);
    let sum = 0;
    for (const c of kids) sum += measureH(c);
    if (kids.length) sum -= (kids.length - 1) * L;
    const h = Math.max(sizeOf(n).h, sum);
    need.set(n.id, h);
    return h;
  };
  const total = measureH(root);

  const placed = new Map<string, Placed>();
  const side = leftward ? "left" : "right";
  const x0 = -colW[0] / 2;
  const y0 = -total / 2;
  const width = spanW(0);
  const put = (n: MindNode, top: number, h: number) => {
    const d = col.get(n.id)!;
    const kids = kidsOf(n);
    const w = kids.length ? colW[d] : spanW(d);
    const x = x0 + colX[d];
    placed.set(n.id, { node: n, x: leftward ? -(x + w) : x, y: top, w, h, side, cell: root.id });
    if (!kids.length) return;
    let sum = 0;
    for (const c of kids) sum += need.get(c.id)!;
    sum -= (kids.length - 1) * L;
    const extra = (h - sum) / kids.length;
    let y = top;
    for (const c of kids) {
      const ch = need.get(c.id)! + extra;
      put(c, y, ch);
      y += ch - L;
    }
  };
  put(root, y0, total);

  const bounds: Bounds = { x: leftward ? -(x0 + width) : x0, y: y0, w: width, h: total };
  return { placed, boxes: [], summaries: [], callouts: [], notes: [], bounds };
}
