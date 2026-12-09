/**
 * 背诵模式「只留标点」：按标点和空白切段，标点和空白露出来，其余遮住
 */
import assert from "node:assert/strict";
import test from "node:test";
import { splitPunct } from "../../src/recite-punct";

const show = (s: string) => splitPunct(s).map((p) => (p.blank ? "_".repeat([...p.text].length) : p.text)).join("");

test("中文按标点切段，只露标点", () => {
  assert.equal(show("床前明月光，疑是地上霜。"), "_____，_____。");
  assert.equal(show("《静夜思》——李白"), "《___》——__");
  assert.deepEqual(splitPunct("甲，乙").map((p) => p.blank), [true, false, true]);
});

test("英文按空格和标点切成一个个词", () => {
  assert.equal(show("To be, or not to be."), "__ __, __ ___ __ __.");
});

test("emoji 标记、数字前后的符号照常露出；纯标点没有要遮的", () => {
  assert.equal(show("🔥 第1条：重点"), "🔥 ___：__");
  assert.deepEqual(splitPunct("，。！").filter((p) => p.blank), []);
  assert.deepEqual(splitPunct(""), []);
});
