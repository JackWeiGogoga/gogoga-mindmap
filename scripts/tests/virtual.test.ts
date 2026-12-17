/** 大图虚拟化的纯逻辑：建 DOM 的范围、什么时候重算、锚点、尺寸缓存、估算 */
import assert from "node:assert/strict";
import test from "node:test";
import { buildOrder, displayText, estimateSize, flightView, hashKey, needsRefresh, pickAnchor, selectWindow, SizeStore, worldRect, type Placed, type TierMetrics } from "../../src/virtual-core";

const view = { tx: 0, ty: 0, k: 1, w: 1000, h: 800 };
/** 一列节点：每个 100×30，竖着排，间隔 40 */
const column = (n: number): Placed[] => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, x: 100, y: i * 40, w: 100, h: 30 }));

test("视口矩形：每边加 margin 屏，缩放按世界坐标换算", () => {
  assert.deepEqual(worldRect(view, 0), { x: 0, y: 0, w: 1000, h: 800 });
  assert.deepEqual(worldRect({ ...view, k: 0.5, tx: 100 }, 0.5), { x: -1200, y: -800, w: 4000, h: 3200 });
});

test("建 DOM 的范围：视口加上下各 0.75 屏，钉住的不管在哪都留", () => {
  const { ids } = selectWindow(column(200), view, ["n199"]);
  // 视口 0~800 加余量到 -600~1400：y < 1400 的节点（0..34）
  assert.ok(ids.has("n0") && ids.has("n34"));
  assert.ok(!ids.has("n36"));
  assert.ok(ids.has("n199"));
});

test("节点太多（缩得很小）：收成屏幕附近，屏幕上看得见的一个不少", () => {
  const many = column(5000);
  const small = { ...view, k: 0.05 };
  const { ids } = selectWindow(many, small, [], 1500);
  const screen = worldRect(small, 0);
  for (const p of many) if (p.y < screen.y + screen.h && p.y + p.h > screen.y) assert.ok(ids.has(p.id), p.id);
  assert.ok(ids.size < 5000);
});

test("视口还在已建范围里不重算，出了边才重算", () => {
  const { covered } = selectWindow(column(10), view, []);
  assert.equal(needsRefresh(covered, view), false);
  assert.equal(needsRefresh(covered, { ...view, ty: -400 }), false);
  assert.equal(needsRefresh(covered, { ...view, ty: -700 }), true);
  assert.equal(needsRefresh(null, view), true);
});

test("节点太多收掉余量以后：刚建好、挪一点点都不重算，边上快露出没建的地方之前才重算", () => {
  const { ids, covered, refresh } = selectWindow(column(5000), { ...view, k: 0.05 }, [], 100);
  assert.ok(ids.size < 5000);
  const at = (ty: number) => needsRefresh(covered, { ...view, k: 0.05, ty }, refresh);
  // 以前按 0.15 屏判断、只建了 0.1 屏：原地不动也算出界，平移每一帧都重算一遍
  assert.equal(at(0), false);
  assert.equal(at(-10), false);
  assert.equal(at(10), false);
  // 建了 0.1 屏（80 像素）：露白之前就要重算
  assert.equal(at(-70), true);
  assert.equal(at(70), true);
});

test("镜头飞行：一个视口框住起点和终点两个画面，路上不用再补建", () => {
  const from = { tx: 0, ty: 0, k: 0.2, w: 400, h: 800 };
  const to = { tx: -200, ty: -6000, k: 1.6, w: 400, h: 800 };
  const f = flightView(from, to);
  const all = worldRect(f, 0);
  const has = (r: { x: number; y: number; w: number; h: number }) => r.x >= all.x - 1e-6 && r.y >= all.y - 1e-6 && r.x + r.w <= all.x + all.w + 1e-6 && r.y + r.h <= all.y + all.h + 1e-6;
  assert.ok(has(worldRect(from, 0)) && has(worldRect(to, 0)));
  // 路上的画面（按演示的插值）也在建好的范围里（不用补建）
  const { covered } = selectWindow(column(1), f, []);
  for (let i = 1; i < 10; i++) {
    const e = i / 10;
    const k = from.k * Math.pow(to.k / from.k, e);
    const wx = (200 - from.tx) / from.k + ((200 - to.tx) / to.k - (200 - from.tx) / from.k) * e;
    const wy = (400 - from.ty) / from.k + ((400 - to.ty) / to.k - (400 - from.ty) / from.k) * e;
    assert.equal(needsRefresh(covered, { ...from, k, tx: 200 - wx * k, ty: 400 - wy * k }), false, String(e));
  }
});

