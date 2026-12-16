import { taskState } from "./inline";
import type { MindNode } from "./model";

/** 任务完成度怎么显示（群里蝈蝈的建议）：关、百分比、完成数/总数、两者都显示 */
export type TaskProgressMode = "off" | "percent" | "count" | "both";

/**
 * 节点下面任务的完成情况。只显示在「清单的上一级非清单节点」上：节点自己不是任务、直接子节点里有任务。
 * 数的时候整棵子树里的任务都算（子任务各算一项），中间隔着普通节点（比如分组）的也算进来（#91）；
 * 那个普通节点下面直接有任务的话，它自己也显示它那一组的。
 * 节点带 %%progress%% 的（右键「显示任务汇总」）不管直接下级有没有任务，都汇总整棵子树（#91）。
 * 不是这种节点、或者下面一个任务都没有，返回 null
 */
export function taskProgress(node: MindNode): { done: number; total: number } | null {
  if (taskState(node.text)) return null;
  if (!node.progress && !node.children.some((c) => taskState(c.text))) return null;
  let done = 0;
  let total = 0;
  const walk = (n: MindNode): void => {
    const s = taskState(n.text);
    if (s) {
      total += 1;
      if (s === "done") done += 1;
    }
    for (const c of n.children) walk(c);
  };
  for (const c of node.children) walk(c);
  return total ? { done, total } : null;
}

/** 显示的文字：20%、1/5、1/5 · 20%。百分比向下取整，没全做完不会显示成 100% */
export function progressLabel(p: { done: number; total: number }, mode: TaskProgressMode): string {
  const pct = `${Math.floor((p.done / p.total) * 100)}%`;
  const count = `${p.done}/${p.total}`;
  if (mode === "percent") return pct;
  if (mode === "count") return count;
  return `${count} · ${pct}`;
}
