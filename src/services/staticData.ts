/**
 * Server-built static datasets that change slowly (history.json, fed.json).
 * Fetched after first paint, cached in IndexedDB for offline use.
 */
import { kvGet, kvSet } from './indexedDbCache';
import type { History } from '../engine/trackRecord';
import type { GoldData } from '../engine/goldAnalysis';
import type { FundsData } from '../engine/goldFunds';
import type { CycleState, FedPhaseId } from '../engine/fedCycle';

export interface Agg { avg: number; up: number; n: number }
export interface FedData {
  v: number;
  updatedAt: number;
  current: CycleState & {
    rangeLow: number | null;
    y2: { d: string; v: number };
    spread: number;
    market: { id: 'HIKES' | 'CUTS' | 'HOLD'; vi: string; tone: string };
    curve: { d: string; v: number; minLast24m: number };
    cpi: { d: string; v: number };
    corePce: { d: string; v: number };
    unrate: { d: string; v: number; chg12m: number };
    sahm: number | null;
    inRecession: boolean;
  };
  stats: { phase: FedPhaseId; months: number; spx12: Agg | null; spx24: Agg | null; gold12: Agg | null; recession24: number | null }[];
  cycles: { dir: 1 | -1; start: string; end: string; from: number; to: number; moves: number; bp: number; spx12: number | null; spx24: number | null; recession: boolean }[];
  /** [yyyy-mm, policy rate, 2Y, recession 0/1, phase] */
  chart: [string, number, number | null, 0 | 1, FedPhaseId | null][];
  /** every target change since 2015: [date, bp] */
  moves?: [string, number][];
  sources: string;
}

export interface ChartData { v: number; tf: '1d' | '1h'; updatedAt: number; series: Record<string, [string | number, number][]> }

/** bars: [time, open, high, low, close] */
export interface OhlcData { v: number; tf: '1d' | '1h'; updatedAt: number; series: Record<string, [string | number, number, number, number, number][]> }

export type StaticName = 'gold' | 'gold-funds' | 'history' | 'fed' | 'chart-1d' | 'chart-1h' | 'chart-1d-ohlc' | 'chart-1h-ohlc';
export type StaticMap = {
  gold: GoldData; 'gold-funds': FundsData; history: History; fed: FedData; 'chart-1d': ChartData; 'chart-1h': ChartData; 'chart-1d-ohlc': OhlcData; 'chart-1h-ohlc': OhlcData;
};
type Map = StaticMap;

/** latest copy for non-React callers (Gemini payload) */
export const latest: Partial<Map> = {};

export async function loadStatic<K extends StaticName>(name: K): Promise<Map[K] | null> {
  const key = `static:${name}`;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}data/${name}.json?t=${Math.floor(Date.now() / 600_000)}`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    const j = (await r.json()) as Map[K];
    void kvSet(key, j);
    latest[name] = j;
    return j;
  } catch {
    const c = (await kvGet<Map[K]>(key)) ?? null;
    if (c) latest[name] = c;
    return c;
  }
}
