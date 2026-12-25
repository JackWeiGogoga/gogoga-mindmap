import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown } from "../../src/markdown";
import { BRACE_W, DEFAULT_LAYOUT, layoutMap, SUMMARY_GAP, type Bounds, type Structure } from "../../src/layout";
import { isSummaryTopic, setGroupRange, type MindNode } from "../../src/model";
import {
  DEFAULT_SUMMARY_RANGE_STYLE,
  liveRangeRect,
  normalizeSummaryRangeStyle,
  pickCrossTarget,
  pickSiblingIndex,
  rangeZoomScale,
  resolveRangeEnds,
  SUMMARY_CROSS_KEEP_PAD,
  SUMMARY_FRAME_PAD,
  summaryFrameBounds,
  unionBounds,
  type CrossCandidate,
  type SiblingSlot,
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

test("pickSiblingIndex：宽窄子树交替双向不跳格、横向、双侧拆分与边界迟滞", () => {
  // 宽 - 窄 - 宽 纵向布局，沿右侧 x=300 垂直拖动必须依次命中 0 -> 1 -> 2 -> 1 -> 0
  const slots: SiblingSlot[] = [
    { index: 0, bounds: { x: 100, y: 0, w: 220, h: 32 }, side: "right" },
    { index: 1, bounds: { x: 100, y: 44, w: 48, h: 28 }, side: "right" },
    { index: 2, bounds: { x: 100, y: 84, w: 220, h: 32 }, side: "right" },
  ];
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 16 }, false), 0);
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 58 }, false), 1);
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 100 }, false), 2);
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 58 }, false, 2), 1);
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 16 }, false, 1), 0);

  // 边界迟滞：刚越过目标边沿 2px 时保持当前兄弟，进入阈值后切换
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 46 }, false, 0, 0.2), 0);
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 52 }, false, 0, 0.2), 1);
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 70 }, false, 2, 0.2), 2);
  assert.equal(pickSiblingIndex(slots, { x: 300, y: 64 }, false, 2, 0.2), 1);

  // 横向组织结构图
  const hSlots: SiblingSlot[] = [
    { index: 0, bounds: { x: 0, y: 100, w: 80, h: 28 }, side: "down" },
    { index: 1, bounds: { x: 104, y: 100, w: 50, h: 28 }, side: "down" },
    { index: 2, bounds: { x: 178, y: 100, w: 90, h: 28 }, side: "down" },
  ];
  assert.equal(pickSiblingIndex(hSlots, { x: 128, y: 160 }, true), 1);
  assert.equal(pickSiblingIndex(hSlots, { x: 220, y: 160 }, true), 2);

  // 双侧拆分（mindmap 左右）先按交叉轴归属半边
  const splitSlots: SiblingSlot[] = [
    { index: 0, bounds: { x: 200, y: 10, w: 80, h: 28 }, side: "right" },
    { index: 1, bounds: { x: 200, y: 60, w: 80, h: 28 }, side: "right" },
    { index: 2, bounds: { x: -280, y: 10, w: 80, h: 28 }, side: "left" },
    { index: 3, bounds: { x: -280, y: 60, w: 80, h: 28 }, side: "left" },
  ];
  assert.equal(pickSiblingIndex(splitSlots, { x: -240, y: 58 }, false), 3);
  assert.equal(pickSiblingIndex(splitSlots, { x: 240, y: 15 }, false), 0);
});

test("pickCrossTarget：同父容差、深层间隙防误升与跨分支进出迟滞", () => {
  const sibUnion = unionBounds([
    { x: 100, y: 100, w: 80, h: 28 },
    { x: 100, y: 140, w: 80, h: 28 },
  ])!;
  const cands: CrossCandidate<string>[] = [
    { node: "cousin-down", box: { x: 100, y: 180, w: 80, h: 28 }, ok: true },
    { node: "cousin-far", box: { x: 100, y: 240, w: 80, h: 28 }, ok: true },
    { node: "blocked", box: { x: 220, y: 140, w: 80, h: 28 }, ok: false },
  ];
  const baseOpts = { inCross: false, currentCross: null, gapMain: 40, zoom: 0.8 };

  // 选框下沿 +4px / 上沿 -4px 绝不误升跨分支
  assert.equal(pickCrossTarget(cands, sibUnion, { x: 140, y: 172 }, false, baseOpts), null);
  assert.equal(pickCrossTarget(cands, sibUnion, { x: 140, y: 96 }, false, baseOpts), null);
  // 深层分支 12px 间隙轻动 2px 绝不误升跨分支
  assert.equal(pickCrossTarget(cands, sibUnion, { x: 140, y: 174 }, false, { ...baseOpts, gapMain: 12 }), null);
  assert.ok(SUMMARY_CROSS_KEEP_PAD >= 12);

  // 明确落入其他分支节点矩形内部命中
  assert.equal(pickCrossTarget(cands, sibUnion, { x: 140, y: 190 }, false, baseOpts), "cousin-down");
  // 不可做跨分支的目标节点返回 null
  assert.equal(pickCrossTarget(cands, sibUnion, { x: 250, y: 150 }, false, baseOpts), null);
  // 已进入跨分支后经过间隙保持黏性，不闪烁退回
  assert.equal(
    pickCrossTarget(cands, sibUnion, { x: 140, y: 222 }, false, { inCross: true, currentCross: "cousin-down", gapMain: 40, zoom: 1 }),
    "cousin-down",
  );
  // 回到同父兄弟带内（+SUMMARY_FRAME_PAD）退出跨分支
  assert.equal(
    pickCrossTarget(cands, sibUnion, { x: 140, y: 170 }, false, { inCross: true, currentCross: "cousin-down", gapMain: 40, zoom: 1 }),
    null,
  );
});

test("liveRangeRect：实时拉伸夹紧、反转与横向模式", () => {
  const snapped: Bounds = { x: 96, y: 96, w: 88, h: 76 };
  const fixed: Bounds = { x: 100, y: 100, w: 80, h: 28 };
  const limit: Bounds = { x: 100, y: 40, w: 80, h: 200 };

  // 向下连续拉伸
  const mid = liveRangeRect(snapped, fixed, limit, { x: 140, y: 190 }, false, SUMMARY_FRAME_PAD);
  assert.equal(mid.activeEdge, "max");
  assert.equal(mid.rect.y, 96);
  assert.equal(mid.rect.y + mid.rect.h, 190);
  assert.equal(mid.handleCoord, 190);

  // 超出合法区间下界时夹紧
  const clamped = liveRangeRect(snapped, fixed, limit, { x: 140, y: 400 }, false, SUMMARY_FRAME_PAD);
  assert.equal(clamped.rect.y + clamped.rect.h, 244);

  // 越过固定兄弟上沿发生反转
  const flipped = liveRangeRect(snapped, fixed, limit, { x: 140, y: 60 }, false, SUMMARY_FRAME_PAD);
  assert.equal(flipped.activeEdge, "min");
  assert.equal(flipped.rect.y, 60);
  assert.equal(flipped.rect.y + flipped.rect.h, 132);

  // 横向模式
  const hLive = liveRangeRect({ x: 96, y: 80, w: 88, h: 12 }, { x: 100, y: 20, w: 50, h: 28 }, { x: 20, y: 20, w: 220, h: 28 }, { x: 210, y: 86 }, true, SUMMARY_FRAME_PAD);
  assert.equal(hLive.activeEdge, "max");
  assert.equal(hLive.rect.x, 96);
  assert.equal(hLive.rect.x + hLive.rect.w, 210);
});
