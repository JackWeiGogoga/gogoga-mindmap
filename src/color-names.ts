/**
 * 颜色的名字（B 站用户反馈：黄色表示「核心观点」、蓝色表示「关键信息」……）。
 * 名字存在插件设置的 colorNames 里，按颜色值（颜色名或 #色值，小写）对应；笔记里还是只存颜色，
 * 改名、换电脑都不动笔记。节点颜色、常用文字颜色各一份（同一个色值在两边可以是不同的意思）
 */

/** 能起名字的两种颜色清单 */
export type NamedColorKind = "node" | "text";

export type ColorNames = Record<NamedColorKind, Record<string, string>>;

/** 名字最长多少字（工具栏提示、图例里放得下） */
export const COLOR_NAME_MAX = 30;

/** 颜色值当键：去空白、小写（#E5484D 和 #e5484d 是同一个） */
export function colorKey(color: string): string {
  return color.trim().toLowerCase();
}

/** 名字整理成一行：换行、多余空白合成一个空格，太长截断 */
export function cleanColorName(name: string): string {
  return [...name.replace(/\s+/g, " ").trim()].slice(0, COLOR_NAME_MAX).join("");
}

/** 设置里读出来的 colorNames：缺的、坏的都补成空的，键统一小写，空名字去掉（老设置没有这一项） */
export function cleanColorNames(raw: unknown): ColorNames {
  const out: ColorNames = { node: {}, text: {} };
  if (!raw || typeof raw !== "object") return out;
  for (const kind of ["node", "text"] as const) {
    const m: unknown = (raw as Record<string, unknown>)[kind];
    if (!m || typeof m !== "object") continue;
    for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
      if (typeof v !== "string") continue;
      const key = colorKey(k);
      const name = cleanColorName(v);
      if (key && name) out[kind][key] = name;
    }
  }
  return out;
}

/** 某个颜色的名字，没起过是 "" */
export function colorNameIn(names: ColorNames | null | undefined, kind: NamedColorKind, color: string | null | undefined): string {
  if (!names || !color) return "";
  return names[kind]?.[colorKey(color)] ?? "";
}

/** 起名 / 改名；名字是空的就是去掉。返回新的一份，不改原来的 */
export function withColorName(names: ColorNames, kind: NamedColorKind, color: string, name: string): ColorNames {
  const next: ColorNames = { node: { ...names.node }, text: { ...names.text } };
  const key = colorKey(color);
  const clean = cleanColorName(name);
  if (clean) next[kind][key] = clean;
  else delete next[kind][key];
  return next;
}

/** 清单里一个颜色换成了另一个：名字跟着走（新颜色原来的名字被盖掉）；换成同一个颜色不变 */
export function moveColorName(names: ColorNames, kind: NamedColorKind, from: string, to: string): ColorNames {
  const name = colorNameIn(names, kind, from);
  if (!name || colorKey(from) === colorKey(to)) return names;
  return withColorName(withColorName(names, kind, from, ""), kind, to, name);
}

/**
 * 图例：图里用到的、起了名字的节点颜色。先按设置里清单的顺序，清单外的（色板里选的）按在图里第一次出现的顺序
 */
export function legendEntries(names: ColorNames | null | undefined, palette: readonly string[], used: Iterable<string>): { color: string; name: string }[] {
  const seen = new Set<string>();
  const usedKeys: string[] = [];
  for (const c of used) {
    const k = colorKey(c);
    if (!seen.has(k)) {
      seen.add(k);
      usedKeys.push(k);
    }
  }
  const order = [...palette.map(colorKey).filter((k) => seen.has(k)), ...usedKeys.filter((k) => !palette.some((p) => colorKey(p) === k))];
  const out: { color: string; name: string }[] = [];
  for (const k of order) {
    const name = colorNameIn(names, "node", k);
    if (name && !out.some((e) => e.color === k)) out.push({ color: k, name });
  }
  return out;
}

// 界面各处（工具栏提示、菜单、色板）取名字用：插件加载时把设置接上，没接上（测试、表格插件）就是没有名字
let source: () => ColorNames | null = () => null;

export function useColorNames(get: () => ColorNames | null): void {
  source = get;
}

export function colorName(kind: NamedColorKind, color: string | null | undefined): string {
  return colorNameIn(source(), kind, color);
}

/** 现在设置里的全部名字（图例用） */
export function colorNamesNow(): ColorNames | null {
  return source();
}
