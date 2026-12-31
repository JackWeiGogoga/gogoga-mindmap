import assert from "node:assert/strict";
import test from "node:test";
import { adjustClickPoint, normalizeEditCaret, resolveInitialEditCaret, resolveSwallowSecondTap } from "../../src/edit-caret";

test("normalizeEditCaret：保留合法值，异常或缺失值退回 select", () => {
  assert.equal(normalizeEditCaret("select"), "select");
  assert.equal(normalizeEditCaret("end"), "end");
  assert.equal(normalizeEditCaret("start"), "start");
  assert.equal(normalizeEditCaret("click"), "click");
  assert.equal(normalizeEditCaret(undefined), "select");
  assert.equal(normalizeEditCaret(null), "select");
  assert.equal(normalizeEditCaret(""), "select");
  assert.equal(normalizeEditCaret("home"), "select");
  assert.equal(normalizeEditCaret(true), "select");
  assert.equal(normalizeEditCaret(123), "select");
});

test("resolveInitialEditCaret：四种设置值（有坐标 / 无坐标）", () => {
  const pt = { x: 120, y: 48 };
  assert.deepEqual(resolveInitialEditCaret({ mode: "select" }), { kind: "select" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "select", point: pt }), { kind: "select" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "end" }), { kind: "end" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "end", point: pt }), { kind: "end" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "start" }), { kind: "start" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "start", point: pt }), { kind: "start" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "click", point: pt }), { kind: "point", point: pt });
  assert.deepEqual(resolveInitialEditCaret({ mode: "click" }), { kind: "end" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "click", point: null }), { kind: "end" });
});

test("resolveInitialEditCaret：显式 caret 与新建默认名优先规则", () => {
  const pt = { x: 80, y: 24 };
  assert.deepEqual(resolveInitialEditCaret({ mode: "start", explicit: "end" }), { kind: "end" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "end", explicit: "start" }), { kind: "start" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "select", explicit: "point", point: pt }), { kind: "point", point: pt });
  assert.deepEqual(resolveInitialEditCaret({ mode: "select", explicit: "point" }), { kind: "end" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "start", selectDefault: true }), { kind: "select" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "end", selectDefault: true }), { kind: "select" });
  assert.deepEqual(resolveInitialEditCaret({ mode: "click", selectDefault: true, point: pt }), { kind: "select" });
  // 显式 caret 高于 selectDefault
  assert.deepEqual(resolveInitialEditCaret({ mode: "select", explicit: "end", selectDefault: true }), { kind: "end" });
});

test("resolveSwallowSecondTap：四种模式的处理方式", () => {
  assert.equal(resolveSwallowSecondTap("select"), "select");
  assert.equal(resolveSwallowSecondTap("end"), "end");
  assert.equal(resolveSwallowSecondTap("start"), "start");
  assert.equal(resolveSwallowSecondTap("click"), "keep");
});

test("adjustClickPoint：按前后起点偏移修正，缺失或非有限值保持原坐标", () => {
  const pt = { x: 200, y: 100 };
  assert.deepEqual(adjustClickPoint(pt, { left: 50, top: 20 }, { left: 38, top: 24 }), { x: 188, y: 104 });
  assert.deepEqual(adjustClickPoint(pt, { left: 50, top: 20 }, { left: 65, top: 15 }), { x: 215, y: 95 });
  assert.deepEqual(adjustClickPoint(pt, null, { left: 65, top: 15 }), pt);
  assert.deepEqual(adjustClickPoint(pt, { left: 50, top: 20 }, null), pt);
  assert.deepEqual(adjustClickPoint(pt, { left: Number.NaN, top: 20 }, { left: 65, top: 15 }), pt);
  assert.deepEqual(adjustClickPoint(pt, { left: 50, top: 20 }, { left: Number.POSITIVE_INFINITY, top: 15 }), pt);
});

test("resolveInitialEditCaret：标注和关联线文字入口约定（已有内容传坐标、无坐标入口与空内容退回）", () => {
  const pt = { x: 150, y: 72 };
  // 已有非空标注 / 关联线文字：双击传坐标，四种模式生效
  for (const [mode, hasPoint, want] of [
    ["select", true, { kind: "select" }],
    ["select", false, { kind: "select" }],
    ["end", true, { kind: "end" }],
    ["end", false, { kind: "end" }],
    ["start", true, { kind: "start" }],
    ["start", false, { kind: "start" }],
    ["click", true, { kind: "point", point: pt }],
    ["click", false, { kind: "end" }],
  ] as const) {
    const before = "已有内容";
    assert.deepEqual(resolveInitialEditCaret({ mode, point: before && hasPoint ? pt : undefined }), want, `${mode}/${hasPoint}`);
  }
  // 新建或空标注 / 空关联线文字：不传坐标（click 模式退回末尾）
  for (const mode of ["select", "end", "start", "click"] as const) {
    const before = "";
    const got = resolveInitialEditCaret({ mode, point: before ? pt : undefined });
    assert.deepEqual(got, { kind: mode === "click" ? "end" : mode }, `empty/${mode}`);
  }
});
