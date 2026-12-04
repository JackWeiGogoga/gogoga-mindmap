/** 公式缓存：同一段 tex 只渲染一次，每次交出的都是新克隆；超过上限丢最久没用的 */
import assert from "node:assert/strict";
import test from "node:test";
import { MathCache } from "../../src/math-cache";

class Fake {
  constructor(public tex: string, public copy = 0) {}
  cloneNode(): Fake {
    return new Fake(this.tex, this.copy + 1);
  }
}

test("同一段公式只渲染一次，拿到的是克隆", () => {
  const c = new MathCache<Fake>();
  let calls = 0;
  const render = (t: string) => (calls++, new Fake(t));
  const a = c.get("x^2", render)!;
  const b = c.get("x^2", render)!;
  assert.equal(calls, 1);
  assert.notEqual(a, b);
  assert.equal(a.tex, "x^2");
  assert.equal(b.copy, 1);
});

test("渲染失败不缓存，下次再试", () => {
  const c = new MathCache<Fake>();
  let calls = 0;
  assert.equal(c.get("bad", () => (calls++, null)), null);
  assert.equal(c.get("bad", () => (calls++, new Fake("bad")))?.tex, "bad");
  assert.equal(calls, 2);
});

test("超过上限：丢最久没用过的", () => {
  const c = new MathCache<Fake>(2);
  const seen: string[] = [];
  const render = (t: string) => (seen.push(t), new Fake(t));
  c.get("a", render);
  c.get("b", render);
  c.get("a", render); // a 变成最近用过
  c.get("c", render); // 丢 b
  assert.equal(c.size, 2);
  c.get("a", render);
  c.get("b", render);
  assert.deepEqual(seen, ["a", "b", "c", "b"]);
});
