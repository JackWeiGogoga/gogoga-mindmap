/**
 * 复习视图在窄屏（手机）下不应被单行路径面包屑撑出横向滚动条：
 * - .ggmm-rv-study 必须显式指定 grid-template-columns: minmax(0, 1fr)
 * - .is-mobile .ggmm-rv-grades 四列必须使用 minmax(0, 1fr)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("复习视图网格列与手机端评分栏均允许收缩，避免横向溢出", () => {
  const css = readFileSync("styles.css", "utf8");
  const studyRule = css.match(/\.ggmm-rv-study\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(studyRule, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);

  const mobileGradesRule = css.match(/\.is-mobile\s+\.ggmm-rv-grades\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(mobileGradesRule, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
});
