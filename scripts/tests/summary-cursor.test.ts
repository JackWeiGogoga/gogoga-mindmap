import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync("styles.css", "utf8");
const exportSrc = readFileSync("src/export.ts", "utf8");

test("styles.css：概要文字统一为箭头且保留编辑态 text 光标", () => {
  assert.doesNotMatch(css, /\.gg-mm-root\.is-editable\s+\.mm-summary\s*\{\s*cursor:\s*pointer;/);
  assert.match(css, /\.gg-mm-root\.is-editable\s+\.mm-summary:not\(\.is-editing\)\s*\{\s*cursor:\s*default;\s*\}/);
  assert.match(css, /\.mm-summary\.is-editing\s*\{[^}]*cursor:\s*text;/s);
});

test("styles.css：框选模式空白画布为箭头且主动拖动平移为 grabbing", () => {
  assert.match(css, /\.gg-mm-root\.is-marquee\s*\{\s*cursor:\s*default;\s*\}/);
  assert.match(css, /\.gg-mm-root\.is-panning,\s*\.gg-mm-root\.is-panning\s+\*\s*\{\s*cursor:\s*grabbing\s*!important;\s*\}/);
});

test("styles.css：概要括弧命中热区样式与移动端加宽、拖拽/演示禁用", () => {
  const hitBlock = css.match(/\.mm-summary-hit\s*\{([^}]*)\}/s);
  assert.ok(hitBlock, "missing .mm-summary-hit block");
  assert.match(hitBlock[1], /fill:\s*none;/);
  assert.match(hitBlock[1], /stroke:\s*transparent;/);
  assert.match(hitBlock[1], /stroke-width:\s*12;/);
  assert.match(hitBlock[1], /pointer-events:\s*stroke;/);
  assert.match(hitBlock[1], /cursor:\s*default;/);
  assert.match(css, /\.is-mobile\s+\.mm-summary-hit\s*\{\s*stroke-width:\s*28;\s*\}/);
  assert.match(css, /\.gg-mm-root:is\([^)]*\.is-range-dragging[^)]*\.is-presenting[^)]*\)\s+\.mm-summary-hit\s*\{\s*pointer-events:\s*none;\s*\}/s);
});

test("export.ts：SVG 导出排除透明的 mm-summary-hit 热区路径", () => {
  assert.match(exportSrc, /!p\.classList\.contains\("mm-summary-hit"\)/);
});
