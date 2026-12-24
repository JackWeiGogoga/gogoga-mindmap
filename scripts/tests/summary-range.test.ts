import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown } from "../../src/markdown";
import { BRACE_W, DEFAULT_LAYOUT, layoutMap, SUMMARY_GAP, type Bounds, type Structure } from "../../src/layout";
import { isSummaryTopic, setGroupRange, type MindNode } from "../../src/model";
import {
  DEFAULT_SUMMARY_RANGE_STYLE,
  normalizeSummaryRangeStyle,
  rangeZoomScale,
  resolveRangeEnds,
  SUMMARY_FRAME_PAD,
  summaryFrameBounds,
} from "../../src/summary-range";

const measure = (n: MindNode) => ({ w: 24 + [...n.text].length * 9, h: n.depth === 0 ? 52 : n.depth === 1 ? 34 : 28 });
const measureSummary = (s: MindNode) => ({ w: 16 + [...(s.summary?.text ?? "")].length * 8, h: 24 });
const measureCallout = (n: MindNode) => (n.callout === undefined ? null : { w: 40 + [...n.callout].length * 8, h: 32 });
const measureNote = (n: MindNode) => (n.note ? { w: 120, h: 48 } : null);

const contains = (outer: Bounds, inner: Bounds, tol = 0.6) =>
  outer.x <= inner.x + tol &&
  outer.y <= inner.y + tol &&
  outer.x + outer.w + tol >= inner.x + inner.w &&
  outer.y + outer.h + tol >= inner.y + inner.h;

const approx = (a: number, b: number, tol = 0.6) => Math.abs(a - b) <= tol;

test("summaryRangeStyle 默认值与非法值回退", () => {
  assert.equal(DEFAULT_SUMMARY_RANGE_STYLE, "brace");
  assert.equal(normalizeSummaryRangeStyle("brace"), "brace");
  assert.equal(normalizeSummaryRangeStyle("frame"), "frame");
  for (const bad of [undefined, null, "", "square", "BOX", 1, true, {}]) {
    assert.equal(normalizeSummaryRangeStyle(bad), "brace");
  }
});

test("summaryFrameBounds 在包围盒四周外扩留白", () => {
  const b = summaryFrameBounds({ x: 100, y: 200, w: 80, h: 60 });
  assert.deepEqual(b, {
    x: 100 - SUMMARY_FRAME_PAD,
    y: 200 - SUMMARY_FRAME_PAD,
    w: 80 + SUMMARY_FRAME_PAD * 2,
    h: 60 + SUMMARY_FRAME_PAD * 2,
  });
});

test("resolveRangeEnds：高标注推偏节点中心时不颠倒起止手柄", () => {
  const rect = { x: 100, y: 50, w: 12, h: 200 };
  const firstWithTallCallout = { x: 10, y: 165, w: 80, h: 28 };
  const last = { x: 10, y: 215, w: 80, h: 28 };
  const v = resolveRangeEnds(rect, "right", firstWithTallCallout, last);
  assert.equal(v.horizontal, false);
  assert.deepEqual(v.start, { x: 106, y: 50 });
  assert.deepEqual(v.end, { x: 106, y: 250 });

  // 左半边逆序排布：first 在下面，last 在上面
  const rev = resolveRangeEnds(rect, "left", last, firstWithTallCallout);
  assert.deepEqual(rev.start, { x: 106, y: 250 });
  assert.deepEqual(rev.end, { x: 106, y: 50 });

  // 横向组织结构图
  const hRect = { x: 20, y: 80, w: 180, h: 12 };
  const h = resolveRangeEnds(hRect, "down", { x: 30, y: 10, w: 50, h: 28 }, { x: 140, y: 10, w: 50, h: 28 });
  assert.equal(h.horizontal, true);
  assert.deepEqual(h.start, { x: 20, y: 86 });
  assert.deepEqual(h.end, { x: 200, y: 86 });

  // 单成员回退到 a/b
  const one = resolveRangeEnds(rect, "right", last, last);
  assert.deepEqual(one.start, { x: 106, y: 50 });
  assert.deepEqual(one.end, { x: 106, y: 250 });
});

test("rangeZoomScale：常规、极小与极大缩放及小跨度钳制", () => {
  assert.deepEqual(rangeZoomScale(1), { lineInv: 1, handleInv: 1 });
  assert.deepEqual(rangeZoomScale(0), { lineInv: 1, handleInv: 1 });
  const low = rangeZoomScale(0.25);
  assert.equal(low.lineInv, 4);
  assert.equal(low.handleInv, 2.5);
  // 跨度很小时限制热区放大比例，避免两端热区互吞
  const tight = rangeZoomScale(0.25, 28, 18);
  assert.ok(tight.handleInv < 1.5, String(tight.handleInv));
  const high = rangeZoomScale(3);
  assert.equal(high.lineInv, 0.333);
  assert.equal(high.handleInv, 0.55);
});

test("setGroupRange 移动概要主题起点时同步更新 topicOf", () => {
  const doc = parseMarkdown("# 根\n\n## 组\n- 甲\n- 乙\n- 丙\n- 小结 %%summary-topic=2%%\n\t- 细项\n");
  const group = doc.root.children[0];
  const oldStart = group.children[1];
  const newStart = group.children[0];
  const topic = oldStart.summary!.topic!;
  assert.ok(isSummaryTopic(topic));
  assert.equal(topic.topicOf, oldStart);

  const moved = setGroupRange(oldStart, "summary", 0, 2);
  assert.equal(moved, newStart);
  assert.equal(oldStart.summary, undefined);
  assert.equal(newStart.summary?.span, 3);
  assert.equal(newStart.summary?.topic, topic);
  assert.equal(topic.topicOf, newStart);
  assert.ok(isSummaryTopic(topic));
});

