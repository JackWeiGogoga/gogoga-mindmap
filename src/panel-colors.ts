/** 框图卡片的配色里要算的部分：对比度、自定义主题的卡片主色。其余的在 styles.css 用变量和 color-mix 算 */

type Rgb = [number, number, number];

/** 卡片标题条调淡用的底子、主色占的比例，和 styles.css 的 --mm-card-base / --mm-card-tint 一致 */
const LIGHT = { base: [255, 255, 255] as Rgb, mix: 0.3 };
const DARK = { base: [30, 30, 34] as Rgb, mix: 0.5, text: [242, 242, 242] as Rgb };
/** 文字对比度的下限（WCAG AA） */
const MIN_CONTRAST = 4.5;

function hexRgb(c: string): Rgb | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const mixed = (c: Rgb, base: Rgb, k: number): Rgb => c.map((v, i) => v * k + base[i] * (1 - k)) as Rgb;
const toHex = (c: Rgb): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

function hslToRgb(h: number, s: number, l: number): Rgb {
  h = ((h % 360) + 360) % 360;
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

function parseRgb(c: string): Rgb | null {
  const s = c.trim();
  const hex = hexRgb(s);
  if (hex) return hex;
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const hsl = /^hsla?\(\s*([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(s);
  if (hsl) return hslToRgb(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]));
  return null;
}

/** 某个背景色上行内编辑选区该用哪套高对比配色：底色偏深返回 "dark"（白底黑字选区），偏浅返回 "light"（深底白字选区） */
export function selectionToneOn(color: string): "dark" | "light" {
  const bg = parseRgb(color);
  if (!bg) return "light";
  return contrast(bg, [255, 255, 255]) > contrast(bg, [24, 24, 27]) ? "dark" : "light";
}

/** 自己设了颜色的卡片用什么文字色：深灰、白里对比高的那个；颜色不深不浅、两个都不到 4.5 时用纯黑 */
export function readableOn(color: string): string {
  const bg = hexRgb(color);
  if (!bg) return "#1f1f1f";
  const dark = contrast(bg, [31, 31, 31]);
  const light = contrast(bg, [255, 255, 255]);
  if (Math.max(dark, light) < MIN_CONTRAST) return "#000000";
  return dark >= light ? "#1f1f1f" : "#ffffff";
}

/**
 * 自定义主题的卡片主色：照顺序取第一个不太浅的（调淡以后还看得出颜色），都太浅就用最后一个，都不是颜色返回 null。
 * 深色模式下压暗到和浅色文字的对比够为止
 */
export function cardAccent(candidates: (string | null)[]): { light: string; dark: string } | null {
  const colors = candidates.map((c) => (c ? hexRgb(c) : null)).filter((c): c is Rgb => !!c);
  if (!colors.length) return null;
  const light = colors.find((c) => luminance(mixed(c, LIGHT.base, LIGHT.mix)) < 0.85) ?? colors[colors.length - 1];
  let dark = light;
  while (contrast(mixed(dark, DARK.base, DARK.mix), DARK.text) < MIN_CONTRAST + 0.5) dark = dark.map((v) => v * 0.95) as Rgb;
  return { light: toHex(light), dark: toHex(dark) };
}
