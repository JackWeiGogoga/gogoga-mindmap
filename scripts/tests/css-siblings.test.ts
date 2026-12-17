/**
 * styles.css 里的相邻兄弟选择器（+、~）：最后一段要带类名，不能是裸标签。
 * 「.x > div + div」会配到画布里的每个节点（节点都是 div），浏览器从此把整个画布记成「受相邻规则影响」，
 * 每拆一个节点就把剩下的几千个连同里面的内容全部重算一遍样式：5000 个节点的框图平移一帧要 80 多毫秒。
 * 同步自 gogoga-table 的那一段在表格仓库里改，这里不查
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
// @ts-expect-error 构建脚本没有类型声明
import { CSS_BEGIN, CSS_END } from "../sync-table.mjs";

/** 选择器列表按最外层的逗号拆开 */
function splitList(sel: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of sel) {
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (c === "," && !depth) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  return [...out, cur].map((s) => s.trim()).filter(Boolean);
}

/** 兄弟符号右边那一段（到下一个空格、>、+、~ 为止）没有类名、编号、属性 */
function bareSibling(sel: string): boolean {
  const flat = sel.replace(/\[[^\]]*\]/g, "[a]");
  return [...flat.matchAll(/[+~]\s*([^\s>+~]+)/g)].some((m) => !/[.#[]/.test(m[1].replace(/:[\w-]+(\([^)]*\))?/g, "")));
}

test("相邻兄弟选择器的最后一段都带类名", () => {
  assert.equal(bareSibling(".a > div + div:not(:empty)"), true);
  assert.equal(bareSibling(".a ~ *"), true);
  assert.equal(bareSibling(".a > div + .b"), false);
  let css = readFileSync("styles.css", "utf8");
  const a = css.indexOf(CSS_BEGIN as string);
  const b = css.indexOf(CSS_END as string);
  assert.ok(a >= 0 && b > a);
  css = (css.slice(0, a) + css.slice(b)).replace(/\/\*[\s\S]*?\*\//g, "");
  const bad: string[] = [];
  for (const m of css.matchAll(/([^{};]+)\{/g)) {
    if (m[1].trim().startsWith("@")) continue;
    for (const sel of splitList(m[1])) if (bareSibling(sel)) bad.push(sel);
  }
  assert.deepEqual(bad, []);
});
