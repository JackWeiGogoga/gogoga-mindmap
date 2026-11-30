import assert from "node:assert/strict";
import test from "node:test";
import { noteBreaks } from "../../src/note-breaks";

// 群友 2026-11-30：光标点进有 <br> 的行，几行变成一行

test("笔记里的 <br>：正文、标题、列表、引用、颜色标签里的都算", () => {
  const at = (l: string) => noteBreaks(l).map((b) => l.slice(b.from, b.to));
  assert.deepEqual(noteBreaks("甲<br>乙"), [{ from: 1, to: 5 }]);
  assert.deepEqual(at("一<br>二<BR/>三<br />四"), ["<br>", "<BR/>", "<br />"]);
  for (const l of ["## 甲<br>乙", "- [ ] 甲<br>乙", "> 甲<br>乙", "**甲**<br>乙", '<span style="color:#e03e3e">甲<br>乙</span>', "甲<br>乙 %%red%%", "价格 $5 甲<br>乙"]) assert.deepEqual(at(l), ["<br>"], l);
});

test("笔记里的 <br>：代码、公式、注释、转义、表格的行不动", () => {
  for (const l of ["`甲<br>乙`", "``甲 ` <br>乙``", "$甲<br>乙$", "$$甲<br>乙$$", '%%callout "甲<br>乙"%%', "<!-- 甲<br>乙 -->", "甲"+String.fromCharCode(92)+"<br>乙", "| 甲<br>乙 | 丙 |", "> | 甲<br>乙 |", "<brand>", "没有"]) assert.deepEqual(noteBreaks(l), [], l);
  // 一行里有代码也有正文：只认正文那个
  const l = "`a<br>b` 甲<br>乙 `c<br>d`";
  assert.deepEqual(noteBreaks(l), [{ from: l.indexOf("甲") + 1, to: l.indexOf("甲") + 5 }]);
});
