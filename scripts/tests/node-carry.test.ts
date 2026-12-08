import { test } from "node:test";
import assert from "node:assert/strict";
import { moveImageWithin, putImage, takeImage } from "../../src/node-carry";
import { moveTableNote, noteTable } from "../../src/node-table";

test("拿掉节点里的一张图：前后的空格、换行收好", () => {
  assert.equal(takeImage("分支主题 2 ![[猫.png|160]]", "![[猫.png|160]]"), "分支主题 2");
  assert.equal(takeImage("![[猫.png]] 分支主题 2", "![[猫.png]]"), "分支主题 2");
  assert.equal(takeImage("上面<br>![[猫.png]]<br>下面", "![[猫.png]]"), "上面<br>下面");
  assert.equal(takeImage("前 ![[a.png]] 后", "![[a.png]]"), "前 后");
  assert.equal(takeImage("![[a.png]]<br>文字", "![[a.png]]"), "文字");
  assert.equal(takeImage("![[a.png]] ![[a.png]] 字", "![[a.png]]", 1), "![[a.png]] 字", "第二张同名的");
  assert.equal(takeImage("字", "![[a.png]]"), null);
  assert.equal(takeImage("![](https://x/a.png)", "![](https://x/a.png)"), "", "只有这张图：拿掉就空了");
});

test("放到文字上面、下面", () => {
  assert.equal(putImage("分支主题 1", "![[猫.png]]", "top"), "![[猫.png]] 分支主题 1");
  assert.equal(putImage("分支主题 1", "![[猫.png]]", "bottom"), "分支主题 1 ![[猫.png]]");
  assert.equal(putImage("", "![[猫.png]]", "top"), "![[猫.png]]");
  assert.equal(putImage("[ ] 事项", "![[a.png]]", "top"), "[ ] ![[a.png]] 事项", "任务框还在最前面");
  assert.equal(putImage("⭐ 重点", "![[a.png]]", "top"), "⭐ ![[a.png]] 重点", "标记还在最前面");
  assert.equal(putImage("段落 ^abc-1", "![[a.png]]", "bottom"), "段落 ![[a.png]] ^abc-1", "块标识留在最后");
  assert.equal(moveImageWithin("字 ![[a.png]]", "![[a.png]]", 0, "top"), "![[a.png]] 字");
  assert.equal(moveImageWithin("![[a.png]] 字", "![[a.png]]", 0, "bottom"), "字 ![[a.png]]");
});

test("表格挪到别的节点的备注里", () => {
  const T = "| a | b |\n| --- | --- |\n| 1 | 2 |\n<!-- gogoga-table: {\"w\":[80,null]} -->";
  const r = moveTableNote(T + "\n\n备注文字", false, "原来的备注", false)!;
  assert.ok(!noteTable(r.from), "原节点没表了");
  assert.match(r.from, /备注文字/);
  assert.ok(noteTable(r.to), "新节点有表");
  assert.ok(r.to.indexOf("gogoga-table") < r.to.indexOf("原来的备注"), "表在最前面，原来的备注接在后面");
  const r2 = moveTableNote(T, false, "", false)!;
  assert.equal(r2.from.trim(), "");
  assert.equal(moveTableNote("没有表", false, "", false), null);
});
