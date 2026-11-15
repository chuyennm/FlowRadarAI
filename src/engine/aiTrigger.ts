/**
 * Event-driven AI throttle: only spend Gemini tokens when the macro picture actually changed.
 */
import type { AiAnalysis, Quote, RegimeId } from '../types';
import { EQUITY_WEIGHTS } from './regimeEngine.ts';

export const AI_MAX_AGE_MS = 4 * 3600_000;
export const SHOCK = { DXY: 0.8, XAU: 2.0, EQ: 2.0, BTC: 4.0 } as const;

export type TriggerDecision =
  | { run: true; reason: string; code: 'first' | 'regime' | 'shock' | 'stale' | 'manual' }
  | { run: false; reason: string; code: 'cached' | 'nokey' };

export function captureLevels(quotes: Record<string, Quote | undefined>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of ['DXY', 'XAU', 'BTC', ...Object.keys(EQUITY_WEIGHTS)]) {
    const p = quotes[id]?.price;
    if (Number.isFinite(p)) out[id] = p as number;
  }
  return out;
}

export function movesSince(last: Record<string, number>, quotes: Record<string, Quote | undefined>) {
  const pct = (id: string) => {
    const a = last[id], b = quotes[id]?.price;
    return a && b ? (b / a - 1) * 100 : 0;
  };
  let eq = 0, w = 0;
  for (const [id, wt] of Object.entries(EQUITY_WEIGHTS)) {
    if (last[id] && quotes[id]) { eq += pct(id) * wt; w += wt; }
  }
  return { DXY: pct('DXY'), XAU: pct('XAU'), BTC: pct('BTC'), EQ: w ? eq / w : 0 };
}

const LABEL: Record<keyof typeof SHOCK, string> = { DXY: 'DXY', XAU: 'Vàng', EQ: 'Chứng khoán', BTC: 'BTC' };

export function decideAiRun(opts: {
  hasKey: boolean;
  last: AiAnalysis | null;
  regime: RegimeId;
  quotes: Record<string, Quote | undefined>;
  now?: number;
}): TriggerDecision {
  const { hasKey, last, regime, quotes, now = Date.now() } = opts;
  if (!hasKey) return { run: false, code: 'nokey', reason: 'Chưa có Gemini API key' };
  if (!last) return { run: true, code: 'first', reason: 'Lần phân tích đầu tiên' };
  if (last.regime !== regime) return { run: true, code: 'regime', reason: `Đổi pha: ${last.regime} → ${regime}` };
  const mv = movesSince(last.levels ?? {}, quotes);
  for (const k of Object.keys(SHOCK) as (keyof typeof SHOCK)[]) {
    if (Math.abs(mv[k]) >= SHOCK[k]) {
      return { run: true, code: 'shock', reason: `Cú sốc ${LABEL[k]} ${mv[k] >= 0 ? '+' : ''}${mv[k].toFixed(2)}% từ lần phân tích trước` };
    }
  }
  if (now - last.createdAt > AI_MAX_AGE_MS) return { run: true, code: 'stale', reason: 'Nhận định cũ hơn 4 giờ' };
  return { run: false, code: 'cached', reason: 'Dòng tiền chưa đổi pha' };
}
