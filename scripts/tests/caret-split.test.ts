import assert from "node:assert/strict";
import test from "node:test";
import { splitAtCaret } from "../../src/caret-split";

test("光标处拆分：中间拆成两段", () => {
  assert.deepEqual(splitAtCaret("甲乙丙丁", 2), { head: "甲乙", tail: "丙丁" });
});

test("光标在开头 / 末尾 / 后面只剩空白：不拆", () => {
  assert.equal(splitAtCaret("甲乙", 0), null);
  assert.equal(splitAtCaret("甲乙", 2), null);
  assert.equal(splitAtCaret("甲乙  ", 2), null);
  assert.equal(splitAtCaret("甲乙\n", 2), null);
});

test("光标在颜色、粗体里：两段各自补全标记", () => {
  const t = '<span style="color: red">甲乙丙</span>丁';
  const pos = t.indexOf("丙");
  assert.deepEqual(splitAtCaret(t, pos), { head: '<span style="color: red">甲乙</span>', tail: '<span style="color: red">丙</span>丁' });
  assert.deepEqual(splitAtCaret("**甲乙**丙", 3), { head: "**甲**", tail: "**乙**丙" });
});

test("光标在格式收尾标记前：后面只剩空标签，不拆", () => {
  const t = "**甲乙**";
  assert.equal(splitAtCaret(t, 4), null);
});

test("光标在链接、双链、公式、代码里：挪到它后面再拆", () => {
  assert.deepEqual(splitAtCaret("看[[笔记|名字]]后面", 4), { head: "看[[笔记|名字]]", tail: "后面" });
  assert.deepEqual(splitAtCaret("看[网站](https://example.com/a)后", 8), { head: "看[网站](https://example.com/a)", tail: "后" });
  assert.deepEqual(splitAtCaret("公式$a+b$结束", 4), { head: "公式$a+b$", tail: "结束" });
  assert.deepEqual(splitAtCaret("码`a b`尾", 3), { head: "码`a b`", tail: "尾" });
  // 链接在最后：挪到末尾就不拆了
  assert.equal(splitAtCaret("看[[笔记]]", 3), null);
});

test("多行：换行处拆开", () => {
  assert.deepEqual(splitAtCaret("第一行\n第二行", 4), { head: "第一行\n", tail: "第二行" });
});
