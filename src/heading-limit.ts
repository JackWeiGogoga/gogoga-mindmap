/**
 * 标题最多几级：平时 6（Obsidian 自己只认 1～6 个 #）；装了 Extended Headings 并开着时，
 * 跟它设置里的最大级数（7～12），7～N 个 # 也算标题。宿主启动时挂上 get，核心代码只调 maxHeading()。
 * 没开它时 7 个 # 开头的行照旧是普通文字，和 Obsidian 一致，已有笔记的解析不变
 */
export const headingLimit: { get: () => number } = { get: () => 6 };

export function maxHeading(): number {
  const n = Math.floor(Number(headingLimit.get()));
  return n >= 6 && n <= 12 ? n : 6;
}

const cache = new Map<string, RegExp>();
/** 按当前级数造正则：src 里的 {H} 换成 1,N（比如 "#{H}" → "#{1,12}"），按 flags 缓存 */
export function headingRe(src: string, flags = ""): RegExp {
  const key = `${maxHeading()}\u0000${flags}\u0000${src}`;
  let re = cache.get(key);
  if (!re) {
    re = new RegExp(src.split("{H}").join(`{1,${maxHeading()}}`), flags);
    cache.set(key, re);
  }
  return re;
}
