/**
 * Tiny promise-based IndexedDB wrapper (no deps).
 * Stores: kv (snapshot, settings), analyses (AI briefs keyed by id), regimes (timeline).
 */
import type { AiAnalysis, RegimeId, Snapshot } from '../types';

const DB_NAME = 'flowradar';
const DB_VERSION = 1;
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('analyses')) {
        db.createObjectStore('analyses', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('regimes')) db.createObjectStore('regimes', { keyPath: 'at' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbp.catch(() => (dbp = null));
  return dbp;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

const safe = async <T>(p: Promise<T>, fallback: T): Promise<T> => {
  try { return await p; } catch { return fallback; }
};

export const kvGet = <T>(key: string) => safe(tx<T | undefined>('kv', 'readonly', (s) => s.get(key)), undefined);
export const kvSet = (key: string, val: unknown) => safe(tx('kv', 'readwrite', (s) => s.put(val, key)), undefined);

export const getCachedSnapshot = () => kvGet<Snapshot>('snapshot');
export const saveSnapshot = (s: Snapshot) => kvSet('snapshot', s);

export async function saveAnalysis(a: AiAnalysis) {
  await safe(tx('analyses', 'readwrite', (s) => s.put(a)), undefined);
  // keep last 30 briefs
  const all = await listAnalyses(100);
  for (const old of all.slice(30)) await safe(tx('analyses', 'readwrite', (s) => s.delete(old.id)), undefined);
}

export async function listAnalyses(limit = 20): Promise<AiAnalysis[]> {
  const all = await safe(tx<AiAnalysis[]>('analyses', 'readonly', (s) => s.getAll()), []);
  return all.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
}

export const latestAnalysis = async () => (await listAnalyses(1))[0] ?? null;

export interface RegimePoint { at: number; regime: RegimeId; confidence: number }

/** Append to the regime timeline only when the regime changes (or every 3h as a heartbeat). */
export async function recordRegime(p: RegimePoint): Promise<RegimePoint[]> {
  const list = await regimeTimeline();
  const last = list.at(-1);
  if (!last || last.regime !== p.regime || p.at - last.at > 3 * 3600_000) {
    await safe(tx('regimes', 'readwrite', (s) => s.put(p)), undefined);
    list.push(p);
  }
  const cut = Date.now() - 14 * 86400_000;
  for (const old of list.filter((x) => x.at < cut)) await safe(tx('regimes', 'readwrite', (s) => s.delete(old.at)), undefined);
  return list.filter((x) => x.at >= cut);
}

export const regimeTimeline = () =>
  safe(tx<RegimePoint[]>('regimes', 'readonly', (s) => s.getAll()), []).then((l) => l.sort((a, b) => a.at - b.at));
