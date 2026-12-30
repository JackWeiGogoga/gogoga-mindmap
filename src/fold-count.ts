/**
 * 折叠节点徽章计数：默认只统计直接下一级子节点，可选统计整棵子树的全部节点（含嵌套折叠分支）。
 * 复用了 model.ts 的 countDescendants（不跳过内部折叠节点，默认不含已被 stripHidden 摘出的隐藏节点，不含概要主题）。
 */
import { countDescendants, type MindNode } from "./model";

export type FoldCountMode = "children" | "descendants";

export const FOLD_COUNT_MAX = 999;

export function normalizeFoldCount(value: unknown): FoldCountMode {
  return value === "descendants" ? "descendants" : "children";
}

export function foldCountOf(node: MindNode, mode: FoldCountMode = "children"): number {
  return mode === "descendants" ? countDescendants(node) : node.children.length;
}

export function foldBadgeText(count: number): string {
  return count > FOLD_COUNT_MAX ? `${FOLD_COUNT_MAX}+` : String(count);
}
