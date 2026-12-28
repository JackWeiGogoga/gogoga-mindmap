import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("备注卡片与实时编辑弹窗统一锁定代码块字号与留白变量", () => {
  const css = readFileSync("styles.css", "utf8");
  assert.match(
    css,
    /\.mm-note-card\s*\{[^}]*--mm-note-text:\s*calc\(var\(--mm-note-size,\s*13px\)\s*\*\s*12\.5\s*\/\s*13\s*\*\s*var\(--mm-font-scale,\s*1\)\);[^}]*font-size:\s*var\(--mm-note-text\);/s,
  );
  assert.match(
    css,
    /\.gg-mm-root :is\(\.mm-popover, \.mm-note-card\) :is\(\.mm-popover-body, \.mm-note-card-body, \.mm-note-live\),\s*\.gg-mm-root :is\(\.mm-popover-body, \.mm-note-card-body, \.mm-note-live\) :is\(\.markdown-rendered, \.markdown-source-view\.cm-s-obsidian\.mod-cm6, \.markdown-source-view, \.cm-editor, pre, code\)\s*\{\s*--code-size:\s*calc\(var\(--mm-note-text,\s*var\(--mm-note-size,\s*13px\)\)\s*\*\s*0\.875\);\s*--code-inline-size:\s*var\(--code-size\);\s*--code-padding-x:\s*8px;\s*\}/,
  );
});

test("移除硬编码 12px pre 字号并避开 gogoga-codeblock 的 pre.ggc-pre", () => {
  const css = readFileSync("styles.css", "utf8");
  assert.equal(css.includes("pre { margin: 0.4em 0; padding: 6px 8px; font-size: 12px; }"), false);
  assert.match(
    css,
    /\.gg-mm-root :is\(\.mm-popover-body, \.mm-note-card-body\) pre:not\(\.ggc-pre\) \{ margin: 0\.4em 0; padding: 6px var\(--code-padding-x\); font-size: var\(--code-size\); \}/,
  );
  assert.match(
    css,
    /\.gg-mm-root :is\(\.mm-popover, \.mm-note-card\) :is\(\.mm-popover-body, \.mm-note-card-body\) code \{ font-size: var\(--code-inline-size, var\(--code-size\)\); \}/,
  );
  assert.match(
    css,
    /\.gg-mm-root :is\(\.mm-popover, \.mm-note-card\) :is\(\.mm-popover-body, \.mm-note-card-body\) pre code \{ font-size: var\(--code-size\); \}/,
  );
});

test("实时编辑态显式锁定代码块字号与留白并保留行号左侧留白", () => {
  const css = readFileSync("styles.css", "utf8");
  assert.match(
    css,
    /\.mm-popover\.is-live \.mm-note-live \.markdown-source-view\.cm-s-obsidian\.mod-cm6 \.HyperMD-codeblock \{ font-size: var\(--code-size\); \}/,
  );
  assert.match(
    css,
    /\.mm-popover\.is-live \.mm-note-live \.markdown-source-view\.cm-s-obsidian\.mod-cm6 \.cm-line\.HyperMD-codeblock:not\(\.HyperMD-list-line\):not\(\.ggc-has-ln\) \{ padding-inline: var\(--code-padding-x\); \}/,
  );
  assert.match(
    css,
    /\.mm-popover\.is-live \.mm-note-live \.markdown-source-view\.cm-s-obsidian\.mod-cm6 \.cm-line\.HyperMD-codeblock\.ggc-has-ln:not\(\.HyperMD-list-line\) \{ padding-inline-end: var\(--code-padding-x\); \}/,
  );
});
