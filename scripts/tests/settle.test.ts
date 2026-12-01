import assert from "node:assert/strict";
import test from "node:test";
import { SETTLE_STEP, settleWatch } from "../../src/settle";

/** at(毫秒) 是那一刻的位置；返回停下来的时间和那时的位置 */
function run(at: (ms: number) => number): { ms: number; value: number } {
  const done = settleWatch(at(0));
  for (let ms = SETTLE_STEP; ms <= 10000; ms += SETTLE_STEP) if (done(at(ms))) return { ms, value: at(ms) };
  assert.fail("没有停");
}
const slide = (from: number, to: number, start: number, dur: number) => (ms: number) => from + (to - from) * Math.max(0, Math.min(1, (ms - start) / dur));

test("导航栏滑进来：等它滑到位再停（实测 0.4 秒内从 50 到 74）", () => {
  for (const [start, dur] of [[0, 400], [0, 250], [200, 300], [300, 300], [0, 1500], [100, 2000]]) {
    const r = run(slide(50, 74, start, dur));
    assert.equal(r.value, 74, `${start} ${dur}`);
    assert.ok(r.ms >= start + dur && r.ms <= start + dur + 700, JSON.stringify([start, dur, r]));
  }
});

test("一直没动：0.6 秒就停；缓动的尾巴不到半个像素也算停", () => {
  assert.equal(run(() => 74).ms, 600);
  const r = run((ms) => 74 - 24 * Math.exp(-ms / 120));
  assert.ok(Math.abs(r.value - 74) < 0.5 && r.ms <= 1200, JSON.stringify(r));
});

test("导航栏收起（滑出去）也一样", () => {
  assert.equal(run(slide(74, 0, 0, 400)).value, 0);
});

test("一直在动：最多等 3 秒", () => {
  assert.equal(run((ms) => ms).ms, 3000);
});
