import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("明暗配色由最近的主题容器继承，脑图自身按变量选择配色", () => {
  const css = readFileSync("styles.css", "utf8");
  assert.equal(/\.theme-dark\s+\.(?:gg-mm-root|mm-color-list|mm-settings-palette|mm-note-node-color)\b/.test(css), false, "外层深色主题会越过内层浅色主题匹配脑图");
  assert.match(css, /\.theme-light\s*\{\s*--gg-mm-if-light: initial;\s*--gg-mm-if-dark:\s+;\s*\}/);
  assert.match(css, /\.theme-dark\s*\{\s*--gg-mm-if-light:\s+;\s*--gg-mm-if-dark: initial;\s*\}/);
  assert.match(css, /--mm-node-bg: var\(--gg-mm-if-light, #f1f1f4\) var\(--gg-mm-if-dark, #2a2a31\);/);
  assert.match(css, /--mm-c-red: var\(--gg-mm-if-light, #f9a3a3\) var\(--gg-mm-if-dark, #8c3b3b\);/);
  assert.match(css, /\.gg-mm-root\.gg-mm-root\.gg-mm-root\.has-canvas-bg\s*\{/);
});