test("锚点：选中的在屏幕上就是它，否则屏幕上离中心最近的", () => {
  const placed = new Map(column(40).map((p) => [p.id, p]));
  assert.equal(pickAnchor(placed, placed.keys(), "n3", view), "n3");
  // 选中的不在屏幕上：中心 y=400 附近是 n10（y 400~430）
  assert.equal(pickAnchor(placed, placed.keys(), "n39", view), "n10");
  assert.equal(pickAnchor(placed, [], null, view), null);
});

test("尺寸缓存：真实的不被估算盖掉；读进来的算真实，dropStored 丢掉", () => {
  const s = new SizeStore();
  s.setEstimate("a", { w: 10, h: 10 });
  assert.equal(s.get("a")?.real, false);
  assert.equal(s.setReal("a", { w: 20, h: 10 }), true);
  s.setEstimate("a", { w: 5, h: 5 });
  assert.deepEqual(s.get("a"), { w: 20, h: 10, real: true, stored: false });
  assert.equal(s.setReal("a", { w: 20, h: 10 }), false);
  s.load({ b: [30, 40] });
  assert.equal(s.get("b")?.stored, true);
  assert.deepEqual(s.dump(["a", "b", "c"]), { a: [20, 10], b: [30, 40] });
  s.dropStored();
  assert.equal(s.get("b"), undefined);
  assert.ok(s.get("a"));
});

test("hashKey：同样的输入同样的 key，不同的输入不同", () => {
  assert.equal(hashKey("节点文字\u0001f"), hashKey("节点文字\u0001f"));
  assert.notEqual(hashKey("a"), hashKey("b"));
  assert.ok(hashKey("x".repeat(1000)).length < 20);
});

test("显示文字：去掉 Markdown 记号，链接留显示文字，公式折算宽度", () => {
  assert.equal(displayText("**加粗** [[页面|别名]] [网](http://x)").text, "加粗 别名 网");
  const m = displayText("面积 $x^2$");
  assert.equal(m.text, "面积 ");
  assert.ok(m.mathEm > 0);
});

test("估算：按最大宽度折行", () => {
  const m: TierMetrics = { font: "", lineH: 20, padX: 20, padY: 10, maxW: 220, minW: 0, minH: 0, px: 14 };
  const measure = (s: string) => s.length * 10;
  assert.deepEqual(estimateSize("一二三", m, measure), { w: 50, h: 30 });
  // 50 个字 500px，可用 200 → 3 行，宽度顶到最大
  assert.deepEqual(estimateSize("字".repeat(50), m, measure), { w: 220, h: 70 });
  assert.deepEqual(estimateSize("一\n二", m, measure), { w: 30, h: 50 });
});

test("平移中分批补建：屏幕上的这一批全要，屏幕外的由近到远、最多补到上限", () => {
  const list = column(40); // 屏幕高 800：n0..n19 在屏幕上
  const placed = new Map(list.map((p) => [p.id, p]));
  const ids = list.map((p) => p.id).reverse();
  const few = buildOrder(ids, placed, view, 5);
  assert.equal(few.length, 20);
  for (let i = 0; i < 20; i++) assert.ok(few.includes(`n${i}`), `n${i}`);
  assert.deepEqual(buildOrder(ids, placed, view, 23).slice(20), ["n20", "n21", "n22"]);
  assert.equal(buildOrder(ids, placed, view, 100).length, 40);
});
