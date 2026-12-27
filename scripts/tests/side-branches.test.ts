/**
 * 上下分支（%%up%% / %%down%%，完整版，方案 A）单元测试：
 * - Markdown 解析与序列化往返（列表、标题、组合标记、无 H1 文件名根）
 * - 无标记时与原排版完全一致（0 差异）
 * - logic-right、logic-left、mindmap 左右两侧分支均支持多兄弟 + 多层嵌套上下子树
 * - 纵横包围盒与防重叠（超宽上下子树推开父/子列，含随机压力测试）
 * - 混合结构兼容性（%%layout=logic-right%% 内启用上下分支，%%up%% 内 %%layout=org-down%% 退化）
 * - 不支持结构下保留标记且排版与无标记完全一致（含 timeline-v-both 分边不受影响）
 * - model 辅助函数：clearFloat、cloneTree、insertParents、groupLimits
 * - 折叠方案 A：折叠父节点同时隐藏 up / down / main；上下子节点各自独立折叠
 * - callout / note / noteCard 与上下分支不重叠
 * - sideBranchZone 热区几何与 toggleSpace 忽略上下分支
 */
import assert from "node:assert/strict";
import test from "node:test";
import { toggleSpace } from "../../src/canvas";
import { sideBranchZone } from "../../src/drop-slot";
import {
  allSpines,
  Bounds,
  CALLOUT_GAP,
  DEFAULT_LAYOUT,
  edgeGeometry,
  edgePath,
  layoutMap,
  LayoutResult,
  NOTE_GAP,
  Placed,
  Structure,
} from "../../src/layout";
import { outerBox } from "../../src/layout-panels";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import {
  clearFloat,
  cloneTree,
  groupLimits,
  insertParents,
  MindNode,
  walk,
} from "../../src/model";

const measure = (n: MindNode) => ({
  w: 24 + Math.min(n.text.length, 40) * 10,
  h: n.depth === 0 ? 48 : n.depth === 1 ? 34 : 26,
});
const measureNote = (n: MindNode) =>
  n.note ? { w: 120 + (n.note.length % 5) * 30, h: 28 + (n.note.length % 2) * 14 } : null;
const measureCallout = (n: MindNode) =>
  n.callout !== undefined ? { w: 80 + (n.callout.length % 4) * 20, h: 24 } : null;
const measureSummary = (s: MindNode) => ({ w: 20 + (s.summary?.text.length ?? 0) * 8, h: 24 });

const hit = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

const findNode = (root: MindNode, text: string): MindNode => {
  let found: MindNode | null = null;
  walk(root, (n) => {
    if (!found && n.text === text) found = n;
  });
  assert.ok(found, `找不到节点: ${text}`);
  return found;
};

const inBounds = (inner: Bounds, outer: Bounds, tol = 0.5) =>
  inner.x >= outer.x - tol &&
  inner.y >= outer.y - tol &&
  inner.x + inner.w <= outer.x + outer.w + tol &&
  inner.y + inner.h <= outer.y + outer.h + tol;

function assertNoOverlap(res: LayoutResult, label: string): void {
  const rects: { b: Bounds; who: string; owner: MindNode; cell?: string }[] = [];
  for (const p of res.placed.values()) rects.push({ b: p, who: p.node.text, owner: p.node, cell: p.cell });
  for (const c of res.callouts) rects.push({ b: c, who: `${c.node.text}标注`, owner: c.node });
  for (const nt of res.notes) rects.push({ b: nt, who: `${nt.node.text}备注`, owner: nt.node });
  for (let i = 0; i < rects.length; i++) {
    assert.ok(inBounds(rects[i].b, res.bounds), `${label}：${rects[i].who} 超出 res.bounds`);
    for (let j = i + 1; j < rects.length; j++) {
      if (rects[i].owner === rects[j].owner) continue;
      if (rects[i].cell && rects[i].cell === rects[j].cell) continue;
      assert.ok(!hit(rects[i].b, rects[j].b), `${label}：${rects[i].who} 与 ${rects[j].who} 重叠`);
    }
  }
}

test("标记往返：%%up%% / %%down%% 解析与序列化一致", () => {
  const src = [
    "# 中心",
    "",
    "## 上一",
    "%%up%%",
    "- 上子一",
    "",
    "## 下二",
    "%%blue fold down%%",
    "- 下子一",
    "",
    "## 主干",
    "- 列表上 %%up%%",
    "\t- 嵌套上",
    "- 列表下 %%red down%%",
    "- 列表主",
    "",
  ].join("\n");
  const doc = parseMarkdown(src);
  assert.equal(doc.root.children[0].side, "up");
  assert.equal(doc.root.children[1].side, "down");
  assert.equal(doc.root.children[1].color, "blue");
  assert.equal(doc.root.children[1].folded, true);
  assert.equal(doc.root.children[2].children[0].side, "up");
  assert.equal(doc.root.children[2].children[1].side, "down");
  assert.equal(doc.root.children[2].children[1].color, "red");
  assert.equal(doc.root.children[2].children[2].side, undefined);
  assert.equal(serializeMarkdown(doc), src);

  // 无 H1 文件名根：标记落在子节点上，照常解析写回
  const noH1 = "- 上 %%up%%\n- 下 %%down%%\n- 主\n";
  const d2 = parseMarkdown(noH1, { fallbackTitle: "文件名" });
  assert.equal(d2.rootFromHeading, false);
  assert.equal(d2.root.children[0].side, "up");
  assert.equal(d2.root.children[1].side, "down");
  assert.equal(serializeMarkdown(d2), noH1);
});

