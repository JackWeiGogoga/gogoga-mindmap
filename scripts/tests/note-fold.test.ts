import assert from "node:assert/strict";
import test from "node:test";
import { EditorSelection, EditorState, Text } from "@codemirror/state";
import { codeFolding, foldedRanges, foldEffect, unfoldEffect } from "@codemirror/language";
import { fencedLines } from "../../src/fence";
import { computeFoldRange, foldableLineKind, foldSelectionFallback, indentColumns } from "../../src/note-fold-core";

const docOf = (s: string) => Text.of(s.split("\n"));
const fencesOf = (doc: Text) => fencedLines((i) => doc.line(i + 1).text, doc.lines);

test("foldableLineKind：识别标题和无序/有序/任务列表，排除标签、分隔线、表格、引用和正文", () => {
  assert.equal(foldableLineKind("# 标题一"), "heading");
  assert.equal(foldableLineKind("   ###### 标题六"), "heading");
  assert.equal(foldableLineKind("#标签"), null);
  assert.equal(foldableLineKind("####### 七级"), null);

  assert.equal(foldableLineKind("- 无序项"), "list");
  assert.equal(foldableLineKind("  * 星号项"), "list");
  assert.equal(foldableLineKind("\t+ 加号项"), "list");
  assert.equal(foldableLineKind("1. 有序项"), "list");
  assert.equal(foldableLineKind("  12) 括号有序项"), "list");
  assert.equal(foldableLineKind("- [ ] 未完成任务"), "list");
  assert.equal(foldableLineKind("\t- [x] 已完成任务"), "list");
  assert.equal(foldableLineKind("1. [ ] 有序任务"), "list");

  assert.equal(foldableLineKind("---"), null);
  assert.equal(foldableLineKind("***"), null);
  assert.equal(foldableLineKind("___"), null);
  assert.equal(foldableLineKind("| A | B |"), null);
  assert.equal(foldableLineKind("> - 引用里的列表"), null);
  assert.equal(foldableLineKind("普通正文"), null);
  assert.equal(foldableLineKind("  缩进正文"), null);
});

test("indentColumns：正确处理空格和制表符对齐", () => {
  assert.equal(indentColumns("- a"), 0);
  assert.equal(indentColumns("  - a"), 2);
  assert.equal(indentColumns("\t- a", 4), 4);
  assert.equal(indentColumns("  \t- a", 4), 4);
  assert.equal(indentColumns("    \t- a", 4), 8);
});

test("computeFoldRange：标题折叠到同级/更高级前并去掉尾部空行，空标题不折", () => {
  const src = [
    "---",
    "mindmap: true",
    "---",
    "",
    "# 根",
    "",
    "## 甲",
    "正文",
    "- 项一",
    "",
    "### 甲一",
    "子内容",
    "",
    "## 空标题",
    "",
    "## 乙",
    "结尾",
  ].join("\n");
  const d = docOf(src);
  const f = fencesOf(d);
  const rangeText = (lineNum: number) => {
    const r = computeFoldRange(d, lineNum, f);
    return r ? [d.lineAt(r.from).number, d.lineAt(r.to).number] : null;
  };
  assert.deepEqual(rangeText(1), null);
  assert.deepEqual(rangeText(5), [5, 17]);
  assert.deepEqual(rangeText(7), [7, 12]);
  assert.deepEqual(rangeText(11), [11, 12]);
  assert.deepEqual(rangeText(14), null);
  assert.deepEqual(rangeText(16), [16, 17]);
});

test("computeFoldRange：多级无序/有序/任务列表（tab 与空格）、空行与嵌套代码块", () => {
  const src = [
    "- 父",
    "\t- 子一",
    "\t\t- 孙",
    "",
    "\t- 子二",
    "- 叶子",
    "1. 有序父",
    "  1. 有序子",
    "- [ ] 任务父",
    "\t- [x] 任务子",
    "- 含代码父",
    "\t```js",
    "# 假标题不打断",
    "const x = 1;",
    "\t```",
    "\t- 代码后子项",
    "## 下个标题",
  ].join("\n");
  const d = docOf(src);
  const f = fencesOf(d);
  const rangeLines = (lineNum: number) => {
    const r = computeFoldRange(d, lineNum, f, 4);
    return r ? [d.lineAt(r.from).number, d.lineAt(r.to).number] : null;
  };
  assert.deepEqual(rangeLines(1), [1, 5]);
  assert.deepEqual(rangeLines(2), [2, 3]);
  assert.deepEqual(rangeLines(6), null);
  assert.deepEqual(rangeLines(7), [7, 8]);
  assert.deepEqual(rangeLines(9), [9, 10]);
  assert.deepEqual(rangeLines(11), [11, 16]);
  assert.deepEqual(rangeLines(13), null);
});

test("computeFoldRange：围栏代码块、公式块内部行不触发折叠", () => {
  const src = ["```md", "# 代码标题", "- 代码父", "\t- 代码子", "```", "$$", "# 公式", "$$"].join("\n");
  const d = docOf(src);
  const f = fencesOf(d);
  for (let i = 1; i <= d.lines; i++) {
    assert.equal(computeFoldRange(d, i, f), null);
  }
});

test("foldSelectionFallback：仅当光标/选区落在折叠范围内时退回到 fold.from", () => {
  const fold = { from: 10, to: 40 };
  assert.equal(foldSelectionFallback([{ from: 2, to: 2 }], fold), null);
  assert.equal(foldSelectionFallback([{ from: 10, to: 10 }], fold), null);
  assert.equal(foldSelectionFallback([{ from: 11, to: 11 }], fold), 10);
  assert.equal(foldSelectionFallback([{ from: 40, to: 40 }], fold), 10);
  assert.equal(foldSelectionFallback([{ from: 5, to: 20 }], fold), 10);
  assert.equal(foldSelectionFallback([{ from: 41, to: 41 }], fold), null);
});

test("CM6 foldState：折叠与展开不改动文档原文，且内层折叠在外层展开后保留", () => {
  const src = ["- 外", "\t- 内", "\t\t- 孙", "- 旁"].join("\n");
  let state = EditorState.create({
    doc: src,
    extensions: [codeFolding()],
    selection: EditorSelection.cursor(src.indexOf("- 旁") + 2),
  });
  const f = fencesOf(state.doc);
  const inner = computeFoldRange(state.doc, 2, f)!;
  const outer = computeFoldRange(state.doc, 1, f)!;

  state = state.update({ effects: [foldEffect.of(inner)] }).state;
  state = state.update({ effects: [foldEffect.of(outer)] }).state;
  assert.equal(state.doc.toString(), src);

  state = state.update({ effects: [unfoldEffect.of(outer)] }).state;
  const kept: [number, number][] = [];
  foldedRanges(state).between(0, state.doc.length, (from, to) => {
    kept.push([from, to]);
  });
  assert.deepEqual(kept, [[inner.from, inner.to]]);
  assert.equal(state.doc.toString(), src);

  state = state.update({ effects: [unfoldEffect.of(inner)] }).state;
  let count = 0;
  foldedRanges(state).between(0, state.doc.length, () => {
    count++;
  });
  assert.equal(count, 0);
  assert.equal(state.doc.toString(), src);
});
