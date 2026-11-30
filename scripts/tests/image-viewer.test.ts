/** 看大图的大小、缩放、拖动范围（#63 的后续：细长的图片看不清） */
import assert from "node:assert/strict";
import test from "node:test";
import { clampView, fitScale, initialView, toggleView, wheelFactor, zoomView, type ViewSize } from "../../src/image-viewer";

const S = (iw: number, ih: number, vw = 1496, vh = 842): ViewSize => ({ iw, ih, vw, vh });
const near = (a: number, b: number, e = 0.5) => assert.ok(Math.abs(a - b) <= e, `${a} 不是 ${b}`);

test("普通图片：完整显示、居中，小图不放大", () => {
  for (const s of [S(1200, 800), S(200, 150), S(3000, 4000), S(1080, 2400), S(4000, 3000, 400, 800), S(600, 600)]) {
    const v = initialView(s);
    near(v.k, fitScale(s), 1e-9);
    assert.ok(v.k <= 1);
    near(v.x, (s.vw - s.iw * v.k) / 2);
    near(v.y, (s.vh - s.ih * v.k) / 2);
  }
});

test("细长的图：按原始大小，从顶部看起", () => {
  for (const s of [S(300, 3000), S(600, 8000)]) {
    const v = initialView(s);
    assert.equal(v.k, 1);
    near(v.x, (s.vw - s.iw) / 2);
    near(v.y, s.vh * 0.04);
  }
  // 比窗口还宽的长截图：宽度正好放下
  const wide = initialView(S(3000, 30000));
  near(wide.k * 3000, 1496 * 0.92);
  // 手机上：宽度放到屏幕宽
  near(initialView(S(1080, 9000, 400, 800)).k * 1080, 400 * 0.92);
});

test("很宽的图：高度看得清，从左边看起", () => {
  const v = initialView(S(4000, 300));
  assert.equal(v.k, 1);
  near(v.x, 1496 * 0.04);
  near(v.y, (842 - 300) / 2);
});

test("长条形但本来就看得清的：照旧完整显示", () => {
  for (const s of [S(1300, 100), S(60, 700)]) near(initialView(s).k, fitScale(s), 1e-9);
});

test("缩放：鼠标下面的那一点不动，有最小、最大", () => {
  const s = S(1200, 800);
  const v = initialView(s);
  const z = zoomView(v, s, 2, 700, 400);
  near((700 - v.x) / v.k, (700 - z.x) / z.k);
  near((400 - v.y) / v.k, (400 - z.y) / z.k);
  near(zoomView(v, s, 0.1, 0, 0).k, fitScale(s), 1e-9);
  near(zoomView(v, s, 1000, 0, 0).k, 8 * fitScale(s), 1e-9);
  assert.equal(zoomView(initialView(S(600, 8000)), S(600, 8000), 1000, 0, 0).k, 4);
});

test("拖动：拖不出空白，比窗口小的方向一直居中", () => {
  const s = S(600, 8000);
  const top = clampView({ k: 1, x: -999, y: 999 }, s);
  near(top.x, (1496 - 600) / 2);
  near(top.y, 842 * 0.04);
  near(clampView({ k: 1, x: 0, y: -99999 }, s).y, 842 * 0.96 - 8000);
  near(clampView({ k: 1, x: 0, y: -1234 }, s).y, -1234);
});

test("双击：大图在完整显示和原始大小之间切换，小图放大到 2 倍再还原", () => {
  const big = S(600, 8000);
  const v = initialView(big);
  const fit = toggleView(v, big, 700, 400);
  near(fit.k, fitScale(big), 1e-9);
  near(toggleView(fit, big, 748, 400).k, 1, 1e-9);
  const small = S(200, 150);
  const x2 = toggleView(initialView(small), small, 748, 421);
  near(x2.k, 2, 1e-9);
  near(toggleView(x2, small, 748, 421).k, 1, 1e-9);
  // 滚轮放大过一半的：先回到原始大小
  near(toggleView(zoomView(v, big, 2.3, 700, 400), big, 700, 400).k, 1, 1e-9);
});

test("滚轮：往上放大、往下缩小，鼠标一格约 1.2 倍；捏合灵敏一些", () => {
  near(wheelFactor(-100, 0, false), 1.2, 0.03);
  near(wheelFactor(-100, 0, false) * wheelFactor(100, 0, false), 1, 1e-9);
  near(wheelFactor(-3, 1, false), 1.2, 0.03);
  near(wheelFactor(-5000, 0, false), 1.2, 0.03);
  assert.ok(wheelFactor(-5, 0, true) > wheelFactor(-5, 0, false));
  near(wheelFactor(-120, 0, true), 1.2, 0.03);
});