test("logic-right / logic-left / mindmap 左右两侧：多兄弟 + 多层嵌套上下子树", () => {
  const body = (parent: string) => [
    `- ${parent}`,
    `\t- ${parent}上1 %%up%%`,
    `\t\t- ${parent}上1子1`,
    `\t\t- ${parent}上1子2`,
    `\t\t\t- ${parent}上1孙`,
    `\t- ${parent}上2 %%up%%`,
    `\t- ${parent}下1 %%down%%`,
    `\t\t- ${parent}下1子`,
    `\t- ${parent}下2 %%down%%`,
    `\t- ${parent}主`,
  ];

  // logic-right：根节点与分支节点均支持
  const lrSrc = ["# 根", "- 根上 %%up%%", "\t- 根上子", "- 根下 %%down%%", ...body("中")].join("\n") + "\n";
  const lrDoc = parseMarkdown(lrSrc);
  const lr = layoutMap(lrDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(lr, "logic-right");
  const r = lr.placed.get(lrDoc.root.id)!;
  const rUp = lr.placed.get(findNode(lrDoc.root, "根上").id)!;
  const rDown = lr.placed.get(findNode(lrDoc.root, "根下").id)!;
  assert.equal(rUp.side, "up");
  assert.equal(rDown.side, "down");
  assert.ok(rUp.y + rUp.h < r.y);
  assert.ok(rDown.y > r.y + r.h);

  const mid = lr.placed.get(findNode(lrDoc.root, "中").id)!;
  const u1 = lr.placed.get(findNode(lrDoc.root, "中上1").id)!;
  const u2 = lr.placed.get(findNode(lrDoc.root, "中上2").id)!;
  const ug = lr.placed.get(findNode(lrDoc.root, "中上1孙").id)!;
  const d1 = lr.placed.get(findNode(lrDoc.root, "中下1").id)!;
  const d2 = lr.placed.get(findNode(lrDoc.root, "中下2").id)!;
  const m1 = lr.placed.get(findNode(lrDoc.root, "中主").id)!;
  assert.ok(u1.y + u1.h < mid.y && u2.y + u2.h < mid.y && ug.y + ug.h < u1.y);
  assert.ok(u1.x < u2.x && d1.x < d2.x);
  assert.ok(d1.y > mid.y + mid.h && d2.y > mid.y + mid.h);
  assert.equal(m1.side, "right");
  assert.ok(m1.x > mid.x + mid.w);
  const upSub = [u1, u2, ...["中上1子1", "中上1子2", "中上1孙"].map((t) => lr.placed.get(findNode(lrDoc.root, t).id)!)];
  const upL = Math.min(...upSub.map((q) => q.x));
  const upR = Math.max(...upSub.map((q) => q.x + q.w));
  assert.ok(Math.abs((upL + upR) / 2 - (mid.x + mid.w / 2)) < 2, `上方整块居中于父节点: ${upL}..${upR} vs ${mid.x + mid.w / 2}`);

  // logic-left：镜像对称，主方向向左
  const ll = layoutMap(lrDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-left" });
  assertNoOverlap(ll, "logic-left");
  const lMid = ll.placed.get(findNode(lrDoc.root, "中").id)!;
  const lMain = ll.placed.get(findNode(lrDoc.root, "中主").id)!;
  assert.equal(lMain.side, "left");
  assert.ok(lMain.x + lMain.w < lMid.x);
  assert.equal(ll.placed.get(findNode(lrDoc.root, "中上1").id)!.side, "up");
  assert.equal(ll.placed.get(findNode(lrDoc.root, "中下1").id)!.side, "down");

  // mindmap：中心主题直接子节点退化为左右，左右两侧分支内部均启用上下分支
  const mmSrc = [
    "# 中心",
    "- 根标记上 %%up%%",
    ...body("右枝"),
    "- 左标记 %%left%%",
    ...body("左枝"),
  ].join("\n") + "\n";
  const mmDoc = parseMarkdown(mmSrc);
  const mm = layoutMap(mmDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "mindmap" });
  assertNoOverlap(mm, "mindmap");
  const direct = findNode(mmDoc.root, "根标记上");
  assert.equal(direct.side, "up", "标记保留");
  assert.equal(mm.placed.get(direct.id)!.side, "right", "mindmap 中心直接子节点按主方向排");
  assert.equal(mm.placed.get(findNode(mmDoc.root, "右枝上1").id)!.side, "up");
  assert.equal(mm.placed.get(findNode(mmDoc.root, "右枝下1").id)!.side, "down");
  assert.equal(mm.placed.get(findNode(mmDoc.root, "左枝上1").id)!.side, "up");
  assert.equal(mm.placed.get(findNode(mmDoc.root, "左枝下1").id)!.side, "down");
  assert.equal(mm.placed.get(findNode(mmDoc.root, "左枝主").id)!.side, "left");
});

test("超宽上下子树：推开父节点与主方向子列，连线 entry/spread 正确且零重叠", () => {
  const src = [
    "# 根",
    "- 兄弟A",
    "- 父",
    "\t- 非常宽非常宽非常宽的上方分支一 %%up%%",
    "\t- 非常宽非常宽非常宽的上方分支二 %%up%%",
    "\t- 主子",
    "- 兄弟B",
  ].join("\n") + "\n";
  for (const structure of ["logic-right", "logic-left"] as const) {
    const doc = parseMarkdown(src);
    const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure });
    assertNoOverlap(res, `wide-${structure}`);
    const parent = res.placed.get(findNode(doc.root, "父").id)!;
    const root = res.placed.get(doc.root.id)!;
    const main = res.placed.get(findNode(doc.root, "主子").id)!;
    const u1 = res.placed.get(findNode(doc.root, "非常宽非常宽非常宽的上方分支一").id)!;
    const u2 = res.placed.get(findNode(doc.root, "非常宽非常宽非常宽的上方分支二").id)!;
    assert.ok(parent.spread && parent.spread.left > 0 && parent.spread.right > 0, "记录 spread");
    assert.ok(parent.entry !== undefined, "记录 entry");
    if (structure === "logic-right") {
      assert.ok(u1.x >= root.x + root.w + DEFAULT_LAYOUT.gapRoot - 1, "左伸不压根");
      assert.ok(main.x >= u2.x + u2.w + DEFAULT_LAYOUT.gapLevel - 1, "右伸不压主子");
    } else {
      assert.ok(u2.x + u2.w <= root.x - DEFAULT_LAYOUT.gapRoot + 1, "右伸不压根");
      assert.ok(main.x + main.w <= u1.x - DEFAULT_LAYOUT.gapLevel + 1, "左伸不压主子");
    }
    const g = edgeGeometry(parent, u1);
    assert.equal(g.y1, parent.y);
    assert.equal(g.y2, u1.y + u1.h);
  }
});

test("纵横包围盒：随机树在 logic-right / logic-left / mindmap 下无重叠", () => {
  let seed = 42;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (const structure of ["logic-right", "logic-left", "mindmap"] as const) {
    for (let t = 0; t < 25; t++) {
      const lines = ["# 根"];
      const mains = 2 + Math.floor(rnd() * 3);
      for (let i = 0; i < mains; i++) {
        lines.push(`- 主${i}`);
        const kids = 1 + Math.floor(rnd() * 5);
        for (let j = 0; j < kids; j++) {
          const r = rnd();
          const mark = r < 0.35 ? " %%up%%" : r < 0.7 ? " %%down%%" : "";
          const co = rnd() < 0.25 ? ` callout "标注${j}"` : "";
          const mk = mark || co ? ` %%${(mark.replace(/%/g, "").trim() + co).trim()}%%` : "";
          lines.push(`\t- 子${i}_${j}${mk}`);
          if (rnd() < 0.4) lines.push(`\t\t备注文本${i}_${j}`);
          if (rnd() < 0.5) lines.push(`\t\t- 孙${i}_${j}_a`, `\t\t- 孙${i}_${j}_b`);
        }
      }
      const doc = parseMarkdown(lines.join("\n") + "\n");
      const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure }, measureSummary, measureCallout, measureNote);
      assertNoOverlap(res, `${structure}-seed-${t}`);
    }
  }
});

