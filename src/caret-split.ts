/**
 * 编辑节点时在光标处拆开（Tab = 后半段成子节点，⌘↵ = 后半段成下一个兄弟节点；小红书 zy 反馈，和 XMind 一样）。
 * 纯文字处理，不依赖 obsidian，单测从这里 import。
 */
import { balancedSlice } from "./live-preview";

/** 整体不能从中间切开的写法：链接、双链、图片、公式、行内代码、HTML 标签本身 */
const ATOM_RE = /!?\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)|\$\$[^$]*\$\$|\$[^$\n]+\$|`[^`\n]+`|<[^<>\n]*>/g;

/**
 * 编辑框文字 text 在光标 pos 处拆成前后两段。光标落在链接、公式这些整体里面时挪到它后面再切；
 * 落在颜色、粗体这些格式里面时两段各自补全标记（balancedSlice），拆完两边都还是那个格式。
 * 后半段没有字（光标在末尾，或后面只剩空白、空标签）、前半段没有字（光标在开头）时返回 null：不拆，照旧新建空节点
 */
export function splitAtCaret(text: string, pos: number): { head: string; tail: string } | null {
  for (const m of text.matchAll(ATOM_RE)) {
    const a = m.index ?? 0;
    const b = a + m[0].length;
    if (pos > a && pos < b) {
      pos = b;
      break;
    }
  }
  const head = balancedSlice(text, 0, pos);
  const tail = balancedSlice(text, pos, text.length);
  if (!visible(head) || !visible(tail)) return null;
  return { head, tail };
}

/** 去掉标签和空白后还有字 */
function visible(s: string): boolean {
  return s.replace(/<[^<>]*>/g, "").trim() !== "";
}
