import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cardAccent, contrast, readableOn, selectionToneOn } from "../../src/panel-colors";
import { customThemeCss, type CustomTheme, type TierStyle } from "../../src/custom-theme";

type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const mix = (c: Rgb, b: Rgb, k: number): Rgb => c.map((v, i) => v * k + b[i] * (1 - k)) as Rgb;

test("自己设颜色的卡片：什么颜色上的文字对比度都不低于 4.5", () => {
  for (let r = 0; r < 256; r += 15) for (let g = 0; g < 256; g += 15) for (let b = 0; b < 256; b += 15) {
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    assert.ok(contrast(rgb(hex), rgb(readableOn(hex))) >= 4.5, `${hex} ${readableOn(hex)}`);
  }
  assert.equal(readableOn("#fff"), "#1f1f1f");
  assert.equal(readableOn("#3c3489"), "#ffffff");
});

test("自定义主题的卡片主色：跳过太浅的，深色下压暗到看得清", () => {
  assert.equal(cardAccent([null, null]), null);
  assert.equal(cardAccent(["#f4f4f5", "#3c3489", "#7f77dd"])?.light, "#3c3489");
  assert.equal(cardAccent(["#ffffff", "#fafafa"])?.light, "#fafafa");
  for (const c of ["#ffffff", "#ffd43b", "#ff0000", "#00ffff", "#101010"]) {
    const a = cardAccent([c])!;
    assert.ok(contrast(mix(rgb(a.light), [255, 255, 255], 0.3), [31, 31, 31]) >= 4.5, c);
    assert.ok(contrast(mix(rgb(a.dark), [30, 30, 34], 0.5), [242, 242, 242]) >= 4.5, c);
  }
});

test("自定义主题样式表带上卡片主色；算法里的底色、比例和 styles.css 一致", () => {
  const tier: TierStyle = { fontSize: 14, bold: false, italic: false, color: "#26215c", fill: "#ffffff", underline: false, radius: 6, borderStyle: "none", borderWidth: 1, borderColor: "#534ab7", maxWidth: null, align: "none", textAlign: "left", lineColor: "#ffffff", lineWidth: 2 };
  const theme: CustomTheme = { id: "custom-a", name: "t", base: "snow", edge: "elbow", sharp: false, dashed: false, branchColors: false, spacing: "normal", tiers: [tier, tier, tier, tier] };
  const css = customThemeCss([theme]);
  const accent = cardAccent([tier.fill])!;
  assert.ok(css.includes(`.gg-mm-root[data-custom="custom-a"] { --mm-card-accent: var(--gg-mm-if-light, ${accent.light}) var(--gg-mm-if-dark, ${accent.dark}); }`));
  const sheet = readFileSync("styles.css", "utf8");
  assert.deepEqual([...sheet.matchAll(/--mm-card-(?:base|mix): var\(--gg-mm-if-light, ([^()]+)\) var\(--gg-mm-if-dark, ([^()]+)\);/g)].map((m) => m.slice(1)), [
    ["#ffffff", "#1e1e22"], ["30%", "50%"],
  ]);
});

test("selectionToneOn：支持 hex/rgb/hsl，全色域下选区底色与文字对比度达标", () => {
  const mix = (c: Rgb, b: Rgb, k: number): Rgb => c.map((v, i) => v * k + b[i] * (1 - k)) as Rgb;
  assert.equal(selectionToneOn("#5c6bc0"), "dark");
  assert.equal(selectionToneOn("#1e40af"), "dark");
  assert.equal(selectionToneOn("#fafafa"), "light");
  assert.equal(selectionToneOn("#fef08a"), "light");
  assert.equal(selectionToneOn("rgb(30, 64, 175)"), "dark");
  assert.equal(selectionToneOn("hsl(245, 30%, 22%)"), "dark");
  assert.equal(selectionToneOn("hsl(50, 90%, 82%)"), "light");
  assert.equal(selectionToneOn("invalid"), "light");
  for (let r = 0; r < 256; r += 15) for (let g = 0; g < 256; g += 15) for (let b = 0; b < 256; b += 15) {
    const bg: Rgb = [r, g, b];
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    const tone = selectionToneOn(hex);
    const selBg = tone === "dark" ? mix([255, 255, 255], bg, 0.95) : mix([24, 24, 27], bg, 0.9);
    const selFg: Rgb = tone === "dark" ? [24, 24, 27] : [255, 255, 255];
    assert.ok(contrast(bg, selBg) >= 3.7, `bg contrast ${hex} ${tone}`);
    assert.ok(contrast(selBg, selFg) >= 13.0, `fg contrast ${hex} ${tone}`);
  }
});
