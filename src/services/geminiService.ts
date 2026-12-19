/**
 * Gemini client — 100% browser-side BYOK. The key lives in localStorage and is sent ONLY to
 * generativelanguage.googleapis.com (header x-goog-api-key, never in the URL).
 */
import { latest } from './staticData';
import type { AiAnalysis, ChatMsg, MarketState, RegimeResult } from '../types';
import { BY_ID, INSTRUMENTS } from './marketDataService';
import { REGIMES } from '../engine/regimeCopy';
import { captureLevels } from '../engine/aiTrigger';
import { snapshotHash } from '../engine/regimeEngine';
import { saveAnalysis } from './indexedDbCache';
import { evaluatePatterns } from '../engine/patterns';

const API = 'https://generativelanguage.googleapis.com/v1beta';
const LS_KEY = 'fr_gemini_key';
const LS_MODEL = 'fr_gemini_model';
const LS_AUTO = 'fr_ai_auto';

export const DEFAULT_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3-flash-preview'];

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ }
  },
};

export const settings = {
  getKey: () => ls.get(LS_KEY) ?? '',
  setKey: (k: string) => ls.set(LS_KEY, k.trim() || null),
  getModel: () => ls.get(LS_MODEL) ?? DEFAULT_MODELS[0],
  setModel: (m: string) => ls.set(LS_MODEL, m),
  getAuto: () => ls.get(LS_AUTO) !== '0',
  setAuto: (v: boolean) => ls.set(LS_AUTO, v ? '1' : '0'),
};

export class GeminiError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

function friendly(status: number, body: string): string {
  if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(body)) return 'API key không hợp lệ. Kiểm tra lại trong Cài đặt.';
  if (status === 403) return 'API key không có quyền dùng Gemini API (403).';
  if (status === 404) return 'Model không tồn tại hoặc key không được dùng model này (404). Thử chọn model khác.';
  if (status === 429) return 'Hết hạn mức miễn phí / quá nhiều yêu cầu (429). Thử lại sau ít phút.';
  if (status >= 500) return 'Máy chủ Gemini đang bận, thử lại sau.';
  return `Lỗi Gemini ${status}: ${body.slice(0, 160)}`;
}

function thinkingFor(model: string): Record<string, unknown> | undefined {
  if (/2\.5-flash/.test(model)) return { thinkingBudget: 0 }; // flash: disable thinking → fewer tokens, faster
  if (/^gemini-3/.test(model)) return { thinkingLevel: 'low' };
  return undefined;
}

interface GenOpts {
  system: string;
  contents: { role: 'user' | 'model'; parts: { text: string }[] }[];
  maxTokens?: number;
  temperature?: number;
  onChunk?: (fullText: string) => void;
  signal?: AbortSignal;
}

interface GenResult { text: string; usage?: { promptTokenCount?: number; candidatesTokenCount?: number } }

