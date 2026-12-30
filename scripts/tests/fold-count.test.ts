import assert from "node:assert/strict";
import test from "node:test";
import { exportBox } from "../../src/export";
import { FOLD_COUNT_MAX, foldBadgeText, foldCountOf, normalizeFoldCount } from "../../src/fold-count";
import { parseMarkdown } from "../../src/markdown";
import type { MindNode } from "../../src/model";

const find = (n: MindNode, text: string): MindNode | null => {
  if (n.text === text) return n;
  for (const c of n.children) {
    const r = find(c, text);
    if (r) return r;
  }
  return null;
};

test("normalizeFoldCount：只认 descendants，其余都回退为 children", () => {
  assert.equal(normalizeFoldCount("children"), "children");
  assert.equal(normalizeFoldCount("descendants"), "descendants");
  assert.equal(normalizeFoldCount(undefined), "children");
  assert.equal(normalizeFoldCount(null), "children");
  assert.equal(normalizeFoldCount("all"), "children");
  assert.equal(normalizeFoldCount(123), "children");
});

test("foldBadgeText：超过 999 显示 999+，其余原样显示", () => {
  assert.equal(FOLD_COUNT_MAX, 999);
  assert.equal(foldBadgeText(1), "1");
  assert.equal(foldBadgeText(9), "9");
  assert.equal(foldBadgeText(12), "12");
  assert.equal(foldBadgeText(123), "123");
  assert.equal(foldBadgeText(999), "999");
  assert.equal(foldBadgeText(1000), "999+");
  assert.equal(foldBadgeText(5432), "999+");
});

const SAMPLE = `# 根

## 主分支 %%fold%%
- 直接1
	- 嵌套折叠 %%fold%%
		- 深层1
		- 深层2
			- 最深层
- 直接2
- 隐藏节点 %%hide%%
	- 隐藏子节点
- 

## 空节点

## 概要分支
- 甲
	- 概要子
- 乙
- 汇总 %%summary-topic=2%%
	- 汇总子

## 自由主题 %%float x=200 y=200%%
- 自由子1
	- 自由孙1
`;

test("foldCountOf：默认仅直接子节点，descendants 包含嵌套折叠、空节点与自由主题", () => {
  const doc = parseMarkdown(SAMPLE);
  const main = find(doc.root, "主分支")!;
  // 直接子节点：直接1、直接2、空节点（隐藏节点默认被 stripHidden 摘出）
  assert.equal(foldCountOf(main), 3);
  assert.equal(foldCountOf(main, "children"), 3);
  // 全部子孙：直接1、嵌套折叠、深层1、深层2、最深层、直接2、空节点 = 7
  assert.equal(foldCountOf(main, "descendants"), 7);

  // 打开「显示隐藏的节点」后，隐藏节点及其子树也计入
  const shown = parseMarkdown(SAMPLE, { showHidden: true });
  const mainShown = find(shown.root, "主分支")!;
  assert.equal(foldCountOf(mainShown, "children"), 4);
  assert.equal(foldCountOf(mainShown, "descendants"), 9);

  // 叶子节点与空节点均为 0
  const leaf = find(doc.root, "空节点")!;
  assert.equal(foldCountOf(leaf, "children"), 0);
  assert.equal(foldCountOf(leaf, "descendants"), 0);

  // 根节点包含自由主题及其子节点
  assert.equal(foldCountOf(doc.root, "children"), 4);
  assert.equal(foldCountOf(doc.root, "descendants"), 4 + 7 + 3 + 2);
});

test("foldCountOf：概要主题（summary.topic）在两种模式下均不计入", () => {
  const doc = parseMarkdown(SAMPLE);
  const summaryBranch = find(doc.root, "概要分支")!;
  assert.ok(find(summaryBranch, "甲")?.summary?.topic);
  assert.equal(foldCountOf(summaryBranch, "children"), 2);
  // 甲、概要子、乙 = 3，不含概要主题「汇总」
  assert.equal(foldCountOf(summaryBranch, "descendants"), 3);
});

test("exportBox：留白足够时保持原尺寸不变，外缘徽章溢出时仅扩对应边", () => {
  const bounds = { x: -100, y: -50, w: 300, h: 120 };
  // 徽章完全落在 pad=32 留白内（含 4px margin）
  assert.deepEqual(
    exportBox(bounds, 32, [{ left: 200, top: 0, right: 226, bottom: 16 }]),
    { width: 364, height: 184, ox: 132, oy: 82 },
  );
  // 最右侧 999+ 徽章伸出 bounds 右边 46px，超过 pad=32
  assert.deepEqual(
    exportBox(bounds, 32, [{ left: 210, top: 0, right: 246, bottom: 16 }]),
    { width: 382, height: 184, ox: 132, oy: 82 },
  );
  // 窄留白（print-snapshot pad=16）左右两侧溢出时各自扩出，上下不变
  assert.deepEqual(
    exportBox(bounds, 16, [
      { left: -146, top: 10, right: -110, bottom: 26 },
      { left: 210, top: 10, right: 246, bottom: 26 },
    ]),
    { width: 400, height: 152, ox: 150, oy: 66 },
  );
  // 空矩形忽略
  assert.deepEqual(
    exportBox(bounds, 32, [{ left: 500, top: 0, right: 500, bottom: 16 }]),
    { width: 364, height: 184, ox: 132, oy: 82 },
  );
});
