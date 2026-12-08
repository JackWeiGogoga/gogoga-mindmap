/**
 * 把节点里的图片单独拖到别的节点（或者同一个节点文字的另一边）：只改节点文字里那一段 `![[图|宽]]` / `![](…)`。
 * 节点里的图片整块显示（display: block），写在文字前面就在文字上面，写在后面就在下面（群友 12-08）
 */

import { splitMarkers } from "./inline";

const BR_END = /<br\s*\/?>$/i;
const BR_START = /^<br\s*\/?>/i;
const BLOCK_ID = /\s+\^[A-Za-z0-9-]+$/;

export type Side = "top" | "bottom";

/** 去掉第 nth 个（从 0 数）raw；前后多出来的空格、换行一起收掉。找不到返回 null */
export function takeImage(text: string, raw: string, nth = 0): string | null {
  let at = -1;
  let from = 0;
  for (let k = 0; k <= nth; k++) {
    at = text.indexOf(raw, from);
    if (at < 0) return null;
    from = at + raw.length;
  }
  let before = text.slice(0, at).replace(/[ \t]+$/, "");
  let after = text.slice(at + raw.length).replace(/^[ \t]+/, "");
  if (BR_END.test(before) && BR_START.test(after)) after = after.replace(BR_START, "").replace(/^[ \t]+/, "");
  if (!before.trim()) after = after.replace(BR_START, "").replace(/^[ \t]+/, "");
  if (!after.trim()) before = before.replace(BR_END, "").replace(/[ \t]+$/, "");
  const sep = before && after && !BR_END.test(before) && !BR_START.test(after) ? " " : "";
  return (before + sep + after).trim();
}

/** 把 raw 放到文字上面（任务框、标记后面，文字前面）或下面（块标识前面） */
export function putImage(text: string, raw: string, side: Side): string {
  if (!text.trim()) return raw;
  if (side === "bottom") {
    const m = BLOCK_ID.exec(text);
    const body = (m ? text.slice(0, m.index) : text).replace(/\s+$/, "");
    return `${body} ${raw}${m ? m[0] : ""}`;
  }
  const task = /^\[( |x|X)\]\s+/.exec(text);
  let head = task ? task[0] : "";
  let rest = text.slice(head.length);
  const { markers, rest: after } = splitMarkers(rest);
  if (markers.length) {
    head += rest.slice(0, rest.length - after.length);
    rest = after;
  }
  rest = rest.replace(/^\s+/, "");
  return head + raw + (rest ? ` ${rest}` : "");
}

/** 同一个节点里换一边：拿掉再放 */
export function moveImageWithin(text: string, raw: string, nth: number, side: Side): string | null {
  const taken = takeImage(text, raw, nth);
  return taken === null ? null : putImage(taken, raw, side);
}
