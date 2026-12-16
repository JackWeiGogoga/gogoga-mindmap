import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { progressLabel, taskProgress } from "../../src/task-progress";
import type { MindNode } from "../../src/model";

const find = (n: MindNode, text: string): MindNode | null => {
  if (n.text === text) return n;
  for (const c of n.children) {
    const r = find(c, text);
    if (r) return r;
  }
  return null;
};
const doc = parseMarkdown(`# 根

## 无序转md
- [ ] 任务1
- [x] 任务2
	- [x] 任务2子项1
	- [ ] 任务2子项2
- 普通
	- [x] 隔开的任务
	- 再隔一层
		- [ ] 更深的任务

## 没有任务
- 甲
	- 乙

## 只有分组
- 分组甲
	- [x] 甲1

## 全做完
- [x] 一
- [X] 二
`);

test("清单的上一级：整棵子树的任务都算，子任务各算一项，隔着普通节点的也算（#91）", () => {
  assert.deepEqual(taskProgress(find(doc.root, "无序转md")!), { done: 3, total: 6 });
});

test("中间的普通节点：直接有任务的显示它自己那一组（含更深的）", () => {
  assert.deepEqual(taskProgress(find(doc.root, "普通")!), { done: 1, total: 2 });
  assert.deepEqual(taskProgress(find(doc.root, "再隔一层")!), { done: 0, total: 1 });
});

test("直接子节点没有任务、只有分组的：不显示", () => {
  assert.equal(taskProgress(find(doc.root, "只有分组")!), null);
  assert.deepEqual(taskProgress(find(doc.root, "分组甲")!), { done: 1, total: 1 });
});

test("任务节点自己、没有任务的节点：不显示", () => {
  assert.equal(taskProgress(find(doc.root, "[x] 任务2")!), null);
  assert.equal(taskProgress(find(doc.root, "没有任务")!), null);
  assert.equal(taskProgress(find(doc.root, "甲")!), null);
});

test("只有直接子节点有任务才显示：上面的祖先不汇总", () => {
  assert.equal(taskProgress(doc.root), null);
});

test("[X] 大写也算完成", () => {
  assert.deepEqual(taskProgress(find(doc.root, "全做完")!), { done: 2, total: 2 });
});

test("显示文字：百分比向下取整", () => {
  assert.equal(progressLabel({ done: 1, total: 5 }, "percent"), "20%");
  assert.equal(progressLabel({ done: 2, total: 3 }, "percent"), "66%");
  assert.equal(progressLabel({ done: 1, total: 5 }, "count"), "1/5");
  assert.equal(progressLabel({ done: 1, total: 5 }, "both"), "1/5 · 20%");
  assert.equal(progressLabel({ done: 5, total: 5 }, "percent"), "100%");
});

const sum = parseMarkdown(`# 总 %%progress%%

## 前端
- [x] js
- [ ] css

## 后端
- [ ] java

## 空的 %%progress%%
- 甲
`);

test("%%progress%%：没有直接任务的节点也汇总整棵子树（#91）", () => {
  assert.deepEqual(taskProgress(sum.root), { done: 1, total: 3 });
  assert.deepEqual(taskProgress(find(sum.root, "前端")!), { done: 1, total: 2 });
});

test("%%progress%% 下面没有任务：不显示", () => {
  assert.equal(taskProgress(find(sum.root, "空的")!), null);
});

test("%%progress%% 写回原样保留，去掉后不再写", () => {
  const md = serializeMarkdown(sum);
  assert.match(md, /^# 总\n%%progress%%$/m);
  assert.match(md, /^## 空的\n%%progress%%$/m);
  sum.root.progress = undefined;
  assert.doesNotMatch(serializeMarkdown(sum), /^# 总\n%%/m);
});
