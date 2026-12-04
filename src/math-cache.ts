/**
 * 公式渲染缓存：同一段 tex 只调一次 MathJax，之后克隆第一次的结果。
 * 公式多的大图里同一个公式会出现很多次（变量名、常用式子），大图上滚来滚去节点反复建出来时也不用重算。
 * MathJax CHTML 的样式表是全局的（finishRenderMath 写进去），克隆出来的元素显示完全一样；尺寸用 em，跟字号走，和缓存无关。
 */
export class MathCache<T extends { cloneNode(deep: boolean): unknown }> {
  private map = new Map<string, T>();
  constructor(private readonly limit = 4000) {}

  /** 有缓存就克隆一份；没有就用 render 渲染、存下原件、交出克隆（原件不进页面，免得被别的节点挪走） */
  get(tex: string, render: (tex: string) => T | null): T | null {
    const hit = this.map.get(tex);
    if (hit) {
      // 最近用过的挪到最后，淘汰时先丢最久没用的
      this.map.delete(tex);
      this.map.set(tex, hit);
      return hit.cloneNode(true) as T;
    }
    const made = render(tex);
    if (!made) return null;
    this.map.set(tex, made);
    if (this.map.size > this.limit) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    return made.cloneNode(true) as T;
  }

  get size(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }
}
