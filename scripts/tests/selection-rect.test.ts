import assert from "node:assert/strict";
import test from "node:test";
import { isValidRect, mergeValidRects, resolveSelectionRect, type RectBox } from "../../src/selection-rect";

const bounds: RectBox = { left: 1000, right: 1200, top: 300, bottom: 380 };

test("isValidRect：接受正常矩形和贴近 (0,0) 但高度正常的矩形，拒绝零高、非有限和越界异常", () => {
  assert.equal(isValidRect({ left: 1045, right: 1045, top: 310, bottom: 327 }, bounds), true);
  assert.equal(isValidRect({ left: 0, right: 20, top: 0, bottom: 17 }, null), true);
  assert.equal(isValidRect({ left: 0, right: 0, top: 0, bottom: 0 }, bounds), false);
  assert.equal(isValidRect({ left: 1050, right: 1080, top: 310, bottom: 310.4 }, bounds), false);
  assert.equal(isValidRect({ left: 1080, right: 1050, top: 310, bottom: 327 }, bounds), false);
  assert.equal(isValidRect({ left: Number.NaN, right: 1080, top: 310, bottom: 327 }, bounds), false);
  assert.equal(isValidRect({ left: 1050, right: Number.POSITIVE_INFINITY, top: 310, bottom: 327 }, bounds), false);
  // 允许略微外溢（斜体/缩放），拦截明显飘到编辑区外的异常坐标
  assert.equal(isValidRect({ left: 990, right: 995, top: 295, bottom: 312 }, bounds), true);
  assert.equal(isValidRect({ left: 0, right: 10, top: 0, bottom: 17 }, bounds), false);
  assert.equal(isValidRect(null, bounds), false);
});

test("mergeValidRects：跳过无效矩形并计算有效包围盒", () => {
  assert.deepEqual(
    mergeValidRects(
      [
        { left: 0, right: 0, top: 0, bottom: 0 },
        { left: 1074, right: 1088, top: 310, bottom: 327 },
        { left: 1088, right: 1110, top: 310, bottom: 327 },
      ],
      bounds,
    ),
    { left: 1074, right: 1110, top: 310, bottom: 327, width: 36 },
  );
  assert.equal(mergeValidRects([{ left: 0, right: 0, top: 0, bottom: 0 }, null], bounds), null);
});

test("resolveSelectionRect：正常起止坐标直接合并", () => {
  const res = resolveSelectionRect({
    from: 2,
    to: 6,
    docText: "我是测试红字",
    bounds,
    coordsAtPos: (pos) => (pos === 2 ? { left: 1074, right: 1074, top: 310, bottom: 327 } : { left: 1131, right: 1131, top: 310, bottom: 327 }),
  });
  assert.deepEqual(res, { left: 1074, right: 1131, top: 310, bottom: 327, width: 57 });
});

test("resolveSelectionRect：起点返回零矩形时不会被拉到 (0,0)，优先用 domRects，其次对侧有效坐标", () => {
  const zero: RectBox = { left: 0, right: 0, top: 0, bottom: 0 };
  const end: RectBox = { left: 1102, right: 1102, top: 310, bottom: 327 };
  const withDom = resolveSelectionRect({
    from: 2,
    to: 32,
    docText: '我是<span style="color:#e03e3e">测试</span>',
    bounds,
    coordsAtPos: (pos) => (pos === 2 ? zero : end),
    domRects: () => [
      { left: 1074, right: 1074, top: 310, bottom: 327 },
      { left: 1074, right: 1102, top: 310, bottom: 327 },
    ],
  });
  assert.deepEqual(withDom, { left: 1074, right: 1102, top: 310, bottom: 327, width: 28 });

  const withoutDom = resolveSelectionRect({
    from: 2,
    to: 32,
    docText: '我是<span style="color:#e03e3e">测试</span>',
    bounds,
    coordsAtPos: (pos) => (pos === 2 ? zero : end),
    domRects: () => [],
  });
  assert.deepEqual(withoutDom, { left: 1102, right: 1102, top: 310, bottom: 327, width: 0 });
});

test("resolveSelectionRect：终点返回 null 时回退到 domRects 或有效起点", () => {
  const start: RectBox = { left: 1045, right: 1045, top: 310, bottom: 327 };
  const withDom = resolveSelectionRect({
    from: 0,
    to: 10,
    docText: "0123456789",
    bounds,
    coordsAtPos: (pos) => (pos === 0 ? start : null),
    domRects: () => [{ left: 1045, right: 1131, top: 310, bottom: 327 }],
  });
  assert.deepEqual(withDom, { left: 1045, right: 1131, top: 310, bottom: 327, width: 86 });

  const fallbackStart = resolveSelectionRect({
    from: 0,
    to: 10,
    docText: "0123456789",
    bounds,
    coordsAtPos: (pos) => (pos === 0 ? start : null),
    domRects: () => [],
  });
  assert.deepEqual(fallbackStart, { left: 1045, right: 1045, top: 310, bottom: 327, width: 0 });
});

test("resolveSelectionRect：跨行选区首尾紧贴换行符时跳过换行拿到有效坐标", () => {
  const docText = "甲\n\n乙丙";
  const res = resolveSelectionRect({
    from: 1,
    to: 4,
    docText,
    bounds,
    coordsAtPos: (pos, side) => {
      if (pos === 3 && side === 1) return { left: 1045, right: 1045, top: 330, bottom: 347 };
      if (pos === 4 && side === -1) return { left: 1060, right: 1060, top: 330, bottom: 347 };
      return { left: 0, right: 0, top: 0, bottom: 0 };
    },
  });
  assert.deepEqual(res, { left: 1045, right: 1060, top: 330, bottom: 347, width: 15 });

  const trailingNl = resolveSelectionRect({
    from: 3,
    to: 6,
    docText: "甲\n\n乙丙\n",
    bounds,
    coordsAtPos: (pos, side) => {
      if (pos === 3 && side === 1) return { left: 1045, right: 1045, top: 330, bottom: 347 };
      if (pos === 5 && side === -1) return { left: 1074, right: 1074, top: 330, bottom: 347 };
      return null;
    },
  });
  assert.deepEqual(trailingNl, { left: 1045, right: 1074, top: 330, bottom: 347, width: 29 });
});

test("resolveSelectionRect：空选区或全部坐标都无效时返回 null", () => {
  assert.equal(
    resolveSelectionRect({
      from: 5,
      to: 5,
      docText: "0123456789",
      bounds,
      coordsAtPos: () => ({ left: 1045, right: 1045, top: 310, bottom: 327 }),
    }),
    null,
  );
  assert.equal(
    resolveSelectionRect({
      from: 0,
      to: 4,
      docText: "0123",
      bounds,
      coordsAtPos: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
      domRects: () => [{ left: 0, right: 0, top: 0, bottom: 0 }],
    }),
    null,
  );
});