async function generate(opts: GenOpts, withThinking = true): Promise<GenResult> {
  const key = settings.getKey();
  if (!key) throw new GeminiError('Chưa có Gemini API key');
  const model = settings.getModel();
  const thinking = withThinking ? thinkingFor(model) : undefined;
  const body = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: opts.contents,
    generationConfig: {
      temperature: opts.temperature ?? 0.35,
      maxOutputTokens: opts.maxTokens ?? 700,
      ...(thinking ? { thinkingConfig: thinking } : {}),
    },
  };
  const stream = !!opts.onChunk;
  const url = `${API}/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
    signal: opts.signal,
  });
  if (!r.ok) {
    const t = await r.text();
    // Some models reject thinkingConfig → retry once without it
    if (r.status === 400 && thinking && /thinking/i.test(t)) return generate(opts, false);
    throw new GeminiError(friendly(r.status, t), r.status);
  }

  type Chunk = { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]; usageMetadata?: GenResult['usage'] };
  const take = (c: Chunk) => (c.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');

  if (!stream) {
    const j = (await r.json()) as Chunk;
    return { text: take(j).trim(), usage: j.usageMetadata };
  }
  const reader = r.body!.getReader();
  const dec = new TextDecoder();
  let buf = '', full = '', usage: GenResult['usage'];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      try {
        const c = JSON.parse(line.slice(5)) as Chunk;
        full += take(c);
        usage = c.usageMetadata ?? usage;
        opts.onChunk!(full);
      } catch { /* partial line */ }
    }
  }
  return { text: full.trim(), usage };
}

/** ~180-token compressed market state. Every number the model needs, nothing it doesn't. */
export function compactPayload(state: MarketState, r: RegimeResult): string {
  const q = state.snapshot.quotes;
  const p = (id: string, d?: number) => {
    const x = q[id];
    const inst = BY_ID[id];
    if (!x) return `${id} n/a`;
    const dd = d ?? Math.min(inst.decimals, 2);
    const ch = inst.kind === 'yield' ? `${(x.changePct * 100).toFixed(0)}bp` : `${x.changePct >= 0 ? '+' : ''}${x.changePct.toFixed(2)}%`;
    const w = x.change7d == null ? '' : inst.kind === 'yield' ? ` 7d${(x.change7d * 100).toFixed(0)}bp` : ` 7d${x.change7d >= 0 ? '+' : ''}${x.change7d.toFixed(1)}%`;
    return `${inst.short.replace(/\s/g, '')} ${x.price.toFixed(dd)} ${ch}${w}`;
  };
  const m = r.metrics;
  const eq = INSTRUMENTS.filter((i) => ['americas', 'europe', 'asia'].includes(i.group)).map((i) => p(i.id)).join('; ');
  return [
    `Time ${new Date(state.freshestAt).toISOString().slice(0, 16)}Z`,
    `Engine regime=${r.regime} conf=${r.confidence}% magnet=${r.magnet.id} leader=${r.leader.id} laggard=${r.laggard.id}`,
    `Liquidity: ${p('DXY')}; ${p('US10Y', 3)}; ${p('US02Y', 2)}; 10Y-2Y ${m.spread10y2y.toFixed(0)}bp; ${p('VIX')}; ${p('USDJPY')}`,
    `Equities(composite ${m.equities.toFixed(2)}%): ${eq}`,
    `Commod: ${p('XAU', 0)}; ${p('BRENT')}`,
    `Crypto: ${p('BTC', 0)}; ${p('ETH', 0)}; ${p('USDTD', 2)}`,
    `FlowZ: ${r.flows.map((f) => `${f.id}${f.z >= 0 ? '+' : ''}${f.z.toFixed(1)}`).join(' ')}`,
    `Patterns: ${evaluatePatterns(q).filter((x) => x.result.active).map((x) => x.id).join(',') || 'none'}`,
    `USD red news next 7d: ${
      (state.snapshot.calendar?.events ?? [])
        .filter((e) => e.country === 'USD' && e.impact === 'High' && e.t > Date.now() && e.t < Date.now() + 7 * 86400_000)
        .slice(0, 4)
        .map((e) => `${e.title} ${new Date(e.t).toISOString().slice(5, 16)}Z f${e.forecast || '?'} p${e.previous || '?'}`)
        .join('; ') || 'none'
    }`,
    fedLine(),
    vnLine(state),
  ].filter(Boolean).join('\n');
}

function fedLine() {
  const f = latest.fed?.current;
  if (!f) return '';
  return `Fed cycle: phase=${f.phase} rate=${f.rate}% last=${f.lastMove?.bp}bp@${f.lastMove?.d} cycleMoves=${f.moves} 2Y-FF=${f.spread} CPI=${f.cpi.v}% corePCE=${f.corePce.v}% UR=${f.unrate.v}% sahm=${f.sahm} 10Y2Y=${f.curve.v}`;
}

function vnLine(state: MarketState) {
  const v = state.snapshot.vn;
  if (!v) return '';
  const net5 = (v.foreign?.rows ?? []).slice(-5).reduce((s, r) => s + r.net, 0);
  return `Vietnam: USDVND VCB sell ${v.vcb?.sell ?? '?'} 7d ${v.usdvnd?.change7d?.toFixed(2) ?? '?'}%; SJC premium ${v.premium?.pct ?? '?'}%; foreign net 5d ${(net5 / 1e9).toFixed(0)}bn VND`;
}

const BRIEF_SYSTEM = `Bạn là chiến lược gia vĩ mô cấp tổ chức (institutional macro strategist), chuyên theo dõi dòng tiền liên thị trường.
Phân tích dữ liệu được cung cấp (đã nén). Chỉ dùng số liệu có trong dữ liệu, không bịa tin tức.
Trả lời bằng TIẾNG VIỆT, giọng văn sắc gọn như bản tin quỹ đầu tư, tối đa 170 từ, đúng 3 gạch đầu dòng theo mẫu:
- **Bản chất dòng tiền:** tiền đang rút về USD hay chảy vào kênh nào, có đồng thuận với nhận định engine không.
- **Điểm bất thường:** tương quan/phân kỳ đáng chú ý nhất giữa DXY, Trái phiếu, Vàng, Chứng khoán, BTC (nêu số).
- **Kịch bản & mốc đảo chiều:** mốc chỉ số cụ thể (giá/lợi suất) báo hiệu pha hiện tại kết thúc.
Không thêm lời mở đầu hay kết luận, không khuyến nghị mua bán cụ thể.`;

export async function runBrief(
  state: MarketState,
  r: RegimeResult,
  trigger: string,
  onChunk?: (t: string) => void,
  signal?: AbortSignal,
): Promise<AiAnalysis> {
  const payload = compactPayload(state, r);
  const res = await generate({
    system: BRIEF_SYSTEM,
    contents: [{ role: 'user', parts: [{ text: payload }] }],
    maxTokens: 600,
    onChunk,
    signal,
  });
  if (!res.text) throw new GeminiError('Gemini không trả về nội dung');
  const a: AiAnalysis = {
    id: `${Date.now()}`,
    createdAt: Date.now(),
    regime: r.regime,
    metrics: r.metrics,
    hash: snapshotHash(r.metrics),
    levels: captureLevels(state.snapshot.quotes),
    model: settings.getModel(),
    text: res.text,
    trigger,
    tokens: { prompt: res.usage?.promptTokenCount, output: res.usage?.candidatesTokenCount },
  };
  await saveAnalysis(a);
  return a;
}

export async function askQuestion(
  state: MarketState,
  r: RegimeResult,
  history: ChatMsg[],
  question: string,
  onChunk: (t: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const copy = REGIMES[r.regime];
  const system = `Bạn là chuyên gia vĩ mô & dòng tiền toàn cầu, trả lời tiếng Việt ngắn gọn (≤ 180 từ), có số liệu, dùng gạch đầu dòng khi hợp lý.