test("PlacedSummary.inner 在全结构与镜像变换下紧贴成员且与 brace 对齐", () => {
  const src = `# 根

## 甲 %%summary=2 "主概要"%%
- 甲一 %%summary=2 "内概要"%%
	- 甲一一
	- 甲一二 %%fold%%
		- 折叠隐藏
- 甲二 %%callout "高标注"%%
	展开的备注

## 乙
- 乙一
- 乙二
- 主题小结 %%summary-topic=2%%
	- 细节

## 丙
%%left%%
- 丙一 %%summary=2 "左概要"%%
- 丙二
`;
  const structures: Structure[] = [
    "logic-right",
    "logic-left",
    "mindmap",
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
  ];
  for (const structure of structures) {
    const doc = parseMarkdown(src);
    const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure }, measureSummary, measureCallout, measureNote);
    assert.ok(res.summaries.length > 0, structure);
    for (const sm of res.summaries) {
      assert.ok(sm.inner.w > 0 && sm.inner.h > 0, `${structure}: inner size`);
      for (const m of sm.members) {
        const p = res.placed.get(m.id);
        if (p) assert.ok(contains(sm.inner, p), `${structure}: ${m.text} should be inside inner`);
      }
      // brace 与 inner 在对应边严格对齐
      if (sm.side === "down") {
        assert.ok(approx(sm.brace.x, sm.inner.x) && approx(sm.brace.w, sm.inner.w), structure);
        assert.ok(approx(sm.brace.y, sm.inner.y + sm.inner.h + SUMMARY_GAP), structure);
      } else if (sm.side === "up") {
        assert.ok(approx(sm.brace.x, sm.inner.x) && approx(sm.brace.w, sm.inner.w), structure);
        assert.ok(approx(sm.brace.y + sm.brace.h, sm.inner.y - SUMMARY_GAP), structure);
      } else if (sm.side === "left") {
        assert.ok(approx(sm.brace.y, sm.inner.y) && approx(sm.brace.h, sm.inner.h), structure);
        // 鱼头向右的鱼骨图会把右侧括弧翻到成员左边，此时只核对竖向对齐和位于 inner 左侧
        if (structure === "fishbone-right") assert.ok(sm.brace.x + sm.brace.w <= sm.inner.x + 0.6, structure);
        else assert.ok(approx(sm.brace.x + BRACE_W + SUMMARY_GAP, sm.inner.x), structure);
      } else {
        assert.ok(approx(sm.brace.y, sm.inner.y) && approx(sm.brace.h, sm.inner.h), structure);
        assert.ok(approx(sm.brace.x, sm.inner.x + sm.inner.w + SUMMARY_GAP), structure);
      }
    }
  }
});

test("PlacedSummary.inner 覆盖自由主题、概要主题子概要、混合分支、折叠、备注、标注与外框", () => {
  const src = `# 根

## 混合 %%layout=org-up%%
- 向上一 %%summary=2 "向上概要"%%
- 向上二

## 自由右
%%float x=360 y=40%%
- 自一 %%box=2 summary=2 "右自"%%
	- 备注节点
		展开备注内容
- 自二 %%callout "气泡"%%

## 自由左
%%float x=-360 y=40%%
- 左一 %%summary=2 "左自"%%
- 左二
- 概要项 %%summary-topic=2%%
	- 嵌一 %%summary=2 "嵌概要"%%
	- 嵌二
`;
  const doc = parseMarkdown(src);
  const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "mindmap" }, measureSummary, measureCallout, measureNote);
  for (const sm of res.summaries) {
    for (const m of sm.members) {
      const p = res.placed.get(m.id);
      if (p) assert.ok(contains(sm.inner, p), `${sm.start.text}: ${m.text}`);
      const c = res.callouts.find((x) => x.node.id === m.id);
      if (c) assert.ok(contains(sm.inner, c), `${sm.start.text}: callout of ${m.text}`);
      const nt = res.notes.find((x) => x.node.id === m.id);
      if (nt) assert.ok(contains(sm.inner, nt), `${sm.start.text}: note of ${m.text}`);
      const bx = res.boxes.find((x) => !x.frame && x.members.includes(m));
      if (bx) assert.ok(contains(sm.inner, bx), `${sm.start.text}: box of ${m.text}`);
    }
    if (sm.side === "down") assert.ok(approx(sm.brace.x, sm.inner.x) && approx(sm.brace.w, sm.inner.w));
    else if (sm.side === "up") assert.ok(approx(sm.brace.x, sm.inner.x) && approx(sm.brace.w, sm.inner.w));
    else assert.ok(approx(sm.brace.y, sm.inner.y) && approx(sm.brace.h, sm.inner.h));
  }
});

test("思维导图跨左右两半的概要拆成两段，inner 各自对齐本段 brace", () => {
  const src = `# 根

## 右一 %%summary=3 "跨边"%%
## 右二
## 左一
## 左二
`;
  const doc = parseMarkdown(src);
  const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "mindmap" }, measureSummary);
  assert.equal(res.summaries.length, 2);
  for (const sm of res.summaries) {
    assert.ok(approx(sm.brace.y, sm.inner.y) && approx(sm.brace.h, sm.inner.h));
    for (const m of sm.members) {
      assert.ok(contains(sm.inner, res.placed.get(m.id)!));
    }
  }
});
