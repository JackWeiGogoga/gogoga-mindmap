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
import { MindMapCanvas, toggleSpace } from "../../src/canvas";
import { sideBranchZone } from "../../src/drop-slot";
import { getLocale, setLocale, t } from "../../src/i18n";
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
  applyBranchSide,
  clearFloat,
  cloneTree,
  groupLimits,
  insertIndexForSide,
  insertParents,
  MindDoc,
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

test("混合结构：org-down 内嵌 logic-right 禁用反向 up（保留标记），下与深层均可用；up 内嵌 org-down 退化", () => {
  const src = [
    "# 根",
    "- 逻辑块 %%layout=logic-right%%",
    "\t- 上 %%up%%",
    "\t- 下 %%down%%",
    "\t- 主",
    "\t\t- 主上 %%up%%",
    "\t\t- 主下 %%down%%",
    "- 上枝 %%up%%",
    "\t- 向下退化 %%layout=org-down%%",
    "\t\t- 子",
  ].join("\n") + "\n";
  const d1 = parseMarkdown(src);
  const rOrg = layoutMap(d1.root, measure, { ...DEFAULT_LAYOUT, structure: "org-down" });
  const revUp = findNode(d1.root, "上");
  assert.equal(revUp.side, "up", "反向 up 标记保留不丢");
  assert.equal(rOrg.placed.get(revUp.id)!.side, "right", "org-down 内逻辑块直接反向 up 忽略并按主方向排");
  assert.equal(rOrg.placed.get(findNode(d1.root, "下").id)!.side, "down");
  assert.equal(rOrg.placed.get(findNode(d1.root, "主上").id)!.side, "up");
  assert.equal(rOrg.placed.get(findNode(d1.root, "主下").id)!.side, "down");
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
    "table-top",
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
  const upLayouts = ["org-up", "timeline-h", "timeline-h-alt", "fishbone", "table", "table-top", "panels"] as const;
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

  const downLayouts = ["org-down", "tree-right", "timeline-v-right", "timeline-h", "fishbone", "table", "table-top", "panels"] as const;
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

// ==================== D1–D5 专项单元测试 ====================

interface CanvasHarness {
  canvas: MindMapCanvas;
  doc: MindDoc;
  notices: string[];
  getRendered: () => number;
  getNotified: () => number;
  setLayout: () => LayoutResult;
  primary: () => MindNode | null;
}

function makeCanvasHarness(src: string, structure: Structure = "logic-right"): CanvasHarness {
  const doc = parseMarkdown(src, { fallbackTitle: "测试" });
  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  const notices: string[] = [];
  let rendered = 0;
  let notified = 0;
  let layout = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure });
  const selected = new Set<MindNode>();
  let primary: MindNode | null = null;
  const nodeById = new Map<string, MindNode>();
  walk(doc.root, (n) => nodeById.set(n.id, n));
  const setLayout = () => {
    nodeById.clear();
    walk(doc.root, (n) => nodeById.set(n.id, n));
    layout = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure });
    (canvas as unknown as { layout: LayoutResult }).layout = layout;
    return layout;
  };
  Object.assign(canvas, {
    doc,
    focusRoot: null,
    editing: null,
    drag: null,
    promoted: [],
    selected,
    primary,
    nodeById,
    layout,
    sidesWere: new Map(),
    opts: {
      editable: true,
      structure,
      host: {
        notice: (msg: string) => notices.push(msg),
      },
    },
    render: () => {
      rendered++;
      setLayout();
    },
    notify: () => {
      notified++;
    },
    select: (n: MindNode | null, mode?: "add") => {
      if (mode === "add" && n) {
        selected.add(n);
        primary = n;
      } else {
        selected.clear();
        if (n) selected.add(n);
        primary = n;
      }
      (canvas as unknown as { primary: MindNode | null }).primary = primary;
    },
    setPrimary: (n: MindNode | null) => {
      primary = n;
      (canvas as unknown as { primary: MindNode | null }).primary = primary;
    },
    startEdit: () => {},
    followSelection: () => {},
    ensureVisible: () => {},
  });
  return {
    canvas,
    doc,
    notices,
    getRendered: () => rendered,
    getNotified: () => notified,
    setLayout,
    primary: () => primary,
  };
}

