/** 看大图的大小、缩放、拖动范围（#63 的后续：细长的图片看不清） */
import assert from "node:assert/strict";
import test from "node:test";
import { parseHTML } from "linkedom";
import { clampView, fitScale, fitView, initialView, openImageViewer, toBoxPoint, toggleView, turnedSize, wheelFactor, zoomView, type ViewSize } from "../../src/image-viewer";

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

/** 转了 turns 个 90° 以后的大小 */
const R = (iw: number, ih: number, turns: number, vw = 1496, vh = 842): ViewSize => ({ ...turnedSize(iw, ih, turns), vw, vh });

test("旋转：90°、270° 宽高对调，180°、转满一圈不变", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => Object.values(turnedSize(1600, 900, n)).join("×")), ["1600×900", "900×1600", "1600×900", "900×1600", "1600×900"]);
});

test("旋转后完整显示：按转过的宽高算，居中", () => {
  const s = R(1600, 900, 1);
  const v = fitView(s);
  near(v.k, (842 * 0.92) / 1600, 1e-9);
  near(v.x, (1496 - 900 * v.k) / 2);
  near(v.y, 842 * 0.04);
  // 手机上横图转过来：比原来大
  assert.ok(fitScale(R(1600, 900, 1, 390, 844)) > fitScale(R(1600, 900, 0, 390, 844)) * 1.7);
  // 特别长、特别宽的转过来也是整张看得见
  for (const t of [R(4000, 300, 1), R(300, 3000, 1)]) {
    const f = fitView(t);
    assert.ok(t.iw * f.k <= t.vw * 0.92 + 0.5 && t.ih * f.k <= t.vh * 0.92 + 0.5);
  }
});

test("旋转后缩放、拖动、双击：都按转过的宽高", () => {
  const s = R(1600, 900, 1);
  const z = toggleView(fitView(s), s, 748, 421);
  near(z.k, 1, 1e-9);
  near(z.x, (1496 - 900) / 2);
  near(clampView({ ...z, y: 9999 }, s).y, 842 * 0.04);
  near(clampView({ ...z, y: -9999 }, s).y, 842 * 0.96 - 1600);
  const b = zoomView(z, s, 1.5, 800, 300);
  near((300 - z.y) / z.k, (300 - b.y) / b.k);
  near(toggleView(z, s, 748, 421).k, fitScale(s), 1e-9);
});

test("底部有按钮（手机上的箭头）：图片让开，放得下的还在窗口正中", () => {
  const foot = 98;
  const phone = (iw: number, ih: number): ViewSize => ({ iw, ih, vw: 390, vh: 844, foot });
  // 横图、一般的竖图碰不到按钮：和没有按钮时一样
  for (const [w, h] of [[1600, 900], [900, 1200]]) assert.deepEqual(initialView(phone(w, h)), initialView(S(w, h, 390, 844)));
  // 整屏高的截图：缩到按钮上面
  const tall = phone(1080, 2340);
  const v = initialView(tall);
  near(v.y, 844 * 0.04);
  near(v.y + 2340 * v.k, 844 - foot);
  near(v.x, (390 - 1080 * v.k) / 2);
  // 放得下、但居中会碰到按钮的：往上挪一点
  const mid = phone(400, 720);
  const m = fitView(mid);
  assert.ok(m.y >= 844 * 0.04 - 0.5 && m.y + 720 * m.k <= 844 - foot + 0.5);
  // 放大以后拖到底：底边停在按钮上面
  const z = zoomView(v, tall, 3, 195, 400);
  near(clampView({ ...z, y: -99999 }, tall).y + 2340 * z.k, 844 - foot);
});

test("容器有顶部偏移（--overlay-top）时，toBoxPoint 把视口坐标转成容器坐标", () => {
  const rect = { left: 0, top: 30 };
  const s = S(1600, 2400, 1280, 770);
  const v = zoomView(fitView(s), s, 2.5, 640, 385);
  const local = toBoxPoint(640, 200, rect);
  assert.deepEqual(local, { x: 640, y: 170 });
  const z = zoomView(v, s, 1.5, local.x, local.y);
  near((local.y - v.y) / v.k, (local.y - z.y) / z.k, 1e-4);
  const big = S(600, 2400, 1280, 770);
  const f = fitView(big);
  const t = toggleView(f, big, local.x, local.y);
  near((local.y - f.y) / f.k, (local.y - t.y) / t.k, 1e-4);
});

