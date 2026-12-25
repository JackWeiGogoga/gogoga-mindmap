/**
 * 复习数据：一个牌组（一张脑图）一个 JSON，放在插件文件夹的 review/ 下，按牌组 id 命名（改名、挪文件夹不受影响）。
 * 每复习一张只改这一个文件，两台设备同一天复习不同的图不会冲突。读写交给宿主（Obsidian 的 adapter），单测里用内存。
 */
import { type CardRecord, dayNumber, State, type Grade } from "./schedule";

/** 一次评分的记录（统计、每天上限、撤销用） */
export interface LogEntry {
  /** 卡片 id */
  c: string;
  /** 评分时刻（毫秒） */
  t: number;
  /** 评分 1～4 */
  r: Grade;
  /** 评分前的状态（新卡、学习中……）：算「今天学了几张新卡、复习了几张」 */
  st: State;
  /** 这张卡用了多少毫秒 */
  ms?: number;
}

export interface DeckData {
  v: 1;
  /** 最后一次见到的笔记路径（只做提示，认牌组靠 id） */
  path: string;
  cards: Record<string, CardRecord>;
  log: LogEntry[];
  /** 零侵入锚点卡片（t:/p:）的双指纹：[上下文指纹, 答案指纹]，用于在改错别字后无损继承排期 */
  fp?: Record<string, [string, string]>;
}

export interface StoreIO {
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  list(): Promise<string[]>;
}

/** 复习记录最多留多少条（一条约 50 字节，十万条 5MB）；超了丢最旧的 */
const MAX_LOG = 100_000;

export function emptyDeck(path: string): DeckData {
  return { v: 1, path, cards: {}, log: [] };
}

export function parseDeck(text: string | null, path: string): DeckData {
  if (!text) return emptyDeck(path);
  try {
    const raw = JSON.parse(text) as Partial<DeckData>;
    let fp: Record<string, [string, string]> | undefined;
    if (raw.fp && typeof raw.fp === "object" && !Array.isArray(raw.fp)) {
      const cleaned: Record<string, [string, string]> = {};
      for (const [k, v] of Object.entries(raw.fp)) {
        if (Array.isArray(v) && typeof v[0] === "string" && typeof v[1] === "string") cleaned[k] = [v[0], v[1]];
      }
      if (Object.keys(cleaned).length) fp = cleaned;
    }
    return {
      v: 1,
      path: typeof raw.path === "string" ? raw.path : path,
      cards: raw.cards && typeof raw.cards === "object" ? raw.cards : {},
      log: Array.isArray(raw.log) ? raw.log.filter((e) => e && typeof e.c === "string" && typeof e.t === "number") : [],
      ...(fp ? { fp } : {}),
    };
  } catch {
    return emptyDeck(path);
  }
}

function isAnchorId(id: string): boolean {
  return id.startsWith("t:") || id.startsWith("p:");
}

function prefixOf(id: string): string {
  return id.slice(0, 2);
}

/**
 * 双指纹软迁移：当用户修改了表格行/正文段落里的错别字导致新锚点 ID 未命中旧 key 时，
 * 按「同前缀（t:/p:）且严格一对一唯一」先匹配上下文指纹、再匹配答案指纹，将旧排期与日志迁移至新 key。
 */
