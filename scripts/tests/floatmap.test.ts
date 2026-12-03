/**
 * 自由主题的左右分布（%%float … layout=mindmap%%）：
 * - 标记读写；子节点按 left / right 固定在哪边，没标的按顺序先填右边
 * - 摆在中心主题左边也不镜像，两边都有子节点；节点互不重叠
 * - 写在普通分支上的 layout=mindmap 不生效（排版和没写一样），原样写回
 * - 自由主题挂回树里时去掉 layout=mindmap 和子节点的 left / right
 * - XMind：自由主题的 map 结构导入成 layout=mindmap，普通分支上的不认
 */
import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { Bounds, DEFAULT_LAYOUT, layoutMap, type LayoutResult, type Structure } from "../../src/layout";
import { clearFloat, moveNode, ownLayout, walk, type MindNode } from "../../src/model";
import { xmindBranchLayout } from "../../src/xmind";

const measure = (n: MindNode) => ({ w: 24 + Math.min(n.text.length, 24) * 9, h: n.depth === 0 ? 48 : n.depth === 1 ? 34 : 26 });
const lay = (root: MindNode, structure: Structure): LayoutResult => layoutMap(root, measure, { ...DEFAULT_LAYOUT, structure });
const hit = (a: Bounds, b: Bounds) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const find = (root: MindNode, text: string): MindNode => {
  let f: MindNode | null = null;
  walk(root, (n) => {
    if (n.text === text) f = n;
  });
  assert.ok(f, text);
  return f!;
};

const SRC = `# 中心

- 主主题

## 自由
%%layout=mindmap float x=600 y=0%%

- 甲
- 乙
- 丙 %%left%%
\t- 丙一
- 丁
`;

test("标记读写：自由主题的 layout=mindmap、子节点的 left", () => {
  const doc = parseMarkdown(SRC);
  const f = find(doc.root, "自由");
  assert.equal(f.layout, "mindmap");
  assert.deepEqual(f.float, { x: 600, y: 0 });
  assert.equal(ownLayout(f), "mindmap");
  assert.equal(find(doc.root, "丙").side, "left");
  assert.equal(serializeMarkdown(doc), SRC, "原样写回");
});

function check(r: LayoutResult, root: MindNode, f: MindNode, label: string): void {
  const fp = r.placed.get(f.id)!;
  const cx = fp.x + fp.w / 2;
  const sides = new Map<string, "left" | "right">();
  for (const k of f.children) {
    const p = r.placed.get(k.id)!;
    sides.set(k.text, p.x + p.w / 2 < cx ? "left" : "right");
    assert.equal(p.side, sides.get(k.text), `${label}：${k.text} 的连线方向和它在哪边一致`);
  }
  // 甲、乙、丁里先填右边到一半（4 个子节点 → 右边 2 个），丙固定在左
  assert.equal(sides.get("丙"), "left", `${label}：标了 left 的在左边`);
  assert.equal(sides.get("甲"), "right", label);
  assert.equal([...sides.values()].filter((s) => s === "left").length, 2, `${label}：两边各两个`);
  const c1 = r.placed.get(find(root, "丙一").id)!;
  const c = r.placed.get(find(root, "丙").id)!;
  assert.ok(c1.x + c1.w <= c.x, `${label}：左边分支的孙节点继续往左长`);
  const all = [...r.placed.values()];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!hit(all[i], all[j]), `${label}：${all[i].node.text} 和 ${all[j].node.text} 重叠`);
}

test("排版：子节点分在自由主题两边，各种整图结构下都一样", () => {
  for (const s of ["logic-right", "mindmap", "org-down", "tree-right", "timeline-h", "fishbone-right"] as Structure[]) {
    const doc = parseMarkdown(SRC);
    check(lay(doc.root, s), doc.root, find(doc.root, "自由"), s);
  }
});

test("排版：摆在中心主题左边的也不镜像，两边照样分", () => {
  const doc = parseMarkdown(SRC.replace("x=600", "x=-700"));
  const r = lay(doc.root, "mindmap");
  const f = find(doc.root, "自由");
  check(r, doc.root, f, "左边");
  const fp = r.placed.get(f.id)!;
  const root = r.placed.get(doc.root.id)!;
  assert.ok(Math.abs(fp.x + fp.w / 2 - (root.x + root.w / 2) + 700) < 1, "自由主题中心在设的位置");
});

test("普通分支上的 layout=mindmap 不生效，排版和没写一样，原样写回", () => {
  const src = "# 中心\n\n- 分支 %%layout=mindmap%%\n\t- 甲\n\t- 乙\n\t- 丙\n- 另一支\n";
  for (const s of ["logic-right", "mindmap", "org-down"] as Structure[]) {
    const a = parseMarkdown(src);
    const b = parseMarkdown(src.replace(" %%layout=mindmap%%", ""));
    assert.equal(ownLayout(find(a.root, "分支")), undefined);
    const ra = lay(a.root, s);
    const rb = lay(b.root, s);
    for (const t of ["分支", "甲", "乙", "丙", "另一支"]) {
      const pa = ra.placed.get(find(a.root, t).id)!;
      const pb = rb.placed.get(find(b.root, t).id)!;
      assert.deepEqual([pa.x, pa.y, pa.side], [pb.x, pb.y, pb.side], `${s}：${t}`);
    }
    assert.equal(serializeMarkdown(a), src);
  }
});

test("挂回树里：去掉 layout=mindmap 和子节点的 left / right", () => {
  const doc = parseMarkdown(SRC);
  const f = find(doc.root, "自由");
  moveNode(f, find(doc.root, "主主题"), 0, doc.style);
  assert.equal(f.float, undefined);
  assert.equal(f.layout, undefined);
  assert.equal(find(doc.root, "丙").side, undefined);
  const out = serializeMarkdown(doc);
  assert.ok(!/layout=mindmap|%%left%%|float/.test(out), out);
  // 挂回中心主题（canvas 里的 attachFloat）走 clearFloat
  const d2 = parseMarkdown(SRC);
  const f2 = find(d2.root, "自由");
  clearFloat(f2);
  assert.ok(!/layout=mindmap|%%left%%|float/.test(serializeMarkdown(d2)));
  // 别的结构跟着自由主题走，挂回去也保留（分支本来就能设）
  const d3 = parseMarkdown(SRC.replace("layout=mindmap", "layout=org-down"));
  const f3 = find(d3.root, "自由");
  clearFloat(f3);
  assert.equal(f3.layout, "org-down");
});

test("XMind：自由主题的 map 结构导入成 layout=mindmap，普通分支上的不认", () => {
  for (const cls of ["org.xmind.ui.map", "org.xmind.ui.map.clockwise", "org.xmind.ui.map.unbalanced", "org.xmind.ui.map.floating"]) {
    assert.equal(xmindBranchLayout(cls, true), "mindmap", cls);
    assert.equal(xmindBranchLayout(cls), undefined, cls);
  }
  assert.equal(xmindBranchLayout("org.xmind.ui.org-chart.down", true), "org-down");
});