function setupViewerDom(nw: number, nh: number, boxTop = 30, boxH = 770) {
  const { document, window: win } = parseHTML("<html><body><img src='test.png' alt='test'></body></html>");
  const img = document.querySelector("img")!;
  let clock = 1000;
  Object.defineProperty(win, "performance", { configurable: true, value: { now: () => clock } });
  Object.defineProperty(win, "innerWidth", { configurable: true, value: 1280 });
  Object.defineProperty(win, "innerHeight", { configurable: true, value: boxTop + boxH });
  let capturedOnAppend: { covers?: string; swipe?: string } | null = null;
  const origAppend = document.body.appendChild.bind(document.body);
  document.body.appendChild = ((node: Node) => {
    const el = node as HTMLElement;
    if (el?.dataset) capturedOnAppend = { covers: el.dataset.coversNativeChrome, swipe: el.dataset.ignoreSwipe };
    const ret = origAppend(node);
    if (el?.className === "test-lightbox") {
      Object.defineProperty(el, "clientWidth", { configurable: true, value: 1280 });
      Object.defineProperty(el, "clientHeight", { configurable: true, value: boxH });
      el.getBoundingClientRect = () => ({ left: 0, top: boxTop, right: 1280, bottom: boxTop + boxH, width: 1280, height: boxH, x: 0, y: boxTop, toJSON: () => ({}) }) as DOMRect;
      (el as unknown as { setPointerCapture: (id: number) => void }).setPointerCapture = () => {};
      const origElAppend = el.appendChild.bind(el);
      el.appendChild = ((child: Node) => {
        const c = child as HTMLImageElement;
        if (c?.tagName === "IMG") {
          Object.defineProperty(c, "naturalWidth", { configurable: true, value: nw });
          Object.defineProperty(c, "naturalHeight", { configurable: true, value: nh });
          Object.defineProperty(c, "complete", { configurable: true, value: true });
          c.getBoundingClientRect = () => {
            const x = parseFloat(el.style.getPropertyValue("--iv-x") || "0");
            const y = parseFloat(el.style.getPropertyValue("--iv-y") || "0");
            const w = parseFloat(el.style.getPropertyValue("--iv-w") || "0");
            const h = parseFloat(el.style.getPropertyValue("--iv-h") || "0");
            return { left: x, top: y + boxTop, right: x + w, bottom: y + boxTop + h, width: w, height: h, x, y: y + boxTop, toJSON: () => ({}) } as DOMRect;
          };
        }
        return origElAppend(child);
      }) as typeof el.appendChild;
    }
    return ret;
  }) as typeof document.body.appendChild;

  const viewer = openImageViewer(img, "test-lightbox", { close: "关闭", rotate: "旋转" });
  const box = viewer.el;
  const read = () => ({
    x: parseFloat(box.style.getPropertyValue("--iv-x")),
    y: parseFloat(box.style.getPropertyValue("--iv-y")),
    w: parseFloat(box.style.getPropertyValue("--iv-w")),
    h: parseFloat(box.style.getPropertyValue("--iv-h")),
  });
  const advance = (ms: number) => {
    clock += ms;
  };
  const dispatch = (type: string, init: Record<string, unknown>) => {
    const ev = new win.Event(type, { bubbles: true, cancelable: true });
    Object.assign(ev, init);
    box.dispatchEvent(ev);
  };
  return { box, viewer, read, advance, dispatch, getCapturedOnAppend: () => capturedOnAppend };
}

test("插入 body 之前已设置 coversNativeChrome 与 ignoreSwipe", () => {
  const { viewer, getCapturedOnAppend } = setupViewerDom(1200, 800, 0, 800);
  assert.deepEqual(getCapturedOnAppend(), { covers: "true", swipe: "true" });
  viewer.close();
});

test("box.top = 30 时，滚轮缩放、双击切换、双指捏合都按容器内部坐标锚定（无 30px 偏移）", () => {
  // 1) 滚轮缩放
  {
    const { viewer, read, dispatch } = setupViewerDom(1600, 2400, 30, 770);
    // 先放大到超出容器，避免被 clampView 掩盖偏移
    for (let i = 0; i < 6; i++) dispatch("wheel", { deltaY: -100, deltaMode: 0, ctrlKey: false, clientX: 640, clientY: 415 });
    const before = read();
    const localY = 200 - 30;
    const relBefore = (localY - before.y) / before.h;
    dispatch("wheel", { deltaY: -100, deltaMode: 0, ctrlKey: false, clientX: 640, clientY: 200 });
    const after = read();
    const relAfter = (localY - after.y) / after.h;
    assert.ok(after.h > before.h * 1.15);
    near(relAfter, relBefore, 1e-4);
    viewer.close();
  }
  // 2) 双击切换（1600x2400 比例 1.5 < LONG_RATIO，打开时完整显示；双击放大到原始大小）
  {
    const { viewer, read, advance, dispatch } = setupViewerDom(1600, 2400, 30, 770);
    advance(500);
    const before = read();
    const localY = 200 - 30;
    const relBefore = (localY - before.y) / before.h;
    dispatch("click", { clientX: 640, clientY: 200, target: viewer.el });
    advance(100);
    dispatch("click", { clientX: 640, clientY: 200, target: viewer.el });
    const after = read();
    const relAfter = (localY - after.y) / after.h;
    near(after.w, 1600, 0.5);
    // 验证按 localY=170 计算而非 clientY=200（若误用 200，rel 偏移 ~0.03、位置偏移 >70px）
    near(relAfter, relBefore, 1e-4);
    viewer.close();
  }
  // 3) 双指捏合
  {
    const { viewer, read, dispatch } = setupViewerDom(1600, 2400, 30, 770);
    for (let i = 0; i < 6; i++) dispatch("wheel", { deltaY: -100, deltaMode: 0, ctrlKey: false, clientX: 640, clientY: 415 });
    const before = read();
    const localY = 200 - 30;
    const relBefore = (localY - before.y) / before.h;
    dispatch("pointerdown", { button: 0, isPrimary: true, pointerId: 1, clientX: 590, clientY: 200, target: viewer.el });
    dispatch("pointerdown", { button: 0, isPrimary: false, pointerId: 2, clientX: 690, clientY: 200, target: viewer.el });
    dispatch("pointermove", { pointerId: 1, clientX: 560, clientY: 200 });
    dispatch("pointermove", { pointerId: 2, clientX: 720, clientY: 200 });
    const after = read();
    const relAfter = (localY - after.y) / after.h;
    assert.ok(after.h > before.h * 1.4);
    near(relAfter, relBefore, 1e-4);
    viewer.close();
  }
});
