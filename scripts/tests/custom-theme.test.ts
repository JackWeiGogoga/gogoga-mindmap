import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alignedTiers,
  customThemeCss,
  darkVariant,
  normalizeAlign,
  normalizeCustomTheme,
  normalizeTextAlign,
  PREVIEW_ID,
  setCustomThemes,
  setPreviewTheme,
  type CustomTheme,
  type TierStyle,
} from "../../src/custom-theme";

const tier = (o: Partial<TierStyle> = {}): TierStyle => ({
  fontSize: 14, bold: false, italic: false, color: "#26215c", fill: "#cecbf6", underline: false, radius: 6,
  borderStyle: "solid", borderWidth: 1, borderColor: "#534ab7", maxWidth: null, align: "none", textAlign: "left", lineColor: "#7f77dd", lineWidth: 2, ...o,
});
const theme: CustomTheme = {
  id: "custom-abc", name: "t", base: "snow", edge: "elbow", sharp: false, dashed: false, branchColors: false, spacing: "normal",
  tiers: [tier({ fill: "#3c3489", color: "#ffffff" }), tier({ maxWidth: 120 }), tier({ underline: true, fill: null }), tier()],
};

test("自定义主题样式表：按层级出规则，颜色标记和手动宽度优先，下划线层不画边框", () => {
  const css = customThemeCss([theme]);
  // 表格节点不受主题的最大宽度限制（它有自己的「节点里表格的最大宽度」）
  assert.match(css, /\.gg-mm-root\[data-custom="custom-abc"\] \.gg-mm-node\[data-depth="1"\]:not\(\.has-width\):not\(\.has-table\) \{ max-width: 120px; \}/);
  assert.match(css, /\.gg-mm-node\[data-depth="0"\]:not\(\.has-color\):not\(\.is-underline\) \{ background: #3c3489; color: #ffffff; \}/);
  assert.match(css, /\.mm-edge\[data-depth="2"\] \{ stroke: #7f77dd; stroke-width: 2px; \}/);
  assert.ok(!/\.mm-edge\[data-depth="0"\]/.test(css), "中心主题没有入线");
  assert.match(css, /\.gg-mm-node\[data-depth="2"\]:not\(\.is-underline\) \{ border-radius: 6px; border: none; \}/);
  assert.match(css, /\.gg-mm-root\[data-custom="custom-abc"\] \.gg-mm-node\[data-depth="1"\]:not\(\.is-underline\) \{ --mm-border-default: #534ab7; \}/);
  assert.match(css, /\.gg-mm-root\[data-custom="custom-abc"\] \.gg-mm-node\[data-depth="1"\]:not\(\.is-underline\):is\(\.has-border, \.has-no-border\) \{ border: none; \}/);
  // 深浅色共用一条规则，最近的主题容器决定使用哪套取值。
  assert.ok(css.includes(`background: var(--gg-mm-if-light, #cecbf6) var(--gg-mm-if-dark, ${darkVariant("#cecbf6", "fill")}); color: var(--gg-mm-if-light, #26215c) var(--gg-mm-if-dark, ${darkVariant("#26215c", "text")});`));
  assert.doesNotMatch(css, /\.theme-dark/);
  // 彩虹分支时主主题底色让给分支色
  const rainbow = customThemeCss([{ ...theme, branchColors: true }]);
  assert.ok(!/data-depth="1"\]:not\(\.has-color\):not\(\.is-underline\) \{ background/.test(rainbow));
});

test("深色自动推算：浅底变深、深字变浅、暗线提亮；本来就合适的不动", () => {
  const l = (c: string) => Number(/(\d+)%\)$/.exec(c)?.[1]);
  assert.ok(l(darkVariant("#cecbf6", "fill")) < 30);
  assert.equal(darkVariant("#3c3489", "fill"), "#3c3489");
  assert.ok(l(darkVariant("#26215c", "text")) > 80);
  assert.equal(darkVariant("#ffffff", "text"), "#ffffff");
  assert.ok(l(darkVariant("#2b2b2b", "stroke")) > 60);
});

test("旧版固定宽度迁移成最大宽度 + 同层对齐；没设过的保持默认", () => {
  const legacy = { ...theme, tiers: theme.tiers.map((t, i) => {
    const { maxWidth: _m, align: _a, ...rest } = t;
    void _m; void _a;
    return { ...rest, width: i === 1 ? 200 : null };
  }) } as unknown as CustomTheme;
  const n = normalizeCustomTheme(legacy);
  assert.equal(n.tiers[1].maxWidth, 200);
  assert.equal(n.tiers[1].align, "level");
  assert.equal(n.tiers[2].maxWidth, null);
  assert.equal(n.tiers[2].align, "none");
  assert.ok(!("width" in n.tiers[1]));
  // 已是新格式的不动（含 none / level / sibling）
  const withModes: CustomTheme = {
    ...theme,
    tiers: [tier({ align: "none" }), tier({ align: "level" }), tier({ align: "sibling" }), tier({ align: "none" })],
  };
  assert.deepEqual(normalizeCustomTheme(theme), theme);
  assert.deepEqual(normalizeCustomTheme(withModes), withModes);
});

test("对齐模式迁移：兼容旧 boolean、显式 false 与老 width 共存、非法值兜底", () => {
  assert.equal(normalizeAlign(true), "level");
  assert.equal(normalizeAlign(false), "none");
  assert.equal(normalizeAlign(undefined), "none");
  assert.equal(normalizeAlign(undefined, 200), "level");
  assert.equal(normalizeAlign(false, 200), "none");
  assert.equal(normalizeAlign("sibling"), "sibling");
  assert.equal(normalizeAlign("level"), "level");
  assert.equal(normalizeAlign("none"), "none");
  assert.equal(normalizeAlign("invalid"), "none");
  assert.equal(normalizeAlign("invalid", 180), "level");

  const legacyBool = {
    ...theme,
    tiers: [
      { ...tier(), align: true },
      { ...tier(), align: false, width: 200 },
      { ...tier(), align: undefined },
      { ...tier(), align: "sibling" },
    ],
  } as unknown as CustomTheme;
  const n = normalizeCustomTheme(legacyBool);
  assert.deepEqual(n.tiers.map((x) => x.align), ["level", "none", "none", "sibling"]);
  assert.equal(n.tiers[1].maxWidth, 200);
  assert.ok(!("width" in n.tiers[1]));
});

test("alignedTiers：全 none/内置主题返回 null，区分 level 与 sibling，兼容未迁移 boolean 和预览主题", () => {
  try {
    setCustomThemes([]);
    setPreviewTheme(null);
    assert.equal(alignedTiers("snow"), null);
    assert.equal(alignedTiers("custom-missing"), null);

    const allNone: CustomTheme = { ...theme, id: "custom-none" };
    const mixed: CustomTheme = {
      ...theme,
      id: "custom-mixed",
      tiers: [tier({ align: "none" }), tier({ align: "level" }), tier({ align: "sibling" }), tier({ align: "none" })],
    };
    const siblingOnly: CustomTheme = {
      ...theme,
      id: "custom-sib",
      tiers: [tier({ align: "none" }), tier({ align: "none" }), tier({ align: "sibling" }), tier({ align: "none" })],
    };
    const rawLegacyFalse = {
      ...theme,
      id: "custom-leg-false",
      tiers: theme.tiers.map((t) => ({ ...t, align: false })),
    } as unknown as CustomTheme;
    const rawLegacyTrue = {
      ...theme,
      id: "custom-leg-true",
      tiers: theme.tiers.map((t, i) => ({ ...t, align: i === 2 })),
    } as unknown as CustomTheme;

    setCustomThemes([allNone, mixed, siblingOnly, rawLegacyFalse, rawLegacyTrue]);
    assert.equal(alignedTiers("custom-none"), null);
    assert.deepEqual(alignedTiers("custom-mixed"), ["none", "level", "sibling", "none"]);
    assert.deepEqual(alignedTiers("custom-sib"), ["none", "none", "sibling", "none"]);
    assert.equal(alignedTiers("custom-leg-false"), null);
    assert.deepEqual(alignedTiers("custom-leg-true"), ["none", "none", "level", "none"]);

    setPreviewTheme(siblingOnly);
    assert.deepEqual(alignedTiers(PREVIEW_ID), ["none", "none", "sibling", "none"]);
    setPreviewTheme(null);
    assert.equal(alignedTiers(PREVIEW_ID), null);
  } finally {
    setCustomThemes([]);
    setPreviewTheme(null);
  }
});

test("画布背景（#51）：设了就写 --mm-bg，深色模式自动推一个深底；没设不出规则", () => {
  const css = customThemeCss([{ ...theme, canvasBg: "#f7f5ef" }]);
  assert.ok(css.includes(`.gg-mm-root[data-custom="custom-abc"] { --mm-bg: var(--gg-mm-if-light, #f7f5ef) var(--gg-mm-if-dark, ${darkVariant("#f7f5ef", "fill")}); }`));
  assert.ok(!/--mm-bg/.test(customThemeCss([theme])));
  assert.ok(!/--mm-bg/.test(customThemeCss([{ ...theme, canvasBg: null }])));
});

test("自定义主题样式表：输出行内编辑选区变量（深底、浅底变深、无底色）", () => {
  const css = customThemeCss([theme]);
  // depth 0: 深底 #3c3489，明暗均用 on-dark
  assert.match(css, /\.gg-mm-root\[data-custom="custom-abc"\] \.gg-mm-node\[data-depth="0"\]:not\(\.has-color\):not\(\.is-underline\):not\(\[data-panel\]\) \{ --mm-edit-sel-bg: var\(--mm-edit-sel-on-dark-bg\); --mm-edit-sel-fg: var\(--mm-edit-sel-on-dark-fg\); \}/);
  // depth 1: 浅底 #cecbf6 在深色模式变深，浅色用 on-light、深色用 on-dark
  assert.match(css, /\.gg-mm-root\[data-custom="custom-abc"\] \.gg-mm-node\[data-depth="1"\]:not\(\.has-color\):not\(\.is-underline\):not\(\[data-panel\]\) \{ --mm-edit-sel-bg: var\(--gg-mm-if-light, var\(--mm-edit-sel-on-light-bg\)\) var\(--gg-mm-if-dark, var\(--mm-edit-sel-on-dark-bg\)\); --mm-edit-sel-fg: var\(--gg-mm-if-light, var\(--mm-edit-sel-on-light-fg\)\) var\(--gg-mm-if-dark, var\(--mm-edit-sel-on-dark-fg\)\); \}/);
  // depth 2: fill 为 null，使用常规选区变量
  assert.match(css, /\.gg-mm-root\[data-custom="custom-abc"\] \.gg-mm-node\[data-depth="2"\]:not\(\.has-color\):not\(\.is-underline\):not\(\[data-panel\]\) \{ --mm-edit-sel-bg: var\(--mm-edit-sel-neutral-bg\); --mm-edit-sel-fg: var\(--mm-edit-sel-neutral-fg\); \}/);
});

test("文本对齐迁移：缺失或非法值规范化为 left，合法值保留", () => {
  assert.equal(normalizeTextAlign("left"), "left");
  assert.equal(normalizeTextAlign("center"), "center");
  assert.equal(normalizeTextAlign("right"), "right");
  assert.equal(normalizeTextAlign(undefined), "left");
  assert.equal(normalizeTextAlign(null), "left");
  assert.equal(normalizeTextAlign("justify"), "left");
  assert.equal(normalizeTextAlign(123), "left");

  const legacy = {
    ...theme,
    tiers: [
      (() => {
        const { textAlign: _ta, ...rest } = tier();
        void _ta;
        return rest;
      })(),
      { ...tier(), textAlign: "justify" },
      { ...tier(), textAlign: "center" },
      { ...tier(), textAlign: "right" },
    ],
  } as unknown as CustomTheme;
  const n = normalizeCustomTheme(legacy);
  assert.deepEqual(n.tiers.map((x) => x.textAlign), ["left", "left", "center", "right"]);
});

test("文本对齐样式表：left 不出多余规则，center/right 覆盖单行/多行/编辑态/任务进度并排除特殊节点", () => {
  // 默认 left 不输出任何对齐覆盖
  const leftCss = customThemeCss([theme]);
  assert.doesNotMatch(leftCss, /justify-content:/);
  assert.doesNotMatch(leftCss, /text-align:/);
  assert.doesNotMatch(leftCss, /justify-self:/);

  // 未迁移、缺 textAlign 的老主题也不输出对齐覆盖
  const missing = {
    ...theme,
    tiers: theme.tiers.map((t) => {
      const { textAlign: _ta, ...rest } = t;
      void _ta;
      return rest;
    }),
  } as unknown as CustomTheme;
  const missingCss = customThemeCss([missing]);
  assert.doesNotMatch(missingCss, /justify-content:/);
  assert.doesNotMatch(missingCss, /text-align:/);

  // center 与 right
  const aligned: CustomTheme = {
    ...theme,
    tiers: [tier({ textAlign: "left" }), tier({ textAlign: "center" }), tier({ textAlign: "right" }), tier()],
  };
  const css = customThemeCss([aligned]);
  const base1 = '.gg-mm-root[data-custom="custom-abc"] .gg-mm-node[data-depth="1"]:not(.has-image):not(.has-table):not(.has-frame):not([data-panel])';
  const base2 = '.gg-mm-root[data-custom="custom-abc"] .gg-mm-node[data-depth="2"]:not(.has-image):not(.has-table):not(.has-frame):not([data-panel])';

  assert.ok(css.includes(`${base1} { justify-content: center; }`));
  assert.ok(css.includes(`${base1} > .mm-label, ${base1} > .mm-has-editor .cm-content { text-align: center; }`));
  assert.ok(css.includes(`${base1}.has-progress-below > .mm-progress { justify-self: center; }`));
  assert.ok(!css.includes(`${base1}.has-progress-below { justify-content:`));

  assert.ok(css.includes(`${base2} { justify-content: flex-end; }`));
  assert.ok(css.includes(`${base2} > .mm-label, ${base2} > .mm-has-editor .cm-content { text-align: right; }`));
  assert.ok(css.includes(`${base2}.has-progress-below { justify-content: end; }`));
  assert.ok(css.includes(`${base2}.has-progress-below > .mm-progress { justify-self: end; }`));

  // 预览主题作用域
  const previewCss = customThemeCss([{ ...aligned, id: PREVIEW_ID }]);
  assert.ok(previewCss.includes('.gg-mm-root[data-custom="custom-preview"] .gg-mm-node[data-depth="1"]:not(.has-image):not(.has-table):not(.has-frame):not([data-panel]) { justify-content: center; }'));
});
