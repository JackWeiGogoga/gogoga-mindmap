import test from "node:test";
import assert from "node:assert/strict";
import { calloutFromMarker, calloutToMarker, parseMarkdown, serializeMarkdown, summaryFromMarker, summaryToMarker } from "../../src/markdown";

test("概要文字行首的空格留着，行尾的、只有空白的行去掉", () => {
  assert.equal(summaryToMarker("  开头  中间 \n  第二行 "), "  开头  中间<br>  第二行");
  assert.equal(summaryFromMarker("  开头<br>  第二行"), "  开头\n  第二行");
  assert.equal(summaryToMarker("   "), "");
  assert.equal(summaryToMarker("\n  \n  字\n "), "  字");
});

test("标注行首的空格留着", () => {
  assert.equal(calloutToMarker("  一 \n  二\n"), "  一<br>  二");
  assert.equal(calloutFromMarker("  一<br>  二"), "  一\n  二");
  assert.equal(calloutFromMarker("   "), "");
  assert.equal(calloutFromMarker(calloutToMarker("\n  \n  字")), "  字");
});

test("带行首空格的概要、跨分支概要、关联线、标注读写不变", () => {
  const md = [
    "---", "mindmap: true", "---", "", "# 根", "",
    '- 甲 %%summary "  概要<br>    缩进"%%',
    '- 乙 %%summary-to=r1 "  跨分支"%%',
    '- 丙 %%callout "  标注" id=r1 rel=r1 "  线"%%', "",
  ].join("\n");
  assert.equal(serializeMarkdown(parseMarkdown(md, { fallbackTitle: "根" })), md);
});