export function reconcileFingerprints(deck: DeckData, active: { id: string; ctxFp: string; ansFp: string }[]): boolean {
  if (!active.length) return false;
  const activeIds = new Set(active.map((a) => a.id));
  const unmatchedActive = active.filter((a) => !(a.id in deck.cards));
  const fpMap = deck.fp ?? {};
  const orphans = Object.keys(deck.cards).filter((id) => isAnchorId(id) && !activeIds.has(id) && id in fpMap);
  let changed = false;

  const migratePair = (oldId: string, a: { id: string; ctxFp: string; ansFp: string }) => {
    deck.cards[a.id] = deck.cards[oldId];
    delete deck.cards[oldId];
    for (const e of deck.log) {
      if (e.c === oldId) e.c = a.id;
    }
    if (deck.fp) {
      delete deck.fp[oldId];
      deck.fp[a.id] = [a.ctxFp, a.ansFp];
    } else {
      deck.fp = { [a.id]: [a.ctxFp, a.ansFp] };
    }
    changed = true;
  };

  const remActive = new Set(unmatchedActive);
  const remOrphans = new Set(orphans);

  const runPass = (pickIndex: 0 | 1) => {
    if (!remActive.size || !remOrphans.size) return;
    const activeByKey = new Map<string, { id: string; ctxFp: string; ansFp: string }[]>();
    const orphanByKey = new Map<string, string[]>();
    for (const a of remActive) {
      const k = `${prefixOf(a.id)}|${pickIndex === 0 ? a.ctxFp : a.ansFp}`;
      const list = activeByKey.get(k);
      if (list) list.push(a);
      else activeByKey.set(k, [a]);
    }
    for (const oldId of remOrphans) {
      const k = `${prefixOf(oldId)}|${fpMap[oldId][pickIndex]}`;
      const list = orphanByKey.get(k);
      if (list) list.push(oldId);
      else orphanByKey.set(k, [oldId]);
    }
    for (const [k, aList] of activeByKey) {
      const oList = orphanByKey.get(k);
      if (aList.length !== 1 || !oList || oList.length !== 1) continue;
      const a = aList[0];
      const oldId = oList[0];
      migratePair(oldId, a);
      remActive.delete(a);
      remOrphans.delete(oldId);
    }
  };

  // 第 1 轮：严格唯一的上下文指纹（修复答案错字）
  runPass(0);
  // 第 2 轮：严格唯一的答案指纹（修复题干/其他列错字）
  runPass(1);

  // 同步当前已存在卡片的指纹记录
  for (const a of active) {
    if (!(a.id in deck.cards)) continue;
    const cur = deck.fp?.[a.id];
    if (!cur || cur[0] !== a.ctxFp || cur[1] !== a.ansFp) {
      (deck.fp ??= {})[a.id] = [a.ctxFp, a.ansFp];
      changed = true;
    }
  }
  return changed;
}

export class ReviewStore {
  private decks = new Map<string, DeckData>();
  private loading = new Map<string, Promise<DeckData>>();
  private writing = new Map<string, Promise<void>>();

  constructor(private io: StoreIO) {}

  async deck(id: string, path: string): Promise<DeckData> {
    const have = this.decks.get(id);
    if (have) return have;
    let p = this.loading.get(id);
    if (!p) {
      p = this.io.read(`${id}.json`).then((text) => {
        const d = parseDeck(text, path);
        this.decks.set(id, d);
        this.loading.delete(id);
        return d;
      });
      this.loading.set(id, p);
    }
    return p;
  }

  /** 已经读进来的（同步拿，算状态栏数字用；没读过的返回 null） */
  cached(id: string): DeckData | null {
    return this.decks.get(id) ?? null;
  }

  /** 写回：同一个牌组排队写，后一次带的是最新内容 */
  save(id: string): Promise<void> {
    const d = this.decks.get(id);
    if (!d) return Promise.resolve();
    if (d.log.length > MAX_LOG) d.log.splice(0, d.log.length - MAX_LOG);
    const prev = this.writing.get(id) ?? Promise.resolve();
    const next = prev.then(() => this.io.write(`${id}.json`, JSON.stringify(d)));
    this.writing.set(id, next.catch(() => undefined));
    return next;
  }

  /** 所有复习数据文件：牌组 id → 记下的笔记路径（移出复习再加回来时按路径找回原来的牌组） */
  async index(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const name of await this.io.list()) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -5);
      const d = this.decks.get(id) ?? parseDeck(await this.io.read(name), "");
      if (d.path) out.set(id, d.path);
    }
    return out;
  }

  /** 文件被别处改了（同步进来）：扔掉缓存，下次重读 */
  forget(id: string): void {
    this.decks.delete(id);
  }
}

/** 这个牌组今天已经学了几张新卡、复习了几张（按评分前的状态，同一张卡只算一次） */
export function todayCounts(d: DeckData, now: number, startHour: number): { newDone: number; reviewDone: number } {
  const today = dayNumber(now, startHour);
  const fresh = new Set<string>();
  const reviewed = new Set<string>();
  for (let i = d.log.length - 1; i >= 0; i--) {
    const e = d.log[i];
    if (dayNumber(e.t, startHour) !== today) {
      if (e.t < now) break;
      continue;
    }
    if (e.st === State.New) fresh.add(e.c);
    else if (e.st === State.Review) reviewed.add(e.c);
  }
  return { newDone: fresh.size, reviewDone: reviewed.size };
}