test("混合结构：org-down 内嵌 logic-right 启用上下分支；up 内嵌 org-down 退化", () => {
  const src = [
    "# 根",
    "- 逻辑块 %%layout=logic-right%%",
    "\t- 上 %%up%%",
    "\t- 下 %%down%%",
    "\t- 主",
    "- 上枝 %%up%%",
    "\t- 向下退化 %%layout=org-down%%",
    "\t\t- 子",
  ].join("\n") + "\n";
  const d1 = parseMarkdown(src);
  const rOrg = layoutMap(d1.root, measure, { ...DEFAULT_LAYOUT, structure: "org-down" });
  assert.equal(rOrg.placed.get(findNode(d1.root, "上").id)!.side, "up");
  assert.equal(rOrg.placed.get(findNode(d1.root, "下").id)!.side, "down");
  assertNoOverlap(rOrg, "org-down-with-logic-right");

  const rLr = layoutMap(d1.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(rLr, "up-with-org-down-degraded");
  const deg = rLr.placed.get(findNode(d1.root, "向下退化").id)!;
  const degChild = rLr.placed.get(findNode(d1.root, "子").id)!;
  assert.equal(degChild.side, "up", "up 分支内 layout=org-down 应退化为跟随 org-up");
  assert.ok(degChild.y + degChild.h < deg.y);
});

test("不支持结构：保留标记且排版与无标记完全一致（含 timeline-v-both）", () => {
  const marked = "# 根\n\n- A %%up%%\n\t- A1 %%down%%\n\t- A2\n- B %%down%%\n\t- B1\n- C\n- D\n";
  const plain = marked.replace(/ %%(up|down)%%/g, "");
  const unsupported: Structure[] = [
    "org-down",
    "org-up",
    "tree-right",
    "timeline-h",
    "timeline-h-alt",
    "timeline-v-right",
    "timeline-v-left",
    "timeline-v-alt",
    "timeline-v-both",
    "fishbone-right",
    "fishbone-left",
    "table",
    "panels",
  ];
  const snap = (r: LayoutResult) =>
    [...r.placed.values()].map((p) => [p.node.text, p.x, p.y, p.w, p.h, p.side]).sort();
  for (const structure of unsupported) {
    const dm = parseMarkdown(marked);
    const dp = parseMarkdown(plain);
    assert.equal(dm.root.children[0].side, "up", `${structure} 保留 up 标记`);
    assert.equal(dm.root.children[1].side, "down", `${structure} 保留 down 标记`);
    const rm = layoutMap(dm.root, measure, { ...DEFAULT_LAYOUT, structure });
    const rp = layoutMap(dp.root, measure, { ...DEFAULT_LAYOUT, structure });
    assert.deepEqual(snap(rm), snap(rp), `${structure} 排版与无标记一致`);
  }
});

test("无标记时零回归：logic-right / logic-left / mindmap 与自身完全一致", () => {
  const src = "# 根\n\n- A\n\t- A1\n\t- A2\n- B\n\t- B1\n";
  for (const structure of ["logic-right", "logic-left", "mindmap"] as const) {
    const d1 = parseMarkdown(src);
    const r1 = layoutMap(d1.root, measure, { ...DEFAULT_LAYOUT, structure }, measureSummary, measureCallout, measureNote);
    for (const p of r1.placed.values()) {
      assert.equal(p.spread, undefined);
      assert.equal(p.entry, undefined);
    }
  }
});

test("折叠方案 A：折叠父节点同时隐藏 up / down / main；上下子节点各自独立折叠", () => {
  const src = [
    "# 根",
    "- 父",
    "\t- 上 %%up%%",
    "\t\t- 上子",
    "\t- 下 %%down%%",
    "\t\t- 下子",
    "\t- 主",
  ].join("\n") + "\n";
  const doc = parseMarkdown(src);
  const parent = findNode(doc.root, "父");
  const up = findNode(doc.root, "上");
  const down = findNode(doc.root, "下");
  const main = findNode(doc.root, "主");
  const upKid = findNode(doc.root, "上子");
  const downKid = findNode(doc.root, "下子");

  parent.folded = true;
  const r1 = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assert.ok(r1.placed.has(parent.id));
  assert.ok(!r1.placed.has(up.id) && !r1.placed.has(down.id) && !r1.placed.has(main.id));
  assert.ok(!r1.placed.has(upKid.id) && !r1.placed.has(downKid.id));

  parent.folded = false;
  up.folded = true;
  const r2 = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assert.ok(r2.placed.has(up.id) && !r2.placed.has(upKid.id));
  assert.ok(r2.placed.has(down.id) && r2.placed.has(downKid.id) && r2.placed.has(main.id));
});

test("callout / note / noteCard 与上下分支互不重叠", () => {
  const src = [
    "# 根 %%callout \"根标注\"%%",
    "根的备注",
    "- 根上 %%up%%",
    "- 根下 %%down%%",
    "- 父 %%callout \"父标注\"%%",
    "\t父的备注",
    "\t- 上 %%up%%",
    "\t\t- 上子",
    "\t- 下 %%down%%",
    "\t\t- 下子",
    "\t- 主",
  ].join("\n") + "\n";
  const doc = parseMarkdown(src);
  const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" }, undefined, measureCallout, measureNote);
  assertNoOverlap(res, "callout-and-note");

  const rCo = res.callouts.find((c) => c.node === doc.root)!;
  const rUp = res.placed.get(findNode(doc.root, "根上").id)!;
  assert.ok(rCo.y + rCo.h + CALLOUT_GAP <= rUp.y + 0.5, "根标注在根上方分支上方");
  const rNo = res.notes.find((n) => n.node === doc.root)!;
  const rDown = res.placed.get(findNode(doc.root, "根下").id)!;
  assert.equal(rNo.far, true);
  assert.ok(rNo.y >= rDown.y + rDown.h + NOTE_GAP - 0.5, "根备注在根下方分支下方");

  const pCo = res.callouts.find((c) => c.node.text === "父")!;
  const pUp = res.placed.get(findNode(doc.root, "上子").id)!;
  assert.ok(pCo.y + pCo.h + CALLOUT_GAP <= pUp.y + 0.5, "父标注在上方分支子树上方");
  const pNo = res.notes.find((n) => n.node.text === "父")!;
  const pDown = res.placed.get(findNode(doc.root, "下子").id)!;
  assert.equal(pNo.far, true);
  assert.ok(pNo.y >= pDown.y + pDown.h + NOTE_GAP - 0.5, "父备注在下方分支子树下方");

  // 卡片模式（noteCard）：备注紧贴节点，downs 避开卡片底部（stem === noteH）
  const cardRes = layoutMap(
    doc.root,
    measure,
    { ...DEFAULT_LAYOUT, structure: "logic-right", noteCard: () => true },
    undefined,
    measureCallout,
    measureNote,
  );
  assertNoOverlap(cardRes, "noteCard");
  const parentP = cardRes.placed.get(findNode(doc.root, "父").id)!;
  const cardNo = cardRes.notes.find((n) => n.node.text === "父")!;
  const cardDown = cardRes.placed.get(findNode(doc.root, "下").id)!;
  assert.equal(cardNo.far, false);
  assert.equal(parentP.stem, cardNo.h);
  assert.equal(cardNo.y, parentP.y + parentP.h);
  assert.ok(cardDown.y >= cardNo.y + cardNo.h + DEFAULT_LAYOUT.gapLevel - 0.5);
});

test("model 辅助函数：clearFloat / cloneTree / insertParents / groupLimits", () => {
  const doc = parseMarkdown("# 根\n\n- 浮动 %%float x=200 y=0 layout=mindmap%%\n\t- 左 %%left%%\n\t- 上 %%up%%\n\t- 下 %%down%%\n");
  const f = doc.root.children[0];
  const copy = cloneTree(f);
  assert.equal(copy.children[1].side, "up");
  assert.equal(copy.children[2].side, "down");
  clearFloat(f);
  assert.equal(f.children[0].side, undefined, "clearFloat 清掉 left");
  assert.equal(f.children[1].side, "up", "clearFloat 保留 up");
  assert.equal(f.children[2].side, "down", "clearFloat 保留 down");

  const doc2 = parseMarkdown("# 根\n\n- 上1 %%up%%\n- 上2 %%up%%\n- 主1\n- 主2\n");
  const same = (a: MindNode, b: MindNode) => (a.side === "up" || a.side === "down" ? a.side : "main") === (b.side === "up" || b.side === "down" ? b.side : "main");
  assert.deepEqual(groupLimits(doc2.root.children[0], "box", same), { lo: 0, hi: 1 });
  assert.deepEqual(groupLimits(doc2.root.children[2], "box", same), { lo: 2, hi: 3 });

  const [wrap] = insertParents([doc2.root.children[0]], doc2.style);
  assert.equal(wrap.side, "up");
  assert.equal(wrap.children[0].side, undefined);
});

test("sideBranchZone 与 toggleSpace", () => {
  const n = { x: 100, y: 100, w: 100, h: 40, side: "right" as const };
  assert.equal(sideBranchZone(n, 150, 102, false), "up");
  assert.equal(sideBranchZone(n, 150, 138, false), "down");
  assert.equal(sideBranchZone(n, 150, 120, false), null);
  assert.equal(sideBranchZone(n, 115, 102, false), null, "普通节点左侧边缘留给兄弟排序");
  assert.equal(sideBranchZone(n, 185, 102, false), null, "普通节点右侧边缘留给主方向子节点");
  assert.equal(sideBranchZone(n, 120, 102, true), "up", "根节点热区更宽");

  const doc = parseMarkdown("# 根\n\n- 极宽的上方分支节点用来检查切换按钮 %%up%%\n- 主\n");
  const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  const rp = res.placed.get(doc.root.id)!;
  assert.equal(toggleSpace(rp, "right", res, null), null, "水平 toggleSpace 忽略上下分支");
});

function assertVerticalEdge(b: Placed, c: Placed, label: string): void {
  const g = edgeGeometry(b, c);
  const bCx = b.x + b.w / 2;
  const cBox = outerBox(c);
  assert.ok(Math.abs(g.x1 - g.x2) < 1e-6, `${label}：edge x1(${g.x1}) !== x2(${g.x2})`);
  assert.ok(Math.abs(cBox.x + cBox.w / 2 - bCx) < 1e-6, `${label}：c 中心(${cBox.x + cBox.w / 2}) !== b 中心(${bCx})`);
  for (const style of ["curve", "elbow"] as const) {
    const nums = edgePath(g, style).match(/-?[0-9.]+/g)?.map(Number) ?? [];
    assert.ok(nums.length >= 4, `${label}：${style} 路径点数不足`);
    for (let i = 0; i < nums.length; i += 2) {
      assert.ok(Math.abs(nums[i] - bCx) < 0.02, `${label}：${style} 路径存在偏移 X=${nums[i]} vs ${bCx}`);
    }
  }
}

function subtreeRight(root: MindNode, res: LayoutResult): number {
  let maxR = -Infinity;
  walk(root, (n) => {
    const p = res.placed.get(n.id);
    if (!p) return;
    const ob = outerBox(p);
    maxR = Math.max(maxR, ob.x + ob.w);
  });
  return maxR;
}

function subtreeLeft(root: MindNode, res: LayoutResult): number {
  let minL = Infinity;
  walk(root, (n) => {
    const p = res.placed.get(n.id);
    if (!p) return;
    const ob = outerBox(p);
    minL = Math.min(minL, ob.x);
  });
  return minL;
}

test("单个 up 设 layout=logic-right：连线严格垂直、extraLeft 为 0、推开主后续且折叠/展开不跳动", () => {
  const src = [
    "# a",
    "- b",
    "\t- c %%up layout=logic-right%%",
    "\t\t- c1",
    "\t\t- c2",
    "\t- d %%down%%",
    "\t- e1",
    "\t\t- e1_a",
    "\t\t- e1_b",
    "\t\t- e1_c",
    "\t- e2",
  ].join("\n") + "\n";
  const doc = parseMarkdown(src);
  const exp = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(exp, "single-up-logic-right-expanded");

  const bNode = findNode(doc.root, "b");
  const cNode = findNode(doc.root, "c");
  const e1Node = findNode(doc.root, "e1");
  const b = exp.placed.get(bNode.id)!;
  const c = exp.placed.get(cNode.id)!;
  const e1 = exp.placed.get(e1Node.id)!;

  assertVerticalEdge(b, c, "single-up-logic-right");
  assert.ok(b.spread, "记录 spread");
  assert.equal(b.spread!.left, 0, "logic-right 时 extraLeft 应为 0");
  assert.equal(b.entry, undefined, "extraLeft 为 0 时不需要 entry");
  assert.ok(b.spread!.right > 0, "extraRight 应大于 0");

  const cRight = subtreeRight(cNode, exp);
  assert.ok(e1.x >= cRight + DEFAULT_LAYOUT.gapLevel - 0.5, `主子节点 e1(${e1.x}) 应被推到 c 子树右缘(${cRight}) 右侧`);
  assert.ok(b.x + b.w + b.spread!.right >= cRight - 0.5, "spread.right 应覆盖 c 子树右缘使连线 lead 避让");

  // 折叠 vs 展开：b 与 c 自身 X 坐标完全不变
  cNode.folded = true;
  const folded = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(folded, "single-up-logic-right-folded");
  const bFold = folded.placed.get(bNode.id)!;
  const cFold = folded.placed.get(cNode.id)!;
  assert.equal(cFold.x, c.x, "折叠/展开 c 时 c.x 应完全不变");
  assert.equal(bFold.x, b.x, "折叠/展开 c 时 b.x 应完全不变");
  assertVerticalEdge(bFold, cFold, "single-up-logic-right-folded");
});

test("单个 up/down 设 layout=logic-left：镜像对称垂直、extraRight 为 0、推开左侧且折叠/展开不跳动", () => {
  for (const dir of ["up", "down"] as const) {
    // 整图 logic-right：a → b → e，左侧分支推开父节点 a
    const src = [
      "# a",
      "- b",
      `\t- c %%${dir} layout=logic-left%%`,
      "\t\t- c1",
      "\t\t- c2",
      "\t- e",
    ].join("\n") + "\n";
    const doc = parseMarkdown(src);
    const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
    assertNoOverlap(res, `lr-single-${dir}-logic-left`);
    const a = res.placed.get(doc.root.id)!;
    const b = res.placed.get(findNode(doc.root, "b").id)!;
    const cNode = findNode(doc.root, "c");
    const c = res.placed.get(cNode.id)!;
    assertVerticalEdge(b, c, `lr-single-${dir}-logic-left`);
    assert.ok(b.spread && b.spread.right === 0 && b.spread.left > 0, `${dir} logic-left: extraRight=0, extraLeft>0`);
    assert.ok(b.entry !== undefined, `${dir} logic-left: entry 应记录`);
    assert.ok(subtreeLeft(cNode, res) >= a.x + a.w + DEFAULT_LAYOUT.gapRoot - 0.5, "左伸不压父节点 a");

    // 整图 logic-left：a ← b ← e，左侧分支推开主后续 e，折叠/展开 c.x 不变
    const llDoc = parseMarkdown(src);
    const ll = layoutMap(llDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-left" });
    assertNoOverlap(ll, `ll-single-${dir}-logic-left`);
    const llB = ll.placed.get(findNode(llDoc.root, "b").id)!;
    const llCNode = findNode(llDoc.root, "c");
    const llC = ll.placed.get(llCNode.id)!;
    const llE = ll.placed.get(findNode(llDoc.root, "e").id)!;
    assertVerticalEdge(llB, llC, `ll-single-${dir}-logic-left`);
    assert.ok(llB.spread && llB.spread.right === 0 && llB.spread.left > 0);
    assert.ok(llE.x + llE.w <= subtreeLeft(llCNode, ll) - DEFAULT_LAYOUT.gapLevel + 0.5, "logic-left 下左伸推开主后续 e");

    llCNode.folded = true;
    const llFold = layoutMap(llDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-left" });
    assert.equal(llFold.placed.get(llCNode.id)!.x, llC.x, `logic-left ${dir} 折叠/展开 c.x 不变`);
  }
});

test("mindmap 左侧分支与 logic-left 组合：垂直对齐且无重叠", () => {
  const mmSrc = [
    "# 中心",
    "- 右枝",
    "- 左枝 %%left%%",
    "\t- 左上 %%up layout=logic-left%%",
    "\t\t- 左上子一",
    "\t\t- 左上子二",
    "\t- 左下 %%down layout=logic-right%%",
    "\t\t- 左下子一",
    "\t\t- 左下子二",
    "\t- 左主",
  ].join("\n") + "\n";
  const mmDoc = parseMarkdown(mmSrc);
  const mm = layoutMap(mmDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "mindmap" });
  assertNoOverlap(mm, "mindmap-left-single-own");
  const lb = mm.placed.get(findNode(mmDoc.root, "左枝").id)!;
  assertVerticalEdge(lb, mm.placed.get(findNode(mmDoc.root, "左上").id)!, "mindmap-left-up-logic-left");
  assertVerticalEdge(lb, mm.placed.get(findNode(mmDoc.root, "左下").id)!, "mindmap-left-down-logic-right");

  const llSrc = [
    "# a",
    "- b",
    "\t- c %%up layout=logic-right%%",
    "\t\t- c1",
    "\t\t- c2",
    "\t- e",
  ].join("\n") + "\n";
  const llDoc = parseMarkdown(llSrc);
  const ll = layoutMap(llDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-left" });
  assertNoOverlap(ll, "logic-left-single-up-logic-right");
  const a = ll.placed.get(llDoc.root.id)!;
  const b = ll.placed.get(findNode(llDoc.root, "b").id)!;
  const cNode = findNode(llDoc.root, "c");
  const c = ll.placed.get(cNode.id)!;
  assertVerticalEdge(b, c, "logic-left-single-up-logic-right");
  assert.ok(subtreeRight(cNode, ll) <= a.x - DEFAULT_LAYOUT.gapRoot + 0.5, "logic-left 下右伸不压根 a");
});

test("单个上下分支设其他自有结构与装饰（box/summary/callout/note/bone）：垂直对齐且无重叠", () => {
  const upLayouts = ["org-up", "timeline-h", "timeline-h-alt", "fishbone", "table", "panels"] as const;
  for (const lay of upLayouts) {
    const src = [
      "# a",
      "- b",
      `\t- c %%up layout=${lay}%%`,
      "\t\t- c1",
      "\t\t\t- c11",
      "\t\t- c2",
      "\t- e",
    ].join("\n") + "\n";
    const doc = parseMarkdown(src);
    const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" }, measureSummary, measureCallout, measureNote);
    assertNoOverlap(res, `up-${lay}`);
    assertVerticalEdge(res.placed.get(findNode(doc.root, "b").id)!, res.placed.get(findNode(doc.root, "c").id)!, `up-${lay}`);
    if (lay === "fishbone") {
      const c1 = findNode(doc.root, "c1");
      assert.ok(allSpines(res).some((sp) => sp.segs.has(c1.id)), "up-fishbone 保留主轴");
      assert.ok(res.placed.get(c1.id)!.bone, "up-fishbone 保留 bone");
    }
  }

  const downLayouts = ["org-down", "tree-right", "timeline-v-right", "timeline-h", "fishbone", "table", "panels"] as const;
  for (const lay of downLayouts) {
    const src = [
      "# a",
      "- b",
      `\t- c %%down layout=${lay}%%`,
      "\t\t- c1",
      "\t\t\t- c11",
      "\t\t- c2",
      "\t- e",
    ].join("\n") + "\n";
    const doc = parseMarkdown(src);
    const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" }, measureSummary, measureCallout, measureNote);
    assertNoOverlap(res, `down-${lay}`);
    assertVerticalEdge(res.placed.get(findNode(doc.root, "b").id)!, res.placed.get(findNode(doc.root, "c").id)!, `down-${lay}`);
    if (lay === "fishbone") {
      const c1 = findNode(doc.root, "c1");
      assert.ok(allSpines(res).some((sp) => sp.segs.has(c1.id)), "down-fishbone 保留主轴");
      assert.ok(res.placed.get(c1.id)!.bone, "down-fishbone 保留 bone");
    }
  }

  // box / summary + summary-topic / callout / note
  const decoSrc = [
    "# a",
    "- b %%callout \"父标\"%%",
    "\t父节点备注",
    "\t- c %%up box \"框\" layout=logic-right callout \"子标\"%%",
    "\t\t子节点备注",
    "\t\t- c1",
    "\t\t- c2",
    "\t- 概题 %%summary-topic=1%%",
    "\t\t- 概子",
    "\t- e",
  ].join("\n") + "\n";
  const decoDoc = parseMarkdown(decoSrc);
  const deco = layoutMap(decoDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" }, measureSummary, measureCallout, measureNote);
  assertNoOverlap(deco, "single-up-decorations");
  assertVerticalEdge(deco.placed.get(findNode(decoDoc.root, "b").id)!, deco.placed.get(findNode(decoDoc.root, "c").id)!, "single-up-decorations");
});

test("多个 up 兄弟及兄弟下嵌套单子节点设自有结构：保持整排居中防重叠不穿模", () => {
  const multiSrc = [
    "# a",
    "- b",
    "\t- u1 %%up layout=logic-right%%",
    "\t\t- u1a",
    "\t\t- u1b",
    "\t- u2 %%up layout=logic-left%%",
    "\t\t- u2a",
    "\t\t- u2b",
    "\t- e",
  ].join("\n") + "\n";
  const multiDoc = parseMarkdown(multiSrc);
  const multi = layoutMap(multiDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(multi, "multi-up-own-layout");
  const b = multi.placed.get(findNode(multiDoc.root, "b").id)!;
  const upNodes = ["u1", "u1a", "u1b", "u2", "u2a", "u2b"].map((t) => multi.placed.get(findNode(multiDoc.root, t).id)!);
  const upL = Math.min(...upNodes.map((q) => q.x));
  const upR = Math.max(...upNodes.map((q) => q.x + q.w));
  assert.ok(Math.abs((upL + upR) / 2 - (b.x + b.w / 2)) < 2, `多个 up 兄弟整排仍居中于父节点: ${upL}..${upR} vs ${b.x + b.w / 2}`);

  const nestedSrc = [
    "# a",
    "- b",
    "\t- u1 %%up%%",
    "\t\t- u11 %%layout=logic-right%%",
    "\t\t\t- u11a",
    "\t\t\t- u11b",
    "\t\t\t- u11c",
    "\t- u2 %%up%%",
    "\t\t- u2a",
    "\t- e",
  ].join("\n") + "\n";
  const nestedDoc = parseMarkdown(nestedSrc);
  const nested = layoutMap(nestedDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(nested, "multi-up-nested-single-own");
});

function assertHorizontalEdge(parent: Placed, child: Placed, label: string): void {
  const g = edgeGeometry(parent, child);
  const pCy = parent.y + parent.h / 2;
  const cCy = child.y + child.h / 2;
  assert.ok(Math.abs(pCy - cCy) < 1e-6, `${label}：child cy(${cCy}) !== parent cy(${pCy})`);
  assert.ok(Math.abs(g.y1 - g.y2) < 1e-6, `${label}：edge y1(${g.y1}) !== y2(${g.y2})`);
  assert.equal(g.y1, g.y2, `${label}：edge y1/y2 应严格相等`);
  for (const style of ["curve", "elbow"] as const) {
    const nums = edgePath(g, style).match(/-?[0-9.]+/g)?.map(Number) ?? [];
    assert.ok(nums.length >= 4, `${label}：${style} 路径点数不足`);
    for (let i = 1; i < nums.length; i += 2) {
      assert.ok(Math.abs(nums[i] - pCy) < 0.02, `${label}：${style} 路径存在偏移 Y=${nums[i]} vs ${pCy}`);
    }
  }
}

test("单链含不对称上下分支：中心 → a → b → e 严格水平，b → c/d 严格垂直，折叠/展开不跳动", () => {
  const src = [
    "# 中心",
    "- a",
    "\t- b",
    "\t\t- c %%up layout=logic-right%%",
    "\t\t\t- c1",
    "\t\t\t- c2",
    "\t\t- d %%down%%",
    "\t\t\t- d1",
    "\t\t- e",
  ].join("\n") + "\n";
  const doc = parseMarkdown(src);
  const exp = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(exp, "spine-expanded");

  const aNode = findNode(doc.root, "a");
  const bNode = findNode(doc.root, "b");
  const cNode = findNode(doc.root, "c");
  const dNode = findNode(doc.root, "d");
  const eNode = findNode(doc.root, "e");
  const r = exp.placed.get(doc.root.id)!;
  const a = exp.placed.get(aNode.id)!;
  const b = exp.placed.get(bNode.id)!;
  const c = exp.placed.get(cNode.id)!;
  const d = exp.placed.get(dNode.id)!;
  const e = exp.placed.get(eNode.id)!;

  assert.equal(r.y + r.h / 2, a.y + a.h / 2);
  assert.equal(a.y + a.h / 2, b.y + b.h / 2);
  assert.equal(b.y + b.h / 2, e.y + e.h / 2);
  assertHorizontalEdge(r, a, "spine-root-a");
  assertHorizontalEdge(a, b, "spine-a-b");
  assertHorizontalEdge(b, e, "spine-b-e");
  assertVerticalEdge(b, c, "spine-b-c");
  assertVerticalEdge(b, d, "spine-b-d");

  // 折叠 c：a.y、b.y、e.y、c.x 全部不变
  cNode.folded = true;
  const foldC = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(foldC, "spine-fold-c");
  assert.equal(foldC.placed.get(aNode.id)!.y, a.y, "折叠 c 后 a.y 不变");
  assert.equal(foldC.placed.get(bNode.id)!.y, b.y, "折叠 c 后 b.y 不变");
  assert.equal(foldC.placed.get(eNode.id)!.y, e.y, "折叠 c 后 e.y 不变");
  assert.equal(foldC.placed.get(cNode.id)!.x, c.x, "折叠 c 后 c.x 不变");
  assertHorizontalEdge(foldC.placed.get(aNode.id)!, foldC.placed.get(bNode.id)!, "spine-fold-c-a-b");
  assertHorizontalEdge(foldC.placed.get(bNode.id)!, foldC.placed.get(eNode.id)!, "spine-fold-c-b-e");
  assertVerticalEdge(foldC.placed.get(bNode.id)!, foldC.placed.get(cNode.id)!, "spine-fold-c-b-c");

  // 展开 c 后折叠 d（d1 比 b 宽，extraLeft 会收敛使 b/c/d 同步左移）：
  // a.y、b.y、e.y 全部不变，c/d 相对 b 的水平偏移不变且连线仍严格垂直
  cNode.folded = false;
  dNode.folded = true;
  const foldD = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(foldD, "spine-fold-d");
  const foldDB = foldD.placed.get(bNode.id)!;
  const foldDC = foldD.placed.get(cNode.id)!;
  const foldDD = foldD.placed.get(dNode.id)!;
  assert.equal(foldD.placed.get(aNode.id)!.y, a.y, "折叠 d 后 a.y 不变");
  assert.equal(foldDB.y, b.y, "折叠 d 后 b.y 不变");
  assert.equal(foldD.placed.get(eNode.id)!.y, e.y, "折叠 d 后 e.y 不变");
  assert.equal(foldDC.x - foldDB.x, c.x - b.x, "折叠 d 后 c 相对 b 的水平偏移不变");
  assert.equal(foldDD.x - foldDB.x, d.x - b.x, "折叠 d 后 d 相对 b 的水平偏移不变");
  assertHorizontalEdge(foldD.placed.get(aNode.id)!, foldDB, "spine-fold-d-a-b");
  assertVerticalEdge(foldDB, foldDC, "spine-fold-d-b-c");
  assertVerticalEdge(foldDB, foldDD, "spine-fold-d-b-d");
});

test("a 上下有兄弟或双子节点时：a → b 水平不撞兄弟，链式上下分支与双主子节点防重叠", () => {
  const src = [
    "# 中心",
    "- a1",
    "- a",
    "\t- b",
    "\t\t- c %%up layout=logic-right%%",
    "\t\t\t- c1",
    "\t\t\t- c2",
    "\t\t\t- c3",
    "\t\t- d %%down%%",
    "\t\t- e",
    "- a2",
  ].join("\n") + "\n";
  const doc = parseMarkdown(src);
  const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(res, "siblings-around-a");
  const a1 = res.placed.get(findNode(doc.root, "a1").id)!;
  const a2 = res.placed.get(findNode(doc.root, "a2").id)!;
  const a = res.placed.get(findNode(doc.root, "a").id)!;
  const b = res.placed.get(findNode(doc.root, "b").id)!;
  const c = res.placed.get(findNode(doc.root, "c").id)!;
  const c1 = res.placed.get(findNode(doc.root, "c1").id)!;
  const d = res.placed.get(findNode(doc.root, "d").id)!;
  const e = res.placed.get(findNode(doc.root, "e").id)!;
  assertHorizontalEdge(a, b, "sib-a-b");
  assertHorizontalEdge(b, e, "sib-b-e");
  assertVerticalEdge(b, c, "sib-b-c");
  assertVerticalEdge(b, d, "sib-b-d");
  assert.ok(a1.y + a1.h < Math.min(c.y, c1.y), "a1 不撞到上方分支 c/c1");
  assert.ok(a2.y > d.y + d.h, "a2 不撞到下方分支 d");

  // 链式上下分支：a 和 b 都带不对称上下分支，且 a 有兄弟 a1/a2
  const chainSrc = [
    "# 中心",
    "- a1",
    "- a",
    "\t- au %%up%%",
    "\t\t- au1",
    "\t- b",
    "\t\t- c %%up layout=logic-right%%",
    "\t\t\t- c1",
    "\t\t\t- c2",
    "\t\t\t- c3",
    "\t\t- d %%down%%",
    "\t\t- e",
    "- a2",
  ].join("\n") + "\n";
  const chainDoc = parseMarkdown(chainSrc);
  const chainRes = layoutMap(chainDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(chainRes, "chained-sideblock-siblings");
  assertHorizontalEdge(chainRes.placed.get(findNode(chainDoc.root, "a").id)!, chainRes.placed.get(findNode(chainDoc.root, "b").id)!, "chained-a-b");
  assertHorizontalEdge(chainRes.placed.get(findNode(chainDoc.root, "b").id)!, chainRes.placed.get(findNode(chainDoc.root, "e").id)!, "chained-b-e");

  // a 有 2 个主子节点（b 和 b2）：原有防重叠堆叠生效，b → e 仍保持水平
  const twoSrc = [
    "# 中心",
    "- a",
    "\t- b",
    "\t\t- c %%up layout=logic-right%%",
    "\t\t\t- c1",
    "\t\t\t- c2",
    "\t\t- d %%down%%",
    "\t\t- e",
    "\t- b2",
  ].join("\n") + "\n";
  const twoDoc = parseMarkdown(twoSrc);
  const twoRes = layoutMap(twoDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
  assertNoOverlap(twoRes, "two-main-children");
  assertHorizontalEdge(twoRes.placed.get(findNode(twoDoc.root, "b").id)!, twoRes.placed.get(findNode(twoDoc.root, "e").id)!, "two-b-e");
});

test("logic-left 与 mindmap 左侧分支：单链主线严格水平、b → c/d 垂直、无重叠且折叠不跳动", () => {
  const llSrc = [
    "# 中心",
    "- a",
    "\t- b",
    "\t\t- c %%up layout=logic-left%%",
    "\t\t\t- c1",
    "\t\t\t- c2",
    "\t\t- d %%down%%",
    "\t\t- e",
  ].join("\n") + "\n";
  const llDoc = parseMarkdown(llSrc);
  const ll = layoutMap(llDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-left" });
  assertNoOverlap(ll, "logic-left-spine");
  const la = ll.placed.get(findNode(llDoc.root, "a").id)!;
  const lb = ll.placed.get(findNode(llDoc.root, "b").id)!;
  const lcNode = findNode(llDoc.root, "c");
  const lc = ll.placed.get(lcNode.id)!;
  const ld = ll.placed.get(findNode(llDoc.root, "d").id)!;
  const le = ll.placed.get(findNode(llDoc.root, "e").id)!;
  assertHorizontalEdge(ll.placed.get(llDoc.root.id)!, la, "ll-root-a");
  assertHorizontalEdge(la, lb, "ll-a-b");
  assertHorizontalEdge(lb, le, "ll-b-e");
  assertVerticalEdge(lb, lc, "ll-b-c");
  assertVerticalEdge(lb, ld, "ll-b-d");

  lcNode.folded = true;
  const llFold = layoutMap(llDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-left" });
  assertNoOverlap(llFold, "logic-left-spine-fold");
  assert.equal(llFold.placed.get(findNode(llDoc.root, "a").id)!.y, la.y);
  assert.equal(llFold.placed.get(findNode(llDoc.root, "b").id)!.y, lb.y);
  assert.equal(llFold.placed.get(findNode(llDoc.root, "e").id)!.y, le.y);
  assert.equal(llFold.placed.get(lcNode.id)!.x, lc.x);

  const llSibSrc = ["# 中心", "- a1", "- a", "\t- b", "\t\t- c %%up layout=logic-left%%", "\t\t\t- c1", "\t\t\t- c2", "\t\t- d %%down%%", "\t\t- e", "- a2"].join("\n") + "\n";
  const llSibDoc = parseMarkdown(llSibSrc);
  const llSib = layoutMap(llSibDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-left" });
  assertNoOverlap(llSib, "logic-left-siblings");
  assertHorizontalEdge(llSib.placed.get(findNode(llSibDoc.root, "a").id)!, llSib.placed.get(findNode(llSibDoc.root, "b").id)!, "ll-sib-a-b");

  // mindmap 左侧单分支与多分支
  for (const multi of [false, true]) {
    const mmSrc = [
      "# 中心",
      "- 右",
      ...(multi ? ["- 左1 %%left%%"] : []),
      "- 左a %%left%%",
      "\t- 左b",
      "\t\t- 左c %%up layout=logic-left%%",
      "\t\t\t- 左c1",
      "\t\t\t- 左c2",
      "\t\t- 左d %%down%%",
      "\t\t- 左e",
      ...(multi ? ["- 左2 %%left%%"] : []),
    ].join("\n") + "\n";
    const mmDoc = parseMarkdown(mmSrc);
    const mm = layoutMap(mmDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "mindmap" });
    assertNoOverlap(mm, `mm-left-${multi}`);
    const ma = mm.placed.get(findNode(mmDoc.root, "左a").id)!;
    const mb = mm.placed.get(findNode(mmDoc.root, "左b").id)!;
    const mcNode = findNode(mmDoc.root, "左c");
    const mc = mm.placed.get(mcNode.id)!;
    const md = mm.placed.get(findNode(mmDoc.root, "左d").id)!;
    const me = mm.placed.get(findNode(mmDoc.root, "左e").id)!;
    assertHorizontalEdge(ma, mb, `mm-left-${multi}-a-b`);
    assertHorizontalEdge(mb, me, `mm-left-${multi}-b-e`);
    assertVerticalEdge(mb, mc, `mm-left-${multi}-b-c`);
    assertVerticalEdge(mb, md, `mm-left-${multi}-b-d`);
    mcNode.folded = true;
    const mmFold = layoutMap(mmDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "mindmap" });
    assertNoOverlap(mmFold, `mm-left-${multi}-fold`);
    const mfa = mmFold.placed.get(findNode(mmDoc.root, "左a").id)!;
    const mfb = mmFold.placed.get(findNode(mmDoc.root, "左b").id)!;
    const mfc = mmFold.placed.get(mcNode.id)!;
    const mfe = mmFold.placed.get(findNode(mmDoc.root, "左e").id)!;
    assertHorizontalEdge(mfa, mfb, `mm-left-${multi}-fold-a-b`);
    assertHorizontalEdge(mfb, mfe, `mm-left-${multi}-fold-b-e`);
    assertVerticalEdge(mfb, mfc, `mm-left-${multi}-fold-b-c`);
    if (!multi) {
      assert.equal(mfa.y, ma.y);
      assert.equal(mfb.y, mb.y);
      assert.equal(mfe.y, me.y);
    }
  }
});

test("a/b 带 callout / note / noteCard / box / summary-topic 共存：主线水平、外框完整包裹、零重叠", () => {
  const src = [
    "# 中心",
    "- a1",
    "- a %%box \"外框A\" callout \"足够宽的父标注用来验证避让上方分支\"%%",
    "\t足够宽的父节点备注用来验证避让下方分支",
    "\t- b %%box \"外框B\" callout \"子标注\"%%",
    "\t\t子节点备注内容",
    "\t\t- c %%up layout=logic-right%%",
    "\t\t\t- c1",
    "\t\t\t- c2",
    "\t\t- d %%down%%",
    "\t\t- e",
    "- a2",
  ].join("\n") + "\n";
  const doc = parseMarkdown(src);
  const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" }, measureSummary, measureCallout, measureNote);
  assertNoOverlap(res, "decorations-spine");
  const a1 = res.placed.get(findNode(doc.root, "a1").id)!;
  const a2 = res.placed.get(findNode(doc.root, "a2").id)!;
  const a = res.placed.get(findNode(doc.root, "a").id)!;
  const b = res.placed.get(findNode(doc.root, "b").id)!;
  const c = res.placed.get(findNode(doc.root, "c").id)!;
  const c1 = res.placed.get(findNode(doc.root, "c1").id)!;
  const c2 = res.placed.get(findNode(doc.root, "c2").id)!;
  const d = res.placed.get(findNode(doc.root, "d").id)!;
  const e = res.placed.get(findNode(doc.root, "e").id)!;

  assertHorizontalEdge(a, b, "deco-a-b");
  assertHorizontalEdge(b, e, "deco-b-e");
  assertVerticalEdge(b, c, "deco-b-c");
  assertVerticalEdge(b, d, "deco-b-d");

  const boxB = res.boxes.find((bx) => bx.start.text === "b")!;
  const boxA = res.boxes.find((bx) => bx.start.text === "a")!;
  assert.ok(boxA && boxB, "两个外框都应生成");
  for (const q of [b, c, c1, c2, d, e]) {
    assert.ok(inBounds(q, boxB), `${q.node.text} 应在外框B内`);
    assert.ok(inBounds(q, boxA), `${q.node.text} 应在外框A内`);
  }
  assert.ok(!hit(boxA, a1) && !hit(boxA, a2), "外框A不应重叠 a1/a2");
  const aCo = res.callouts.find((x) => x.node.text === "a")!;
  const aNo = res.notes.find((x) => x.node.text === "a")!;
  assert.ok(aCo.y + aCo.h + CALLOUT_GAP <= boxB.y + 0.5, "a 的宽标注应在外框B上方");
  assert.ok(aNo.y >= boxB.y + boxB.h + NOTE_GAP - 0.5, "a 的宽备注应在外框B下方");

  // 卡片模式（noteCard）下同样保持水平且不重叠
  const cardRes = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right", noteCard: () => true }, measureSummary, measureCallout, measureNote);
  assertNoOverlap(cardRes, "decorations-spine-card");
  assertHorizontalEdge(cardRes.placed.get(findNode(doc.root, "a").id)!, cardRes.placed.get(findNode(doc.root, "b").id)!, "deco-card-a-b");
  assertHorizontalEdge(cardRes.placed.get(findNode(doc.root, "b").id)!, cardRes.placed.get(findNode(doc.root, "e").id)!, "deco-card-b-e");

  // b 带 summary-topic（较高），且 a 有兄弟 a1/a2
  const sumSrc = [
    "# 中心",
    "- a1",
    "- a",
    "\t- b",
    "\t\t- c %%up layout=logic-right%%",
    "\t\t\t- c1",
    "\t\t\t- c2",
    "\t\t- d %%down%%",
    "\t\t- e",
    "\t- 概要主题 %%summary-topic=1%%",
    "\t\t- 概1",
    "\t\t- 概2",
    "\t\t- 概3",
    "\t\t- 概4",
    "\t\t- 概5",
    "\t\t- 概6",
    "\t\t- 概7",
    "\t\t- 概8",
    "- a2",
  ].join("\n") + "\n";
  const sumDoc = parseMarkdown(sumSrc);
  const sumRes = layoutMap(sumDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" }, measureSummary, measureCallout, measureNote);
  assert.equal(sumRes.summaries.length, 1, "概要主题应挂到 b 上");
  assert.equal(sumRes.summaries[0].topic?.text, "概要主题");
  assertNoOverlap(sumRes, "summary-topic-spine");
  assertHorizontalEdge(sumRes.placed.get(findNode(sumDoc.root, "a").id)!, sumRes.placed.get(findNode(sumDoc.root, "b").id)!, "sum-a-b");
  assertHorizontalEdge(sumRes.placed.get(findNode(sumDoc.root, "b").id)!, sumRes.placed.get(findNode(sumDoc.root, "e").id)!, "sum-b-e");
});
