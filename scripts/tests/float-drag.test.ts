/** 拖自由主题（#64）：只重排拖着的分支，结果要和整张图重排一样 */
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_LAYOUT, layoutMap, relayoutFloats, STRUCTURES, type LayoutArgs, type LayoutResult } from "../../src/layout";
import { parseMarkdown } from "../../src/markdown";
import type { MindNode } from "../../src/model";

const MD = `# 中心

## 甲 %%box=2%%
- 甲一
- 甲二

## 乙

## 组织 %%layout=fishbone%%
- 原因
- 结果

## 浮一
%%float x=300 y=-200%%

浮一的备注

- 一 %%box=2 summary=2 "小结"%%
- 二
	- 二下 %%callout "标注"%%
- 三
- 四
- 总结 %%summary-topic=1%%
	- 总结下面

## 浮二
%%float x=-300 y=200 layout=timeline-h%%

- 立项
- 上线

## 浮三
%%float x=200 y=400 layout=fishbone%%

- 人
- 机
`;

/** 按节点排好序，只比内容不比先后；bounds 重排后只会变大，不比 */
function shape(r: LayoutResult): unknown {
  const by = <T>(list: T[], id: (x: T) => string) => [...list].sort((a, b) => id(a).localeCompare(id(b)));
  return {
    placed: by([...r.placed.values()], (p) => p.node.id).map((p) => ({ ...p, node: p.node.id })),
    boxes: by(r.boxes, (b) => b.start.id).map((b) => ({ ...b, start: b.start.id, members: b.members.map((m) => m.id) })),
    summaries: by(r.summaries, (s) => s.start.id).map((s) => JSON.stringify({ side: s.side, brace: s.brace, label: s.label, id: s.start.id })),
    callouts: by(r.callouts, (c) => c.node.id).map((c) => ({ ...c, node: c.node.id })),
    notes: by(r.notes, (c) => c.node.id).map((c) => ({ ...c, node: c.node.id })),
    spine: r.spine && [[...r.spine.segs], r.spine.end],
    spines: by((r.spines ?? []).map((s) => JSON.stringify([[...s.segs], s.end, s.plain])), (s) => s),
    floating: [...(r.floating ?? [])].map((n) => n.id).sort(),
  };
}

const args = (structure: (typeof STRUCTURES)[number]["id"], at: Map<MindNode, { x: number; y: number }>): LayoutArgs => [
  (n) => ({ w: 40 + n.text.length * 16, h: 32 }),
  { ...DEFAULT_LAYOUT, structure, floatAt: (n) => at.get(n) },
  () => ({ w: 50, h: 20 }),
  (n) => (n.callout ? { w: 60, h: 24 } : null),
  (n) => (n.note ? { w: 200, h: 70 } : null),
];

for (const s of STRUCTURES) {
  test(`${s.id}：只重排拖着的自由主题，和整张图重排一样；不改 node.float`, () => {
    const { root } = parseMarkdown(MD);
    const floats = root.children.filter((c) => c.float);
    assert.equal(floats.length, 3);
    const before = floats.map((f) => ({ ...f.float! }));
    const at = new Map<MindNode, { x: number; y: number }>();
    const a = args(s.id, at);
    const start = layoutMap(root, ...a);
    const startShape = shape(start);
    // 表格里不画外框、备注、标注、概要（第一期）；框图只画备注
    if (s.id !== "table" && s.id !== "table-top" && s.id !== "panels") assert.deepEqual([start.boxes.filter((b) => b.start.text === "一").length, start.notes.length, start.callouts.length, start.summaries.length, (start.spines?.length ?? 0) >= 2].map(Number), [1, 1, 1, 2, 1], "每样东西都要有");
    let cur = start;
    // 一个、两个、三个一起拖，来回过中线
    for (const group of [[0], [1, 2], [0, 1, 2]]) {
      for (const d of [{ x: 37, y: -20 }, { x: -700, y: 55 }, { x: 900, y: 0 }]) {
        at.clear();
        const moving = group.map((i) => floats[i]);
        for (const f of moving) at.set(f, { x: f.float!.x + d.x, y: f.float!.y + d.y });
        cur = relayoutFloats(cur, moving, ...a);
        assert.deepEqual(shape(cur), shape(layoutMap(root, ...a)));
      }
      const moving = group.map((i) => floats[i]);
      at.clear();
      cur = relayoutFloats(cur, moving, ...a);
      assert.deepEqual(shape(cur), startShape, "取消后回到原样");
    }
    assert.deepEqual(shape(start), startShape, "传进去的排版没被改动");
    assert.deepEqual(floats.map((f) => f.float), before);
  });
}