const segHitsBox = (x1: number, y1: number, x2: number, y2: number, b: Bounds): boolean => {
  // 垂直或水平线段与矩形内部相交检测
  if (Math.abs(x1 - x2) < 1e-3) {
    const x = x1;
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    return x > b.x + 0.5 && x < b.x + b.w - 0.5 && maxY > b.y + 0.5 && minY < b.y + b.h - 0.5;
  }
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  return y1 > b.y + 0.5 && y1 < b.y + b.h - 0.5 && maxX > b.x + 0.5 && minX < b.x + b.w - 0.5;
};

test("D1：up/down 配水平自有结构保留反向标记但忽略排版、无穿线，菜单/拖放/命令一致拦截", () => {
  const prevLocale = getLocale();
  setLocale("zh");
  try {
    const cases: { dir: "up" | "down"; own: "logic-left" | "logic-right"; forbid: "up" | "down"; mainSide: "left" | "right" }[] = [
      { dir: "up", own: "logic-left", forbid: "down", mainSide: "left" },
      { dir: "up", own: "logic-right", forbid: "down", mainSide: "right" },
      { dir: "down", own: "logic-left", forbid: "up", mainSide: "left" },
      { dir: "down", own: "logic-right", forbid: "up", mainSide: "right" },
    ];
    for (const c of cases) {
      const src = [
        "# 根",
        "- 父",
        `\t- 组合 %%${c.dir} layout=${c.own}%%`,
        `\t\t- 反向 %%${c.forbid}%%`,
        `\t\t- 同向 %%${c.dir}%%`,
        "\t\t- 主子",
        "\t- 兄弟",
      ].join("\n") + "\n";
      const h = makeCanvasHarness(src, "logic-right");
      const res = h.setLayout();
      assertNoOverlap(res, `d1-${c.dir}-${c.own}`);
      const parent = res.placed.get(findNode(h.doc.root, "父").id)!;
      const comboNode = findNode(h.doc.root, "组合");
      const combo = res.placed.get(comboNode.id)!;
      const revNode = findNode(h.doc.root, "反向");
      const rev = res.placed.get(revNode.id)!;
      const same = res.placed.get(findNode(h.doc.root, "同向").id)!;
      const main = res.placed.get(findNode(h.doc.root, "主子").id)!;
      assert.equal(revNode.side, c.forbid, "Markdown 中的反向 side 标记必须原样保留");
      assert.equal(rev.side, c.mainSide, `${c.dir}+${c.own} 忽略反向 ${c.forbid}，按主方向 ${c.mainSide} 排`);
      assert.equal(same.side, c.dir, `${c.dir}+${c.own} 允许同向 ${c.dir}`);
      assert.equal(main.side, c.mainSide);
      const edge = edgeGeometry(parent, combo);
      assert.ok(!segHitsBox(edge.x1, edge.y1, edge.x2, edge.y2, rev), `${c.dir}+${c.own} 父子连线不能穿透反向子节点`);
      assert.equal(serializeMarkdown(h.doc), src, "序列化保留反向标记");

      // 右键菜单仅禁用反向项并带原因说明
      const entry = (h.canvas as unknown as {
        branchSideEntry: (n: MindNode) => { submenu?: { title: string; disabled?: boolean; why?: string }[] };
      }).branchSideEntry(findNode(h.doc.root, "主子"));
      const upItem = entry.submenu?.find((it) => it.title === t("menu.branchSideUp"));
      const downItem = entry.submenu?.find((it) => it.title === t("menu.branchSideDown"));
      assert.equal(c.forbid === "up" ? upItem?.disabled : downItem?.disabled, true);
      assert.equal(c.forbid === "up" ? upItem?.why : downItem?.why, t("why.branchSideAgainstParent"));
      assert.ok(!(c.forbid === "up" ? downItem?.disabled : upItem?.disabled));

      // 内部热区和外部 0-20px 热区都拒绝反向放置
      const findDrop = (h.canvas as unknown as {
        findDropTarget: (wx: number, wy: number, exclude: Set<MindNode>) => { parent: MindNode; side?: string } | null;
      }).findDropTarget.bind(h.canvas);
      const sib = findNode(h.doc.root, "兄弟");
      const cx = combo.x + combo.w / 2;
      const innerY = c.forbid === "down" ? combo.y + combo.h - 2 : combo.y + 2;
      const outerY = c.forbid === "down" ? combo.y + combo.h + 10 : combo.y - 10;
      const tInner = findDrop(cx, innerY, new Set([sib]));
      const tOuter = findDrop(cx, outerY, new Set([sib]));
      assert.notEqual(tInner?.side, c.forbid, "内部热区拒绝反向放置");
      assert.notEqual(tOuter?.side, c.forbid, "外部 0-20px 热区拒绝反向放置");

      // setBranchSide 与命令 add-child-up/down 同样拦截并提示
      h.notices.length = 0;
      h.canvas.setBranchSide(c.forbid, [findNode(h.doc.root, "主子")], true);
      assert.equal(findNode(h.doc.root, "主子").side, undefined);
      assert.equal(h.notices.at(-1), t("why.branchSideAgainstParent"));

      h.notices.length = 0;
      h.canvas.select(comboNode);
      h.canvas.runNodeCommand(c.forbid === "down" ? "add-child-down" : "add-child-up");
      assert.equal(comboNode.children.length, 3, "反向命令不创建子节点");
      assert.equal(h.notices.at(-1), t("why.branchSideAgainstParent"));
    }

    // 嵌套 up -> u1 %%layout=logic-right%% 同样禁止反向 down
    const nestedSrc = [
      "# 根",
      "- u %%up%%",
      "\t- u1 %%layout=logic-right%%",
      "\t\t- bad %%down%%",
      "\t\t- ok",
    ].join("\n") + "\n";
    const nestedDoc = parseMarkdown(nestedSrc);
    const nestedRes = layoutMap(nestedDoc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" });
    assert.equal(findNode(nestedDoc.root, "bad").side, "down");
    assert.equal(nestedRes.placed.get(findNode(nestedDoc.root, "bad").id)!.side, "right");
    assertNoOverlap(nestedRes, "d1-nested-up-own-logic-right");
  } finally {
    setLocale(prevLocale);
  }
});

test("D2：applyBranchSide 收缩/清理外框与概要（含 summary-topic）、保持同向连续、单次 notify 原子撤销", () => {
  // 1. 移出起始节点：box=3 与 summary-topic=3 自动收缩并移交到第二个节点（保留标题与 anchor）
  const src = [
    "# 根",
    "- 父",
    '\t- 甲 %%box=3 "框" id=_box1%%',
    "\t- 乙",
    "\t- 丙",
    "\t- 概题 %%summary-topic=3%%",
    "\t\t- 概子",
  ].join("\n") + "\n";
  const h = makeCanvasHarness(src, "logic-right");
  const beforeMd = serializeMarkdown(h.doc);
  const parent = findNode(h.doc.root, "父");
  const a = findNode(h.doc.root, "甲");
  const b = findNode(h.doc.root, "乙");
  const topic = a.summary!.topic!;

  h.canvas.setBranchSide("up", [a]);
  assert.equal(h.getNotified(), 1, "改向 + 重排 + 收缩外框概要仅触发一次 notify（单次撤销）");
  assert.deepEqual(parent.children.map((n) => n.text), ["甲", "乙", "丙"]);
  assert.equal(a.side, "up");
  assert.equal(a.box, undefined);
  assert.equal(a.summary, undefined);
  assert.equal(b.box?.span, 2);
  assert.equal(b.box?.title, "框");
  assert.equal(b.box?.anchor, "_box1");
  assert.equal(b.summary?.span, 2);
  assert.equal(b.summary?.topic, topic);
  assert.equal(topic.topicOf, b);

  // 序列化再解析无重复、无覆盖
  const round = parseMarkdown(serializeMarkdown(h.doc));
  const rParent = findNode(round.root, "父");
  assert.equal(rParent.children.filter((n) => n.box).length, 1);
  assert.equal(rParent.children.filter((n) => n.summary).length, 1);
  assert.equal(rParent.children[1].summary?.topic?.text, "概题");
  assert.notEqual(serializeMarkdown(h.doc), beforeMd);

  // 2. 移出中间节点：剩余两节点自动连续并保持 span=2；移出末尾节点：span=2
  const midDoc = parseMarkdown("# 根\n- 父\n\t- 甲 %%box=3%%\n\t- 乙\n\t- 丙\n");
  const mp = findNode(midDoc.root, "父");
  applyBranchSide(mp, [mp.children[1]], "up");
  assert.deepEqual(mp.children.map((n) => n.text), ["乙", "甲", "丙"]);
  assert.equal(mp.children[1].box?.span, 2);
  assert.equal(mp.children[0].box, undefined);

  const endDoc = parseMarkdown("# 根\n- 父\n\t- 甲 %%box=3%%\n\t- 乙\n\t- 丙\n");
  const ep = findNode(endDoc.root, "父");
  applyBranchSide(ep, [ep.children[2]], "down");
  assert.deepEqual(ep.children.map((n) => n.text), ["甲", "乙", "丙"]);
  assert.equal(ep.children[0].box?.span, 2);
  assert.equal(ep.children[2].box, undefined);

  // 3. 整组一起改向：保留外框与概要在新方向组里
  const allDoc = parseMarkdown("# 根\n- 父\n\t- 甲 %%box=2%%\n\t- 乙\n\t- 丙\n");
  const ap = findNode(allDoc.root, "父");
  applyBranchSide(ap, [ap.children[0], ap.children[1]], "up");
  assert.deepEqual(ap.children.map((n) => n.text), ["甲", "乙", "丙"]);
  assert.equal(ap.children[0].side, "up");
  assert.equal(ap.children[1].side, "up");
  assert.equal(ap.children[0].box?.span, 2);

  // 4. 分组连续性：保持各组内相对顺序、列表在标题前、自由主题在最后
  const mixDoc = parseMarkdown("# 根\n\n- 列1\n- 列2\n- 列3\n- 列4\n- 自由 %%float x=200 y=0%%\n\n## 标1\n## 标2\n");
  const root = mixDoc.root;
  applyBranchSide(root, [findNode(root, "列1"), findNode(root, "列3")], "up");
  applyBranchSide(root, [findNode(root, "列2")], "down");
  applyBranchSide(root, [findNode(root, "标2")], "up");
  assert.deepEqual(
    root.children.map((n) => n.text),
    ["列1", "列3", "列4", "列2", "标2", "标1", "自由"],
  );

  // 5. insertIndexForSide：新加 up/down 子节点直接进入对应连续组
  const insDoc = parseMarkdown("# 根\n- 父\n\t- 上1 %%up%%\n\t- 主1\n\t- 下1 %%down%%\n");
  const ip = findNode(insDoc.root, "父");
  assert.equal(insertIndexForSide(ip, "up", "list"), 1);
  assert.equal(insertIndexForSide(ip, "down", "list"), 3);
  const emptyDoc = parseMarkdown("# 根\n- 父\n\t- 主1\n\t- 主2\n");
  assert.equal(insertIndexForSide(findNode(emptyDoc.root, "父"), "up", "list"), 0);
  assert.equal(insertIndexForSide(findNode(emptyDoc.root, "父"), "down", "list"), 2);
});

test("D3：navigate() 在四种组合（up/down × logic-left/logic-right）方向键正确", () => {
  const combos: {
    dir: "up" | "down";
    own: "logic-left" | "logic-right";
    intoKey: "ArrowLeft" | "ArrowRight";
    sibKey: "ArrowLeft" | "ArrowRight";
    backKey: "ArrowUp" | "ArrowDown";
    sameSideKey: "ArrowUp" | "ArrowDown";
  }[] = [
    { dir: "up", own: "logic-right", intoKey: "ArrowRight", sibKey: "ArrowLeft", backKey: "ArrowDown", sameSideKey: "ArrowUp" },
    { dir: "up", own: "logic-left", intoKey: "ArrowLeft", sibKey: "ArrowRight", backKey: "ArrowDown", sameSideKey: "ArrowUp" },
    { dir: "down", own: "logic-right", intoKey: "ArrowRight", sibKey: "ArrowLeft", backKey: "ArrowUp", sameSideKey: "ArrowDown" },
    { dir: "down", own: "logic-left", intoKey: "ArrowLeft", sibKey: "ArrowRight", backKey: "ArrowUp", sameSideKey: "ArrowDown" },
  ];
  for (const c of combos) {
    // 1) 同时有水平子节点和同向子节点
    const src = [
      "# 根",
      "- 父",
      `\t- 邻 %%${c.dir}%%`,
      `\t- 组合 %%${c.dir} layout=${c.own}%%`,
      `\t\t- 同向子 %%${c.dir}%%`,
      "\t\t- 水平子",
    ].join("\n") + "\n";
    const h = makeCanvasHarness(src, "logic-right");
    const nav = (h.canvas as unknown as { navigate: (n: MindNode, k: string) => void }).navigate.bind(h.canvas);
    const parent = findNode(h.doc.root, "父");
    const combo = findNode(h.doc.root, "组合");
    const horiz = findNode(h.doc.root, "水平子");
    const sameKid = findNode(h.doc.root, "同向子");

    nav(combo, c.intoKey);
    assert.equal(h.primary(), horiz, `${c.dir}+${c.own} 按 ${c.intoKey} 进水平子`);
    nav(horiz, c.sibKey);
    assert.equal(h.primary(), combo, `${c.dir}+${c.own} 水平子按 ${c.sibKey} 回组合`);
    nav(combo, c.sameSideKey);
    assert.equal(h.primary(), sameKid, `${c.dir}+${c.own} 按 ${c.sameSideKey} 进同向子`);
    nav(sameKid, c.backKey);
    assert.equal(h.primary(), combo);
    nav(combo, c.backKey);
    assert.equal(h.primary(), parent, `${c.dir}+${c.own} 按 ${c.backKey} 回父节点`);

    // 2) 无同向子节点时，按纵键不会误进水平子节点
    const onlyHorizSrc = [
      "# 根",
      "- 父",
      `\t- 组合 %%${c.dir} layout=${c.own}%%`,
      "\t\t- 水平子",
    ].join("\n") + "\n";
    const h2 = makeCanvasHarness(onlyHorizSrc, "logic-right");
    const nav2 = (h2.canvas as unknown as { navigate: (n: MindNode, k: string) => void }).navigate.bind(h2.canvas);
    const combo2 = findNode(h2.doc.root, "组合");
    h2.canvas.select(combo2);
    nav2(combo2, c.sameSideKey);
    assert.equal(h2.primary(), combo2, `${c.dir}+${c.own} 无同向子时按 ${c.sameSideKey} 不误进水平子`);
    nav2(combo2, c.intoKey);
    assert.equal(h2.primary()?.text, "水平子");
  }
});

test("D4：sibIndex 跳过异向兄弟；indent/outdent 与多选 moveSelection 清理无效 side", () => {
  // sibIndex
  const src = "# 根\n- 父\n\t- 上1 %%up%%\n\t- 主1\n\t- 上2 %%up%%\n\t- 主2\n\t- 下1 %%down%%\n";
  const h = makeCanvasHarness(src, "logic-right");
  const sibIndex = (h.canvas as unknown as { sibIndex: (n: MindNode, dir: number) => number }).sibIndex.bind(h.canvas);
  assert.equal(sibIndex(findNode(h.doc.root, "上1"), 1), 2, "上1 跳过 主1 找到 上2");
  assert.equal(sibIndex(findNode(h.doc.root, "上2"), -1), 0, "上2 跳过 主1 找到 上1");
  assert.equal(sibIndex(findNode(h.doc.root, "上2"), 1), -1, "上2 到同向组末尾返回 -1");
  assert.equal(sibIndex(findNode(h.doc.root, "主1"), 1), 3, "主1 跳过 上2 找到 主2");
  assert.equal(sibIndex(findNode(h.doc.root, "主2"), -1), 1, "主2 跳过 上2 找到 主1");
  assert.equal(sibIndex(findNode(h.doc.root, "下1"), -1), -1, "单个下1 无同向兄弟");

  // indentNode：移入 up 兄弟、反向禁止兄弟、org-down 兄弟都清理 side
  const indSrc = [
    "# 根",
    "- 父",
    "\t- 上1 %%up%%",
    "\t- 上2 %%up%%",
    "\t- 上左 %%up layout=logic-left%%",
    "\t- 下项 %%down%%",
    "\t- 组织 %%layout=org-down%%",
    "\t- 又下 %%down%%",
  ].join("\n") + "\n";
  const hi = makeCanvasHarness(indSrc, "logic-right");
  const up2 = findNode(hi.doc.root, "上2");
  const down1 = findNode(hi.doc.root, "下项");
  const down2 = findNode(hi.doc.root, "又下");
  hi.canvas.indentNode(up2);
  assert.equal(up2.side, undefined, "移入 up 分支内部清除 up");
  hi.canvas.indentNode(down1);
  assert.equal(down1.side, undefined, "移入 up+logic-left 清除反向 down");
  hi.canvas.indentNode(down2);
  assert.equal(down2.side, undefined, "移入 org-down 清除 down");

  // outdentNode：升到 mindmap 根清除 up；升到 logic-right 外层保留 up
  const mmOut = makeCanvasHarness("# 中心\n- 右枝\n\t- 枝上 %%up%%\n", "mindmap");
  const branchUp = findNode(mmOut.doc.root, "枝上");
  mmOut.canvas.outdentNode(branchUp);
  assert.equal(branchUp.parent, mmOut.doc.root);
  assert.equal(branchUp.side, undefined, "升到 mindmap 根后清除 up");

  const lrOut = makeCanvasHarness("# 根\n- 外层\n\t- 内层\n\t\t- 内上 %%up%%\n", "logic-right");
  const innerUp = findNode(lrOut.doc.root, "内上");
  lrOut.canvas.outdentNode(innerUp);
  assert.equal(innerUp.parent?.text, "外层");
  assert.equal(innerUp.side, "up", "升到合法水平父级保留 up");

  // 多选 moveSelection(indent) 同样清理无效 side
  const multi = makeCanvasHarness("# 根\n- 组织 %%layout=org-down%%\n- 上A %%up%%\n- 上B %%up%%\n", "logic-right");
  const upA = findNode(multi.doc.root, "上A");
  const upB = findNode(multi.doc.root, "上B");
  multi.canvas.select(upA);
  multi.canvas.select(upB, "add");
  (multi.canvas as unknown as { moveSelection: (op: "indent") => void }).moveSelection("indent");
  assert.equal(upA.side, undefined);
  assert.equal(upB.side, undefined);
});

test("D5：5 个命令守卫与父节点自有结构互斥提示（中英文区分）", () => {
  const prevLocale = getLocale();
  try {
    for (const lang of ["zh", "en"] as const) {
      setLocale(lang);
      // mindmap 右枝下父节点设了 layout=org-up -> 明确提示先改回跟随上级
      const h = makeCanvasHarness("# 中心\n- 右枝\n\t- 父组织 %%layout=org-up%%\n\t\t- 子项\n\t- 正常\n", "mindmap");
      const orgParent = findNode(h.doc.root, "父组织");
      const child = findNode(h.doc.root, "子项");
      const blocked = (h.canvas as unknown as { branchSideBlocked: (n: MindNode) => string | null }).branchSideBlocked(child);
      assert.equal(blocked, t("why.branchSideParentLayout"));

      h.notices.length = 0;
      h.canvas.select(orgParent);
      h.canvas.runNodeCommand("add-child-up");
      assert.equal(orgParent.children.length, 1);
      assert.equal(h.notices.at(-1), t("why.branchSideParentLayout"));

      // 整图 org-down -> 保持通用结构提示
      const ho = makeCanvasHarness("# 中心\n- 子\n\t- 孙\n", "org-down");
      const grand = findNode(ho.doc.root, "孙");
      const blockedOrg = (ho.canvas as unknown as { branchSideBlocked: (n: MindNode) => string | null }).branchSideBlocked(grand);
      assert.equal(blockedOrg, t("why.branchSideStructure"));
    }

    // 正常水平结构下执行全部 5 个命令
    setLocale("zh");
    const h = makeCanvasHarness("# 根\n- 父\n\t- 主1\n", "logic-right");
    const parent = findNode(h.doc.root, "父");
    const m1 = findNode(h.doc.root, "主1");
    h.canvas.select(m1);
    h.canvas.runNodeCommand("branch-side-up");
    assert.equal(m1.side, "up");
    h.canvas.runNodeCommand("branch-side-down");
    assert.equal(m1.side, "down");
    h.canvas.runNodeCommand("branch-side-main");
    assert.equal(m1.side, undefined);

    h.canvas.select(parent);
    h.canvas.runNodeCommand("add-child-up");
    const newUp = h.primary()!;
    assert.equal(newUp.side, "up");
    assert.equal(parent.children[0], newUp, "add-child-up 插入在主方向之前");

    h.canvas.select(parent);
    h.canvas.runNodeCommand("add-child-down");
    const newDown = h.primary()!;
    assert.equal(newDown.side, "down");
    assert.equal(parent.children.at(-1), newDown, "add-child-down 插入在主方向之后");
  } finally {
    setLocale(prevLocale);
  }
});
