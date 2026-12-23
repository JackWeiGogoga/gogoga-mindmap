import assert from "node:assert/strict";
import { test } from "node:test";
import { computeCardEditorFit, isCardOverflowing, nextUserScrolled } from "../../src/card-editor-fit";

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
