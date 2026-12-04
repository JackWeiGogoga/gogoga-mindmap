/**
 * 大图节点尺寸的本机缓存（IndexedDB，每个库一份，不进库文件、不跟着同步：不同设备字体不一样，量出来的大小也不一样）。
 * 每张图一条：{ path, env, sizes, t }。env 是会影响节点大小的环境（插件版本、设置、主题、CSS 片段），对不上整条不用。
 * 打开文件前先 preload 读进内存，画布第一次排版时同步取。
 */
type Sizes = Record<string, [number, number]>;
interface Row {
  path: string;
  env: string;
  sizes: Sizes;
  t: number;
}

const STORE = "maps";
/** 最多记这么多张图，多了丢最久没打开的 */
const MAX_MAPS = 300;

export class SizeCacheDB {
  private db: Promise<IDBDatabase | null> | null = null;
  private mem = new Map<string, Row>();

  constructor(private readonly name: string) {}

  private open(): Promise<IDBDatabase | null> {
    if (this.db) return this.db;
    this.db = new Promise((resolve) => {
      try {
        const req = indexedDB.open(this.name, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "path" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.db;
  }

  /** 读进内存（最多等 300ms，读不到就当没有，不耽误打开） */
  async preload(path: string): Promise<void> {
    if (this.mem.has(path)) return;
    const read = (async () => {
      const db = await this.open();
      if (!db) return;
      const row = await new Promise<Row | undefined>((resolve) => {
        try {
          const req = db.transaction(STORE, "readonly").objectStore(STORE).get(path);
          req.onsuccess = () => resolve(req.result as Row | undefined);
          req.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      });
      if (row) this.mem.set(path, row);
    })();
    await Promise.race([read, new Promise<void>((r) => window.setTimeout(r, 300))]);
  }

  get(path: string, env: string): Sizes | null {
    const row = this.mem.get(path);
    return row && row.env === env ? row.sizes : null;
  }

  put(path: string, env: string, sizes: Sizes): void {
    const row: Row = { path, env, sizes, t: Date.now() };
    this.mem.set(path, row);
    void this.open().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        store.put(row);
        // 太多了：按最后保存时间丢掉最老的
        const all = store.getAll();
        all.onsuccess = () => {
          const rows = (all.result as Row[]).sort((a, b) => b.t - a.t);
          for (const old of rows.slice(MAX_MAPS)) store.delete(old.path);
        };
      } catch {
        // 存不下就算了，下次打开重新量
      }
    });
  }

  /** 改名、移动：缓存跟着走 */
  async rename(from: string, to: string): Promise<void> {
    await this.preload(from);
    const row = this.mem.get(from);
    if (row) {
      this.mem.delete(from);
      this.put(to, row.env, row.sizes);
    }
    await this.open().then((db) => {
      if (!db) return;
      try {
        db.transaction(STORE, "readwrite").objectStore(STORE).delete(from);
      } catch {
        // 忽略
      }
    });
  }
}