Bối cảnh thị trường realtime (engine nhận định: ${copy.title} – ${copy.vi}):
${compactPayload(state, r)}
Nếu câu hỏi cần thông tin không có trong dữ liệu (tin tức, sự kiện), hãy nói rõ là suy luận. Không đưa lời khuyên đầu tư cá nhân.`;
  const recent = history.slice(-6).map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
  const res = await generate({
    system,
    contents: [...recent, { role: 'user', parts: [{ text: question }] }],
    maxTokens: 700,
    temperature: 0.5,
    onChunk,
    signal,
  });
  return res.text;
}

export async function listModels(): Promise<string[]> {
  const key = settings.getKey();
  if (!key) throw new GeminiError('Nhập API key trước');
  const r = await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  if (!r.ok) throw new GeminiError(friendly(r.status, await r.text()), r.status);
  const j = (await r.json()) as { models: { name: string; supportedGenerationMethods?: string[] }[] };
  return j.models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => /gemini/.test(n) && !/embedding|image|tts|live|audio/.test(n))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
}

export async function testKey(): Promise<string> {
  const res = await generate({ system: 'Reply with: OK', contents: [{ role: 'user', parts: [{ text: 'ping' }] }], maxTokens: 20 });
  return res.text;
}

// ── Gold desk: multi-timeframe narrative on top of the rule-based numbers ───────────────
const GOLD_SYSTEM = `Bạn là chuyên viên phân tích vàng cho một nhà giao dịch muốn TRÁNH scalp và giao dịch có kỷ luật.
Dữ liệu gồm: số liệu kỹ thuật khung Tháng/Tuần/Ngày do engine tính, kịch bản theo quy tắc, và bối cảnh vĩ mô.
Quy tắc bắt buộc: chỉ dùng các mức giá có trong dữ liệu (không tự bịa mức mới, không bịa tin tức); mọi vùng mua/bán phải ghi kèm điều kiện xác nhận và mức vô hiệu; nếu không có lợi thế rõ ràng thì nói thẳng là đứng ngoài; không khuyên khối lượng hay đòn bẩy; không hứa hẹn xác suất thắng.
Trả lời TIẾNG VIỆT, tối đa 320 từ, đúng các mục sau:
**Bức tranh lớn (Tháng):** ...
**Tuần:** ...
**Ngày:** xu hướng hay đi ngang, ...
**Bối cảnh vĩ mô:** DXY, lợi suất, Fed, dòng tiền quỹ lớn (nếu có), tin sắp ra ảnh hưởng vàng thế nào.
**Kịch bản chính:** vùng – điều kiện – vô hiệu – mục tiêu.
**Kịch bản ngược lại:** điều gì xảy ra thì quan điểm trên sai.
**Nên đứng ngoài khi:** ...
**Góc nhìn phản biện:** 1–2 câu chỉ ra điểm yếu của chính phân tích này.`;

export async function runGold(
  state: MarketState,
  r: RegimeResult,
  goldData: string,
  onChunk?: (t: string) => void,
  signal?: AbortSignal,
) {
  const res = await generate({
    system: GOLD_SYSTEM,
    contents: [{ role: 'user', parts: [{ text: `${goldData}\n--- Macro ---\n${compactPayload(state, r)}` }] }],
    maxTokens: 1800,
    temperature: 0.4,
    onChunk,
    signal,
  });
  if (!res.text) throw new GeminiError('Gemini không trả về nội dung');
  return { text: res.text, model: settings.getModel(), tokens: (res.usage?.promptTokenCount ?? 0) + (res.usage?.candidatesTokenCount ?? 0) };
}
