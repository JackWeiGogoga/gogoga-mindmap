import assert from "node:assert/strict";
import test from "node:test";
import { noteSearchText } from "../../src/inline";

test("备注搜索文本：表格里变色的字不露标签，分隔行、表格注释去掉", () => {
  const note = [
    "| 时期 | 教育机构 |",
    "| --- | :---: |",
    '| 共和后期 | <span style="color:#e03e3e">文法学校</span> |',
    '<!-- gogoga-table: {"w":[1,2]} -->',
  ].join("\n");
  assert.equal(noteSearchText(note), "时期 | 教育机构\n共和后期 | 文法学校");
});

test("备注搜索文本：行首记号和行内格式去掉，公式、普通竖线保留", () => {
  assert.equal(noteSearchText("## 标题\n- [ ] **粗** ==🔴红==\n> [!note] 提示\n1. 第一 $a|b$"), "标题\n粗 红\n提示\n第一 $a|b$");
  assert.equal(noteSearchText("a %%注释%% b"), "a  b");
});

test("备注搜索文本：标签属性里的字不算命中", () => {
  assert.ok(!noteSearchText('<span style="color:red">字</span>').includes("style"));
});
