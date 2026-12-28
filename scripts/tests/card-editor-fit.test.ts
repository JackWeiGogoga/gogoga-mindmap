import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { computeCardEditorFit, computePopoverResize, isCardOverflowing, nextUserScrolled } from "../../src/card-editor-fit";

test("isCardOverflowing：区分短卡片、溢出卡片与已滚到底部的长卡片", () => {
  assert.equal(isCardOverflowing({ hasOverflowClass: false, scrollHeight: 72, clientHeight: 72, scrollTop: 0 }), false);
  assert.equal(isCardOverflowing({ hasOverflowClass: false, scrollHeight: 73, clientHeight: 72, scrollTop: 0 }), false);
  assert.equal(isCardOverflowing({ hasOverflowClass: true, scrollHeight: 240, clientHeight: 240, scrollTop: 0 }), true);
  assert.equal(isCardOverflowing({ hasOverflowClass: false, scrollHeight: 400, clientHeight: 240, scrollTop: 160 }), true);
});

test("computeCardEditorFit：初开长到内容高度，CM6 自动滚动后继续长高并复位 scrollTop", () => {
  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 72,
      scrollers: [{ clientHeight: 52, scrollHeight: 58, scrollTop: 0 }],
      userScrolled: false,
    }),
    { height: 78, resetScroll: false },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 78,
      scrollers: [{ clientHeight: 58, scrollHeight: 78, scrollTop: 20 }],
      userScrolled: false,
    }),
    { height: 98, resetScroll: true },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 98,
      scrollers: [{ clientHeight: 78, scrollHeight: 155, scrollTop: 20 }],
      userScrolled: false,
    }),
    { height: 175, resetScroll: true },
  );
});

test("computeCardEditorFit：删字不缩、到上限保留滚动、用户主动滚动后不跳", () => {
  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 175,
      scrollers: [{ clientHeight: 155, scrollHeight: 97, scrollTop: 0 }],
      userScrolled: false,
    }),
    { height: null, resetScroll: false },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374.4,
      currentH: 175,
      scrollers: [{ clientHeight: 155, scrollHeight: 480, scrollTop: 40 }],
      userScrolled: false,
    }),
    { height: 374, resetScroll: false },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 374,
      scrollers: [{ clientHeight: 354, scrollHeight: 480, scrollTop: 40 }],
      userScrolled: false,
    }),
    { height: null, resetScroll: false },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 120,
      scrollers: [{ clientHeight: 100, scrollHeight: 200, scrollTop: 30 }],
      userScrolled: true,
    }),
    { height: null, resetScroll: false },
  );
});

test("computeCardEditorFit：双滚动容器取更大需求，尊重 minH，且回到顶部后恢复自动长高", () => {
  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 120,
      scrollers: [
        { clientHeight: 100, scrollHeight: 100, scrollTop: 0 },
        { clientHeight: 100, scrollHeight: 140, scrollTop: 12 },
      ],
      userScrolled: false,
    }),
    { height: 160, resetScroll: true },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 120,
      maxH: 374,
      currentH: 90,
      scrollers: [{ clientHeight: 70, scrollHeight: 60, scrollTop: 0 }],
      userScrolled: false,
    }),
    { height: 120, resetScroll: false },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 119.4,
      currentH: 120,
      scrollers: [{ clientHeight: 100, scrollHeight: 160, scrollTop: 0 }],
      userScrolled: false,
    }),
    { height: null, resetScroll: false },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 120,
      scrollers: [{ clientHeight: 100, scrollHeight: 200, scrollTop: 0 }],
      userScrolled: true,
    }),
    { height: 220, resetScroll: false },
  );

  assert.deepEqual(
    computeCardEditorFit({
      minH: 72,
      maxH: 374,
      currentH: 120,
      scrollers: [],
      userScrolled: false,
    }),
    { height: null, resetScroll: false },
  );
});

test("nextUserScrolled：区分程序滚动与用户输入，无滚动空间时解锁", () => {
  assert.equal(nextUserScrolled(false, 20, false), false);
  assert.equal(nextUserScrolled(false, 20, true), true);
  assert.equal(nextUserScrolled(true, 20, false), true);
  assert.equal(nextUserScrolled(true, 0, false), false);
  assert.equal(nextUserScrolled(true, 0, true), false);
});

test("computePopoverResize：按缩放换算 delta、支持缩到初始高度以下并做好边界与最小宽高夹紧", () => {
  // scale = 1 放大与缩小
  assert.deepEqual(
    computePopoverResize({ startW: 349, startH: 213, deltaX: 80, deltaY: 80, scale: 1, left: 80, top: 80, hostW: 1200, hostH: 800 }),
    { width: 429, height: 293 },
  );
  assert.deepEqual(
    computePopoverResize({ startW: 429, startH: 213, deltaX: -40, deltaY: -125, scale: 1, left: 80, top: 80, hostW: 1200, hostH: 800 }),
    { width: 389, height: 88 },
  );

  // scale < 1 (0.6) 与 scale > 1 (1.5)
  assert.deepEqual(
    computePopoverResize({ startW: 349, startH: 133, deltaX: 90, deltaY: 80, scale: 0.6, left: 80, top: 80, hostW: 1200, hostH: 800 }),
    { width: 499, height: 266 },
  );
  assert.deepEqual(
    computePopoverResize({ startW: 349, startH: 133, deltaX: -60, deltaY: -75, scale: 1.5, left: 80, top: 80, hostW: 1200, hostH: 800 }),
    { width: 309, height: 83 },
  );

  // 最小宽高夹紧
  assert.deepEqual(
    computePopoverResize({ startW: 300, startH: 120, deltaX: -500, deltaY: -500, scale: 1, left: 80, top: 80, hostW: 1200, hostH: 800 }),
    { width: 160, height: 48 },
  );

  // 画布右/底边及状态栏遮挡夹紧（scale = 1 与 0.6 / 1.5）
  assert.deepEqual(
    computePopoverResize({ startW: 300, startH: 150, deltaX: 500, deltaY: 500, scale: 1, left: 200, top: 100, hostW: 600, hostH: 400, bottomCover: 24 }),
    { width: 392, height: 268 },
  );
  assert.deepEqual(
    computePopoverResize({ startW: 300, startH: 150, deltaX: 600, deltaY: 600, scale: 0.6, left: 100, top: 100, hostW: 400, hostH: 300 }),
    { width: 487, height: 320 },
  );
  assert.deepEqual(
    computePopoverResize({ startW: 300, startH: 150, deltaX: 600, deltaY: 600, scale: 1.5, left: 100, top: 100, hostW: 700, hostH: 500 }),
    { width: 395, height: 261 },
  );

  // 非法缩放值回退到 1
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(
      computePopoverResize({ startW: 300, startH: 150, deltaX: 40, deltaY: -20, scale: bad, left: 80, top: 80, hostW: 1200, hostH: 800 }),
      { width: 340, height: 130 },
    );
  }
});

test("styles.css：自定义编辑态调整尺寸手柄禁原生 resize 并支持触屏拖拽", () => {
  const css = readFileSync("styles.css", "utf8");
  assert.match(css, /\.mm-popover\.has-resize-handle\s*\{[^}]*resize:\s*none;/s);
  const handle = css.match(/\.mm-popover-resize\s*\{([^}]*)\}/s);
  assert.ok(handle);
  assert.match(handle[1], /cursor:\s*nwse-resize;/);
  assert.match(handle[1], /touch-action:\s*none;/);
  assert.equal(/border-bottom-right-radius\s*:/.test(handle[1]), false, "圆角由外层 overflow: hidden 裁剪，避免缩放时右下角出现命中死区");
});
