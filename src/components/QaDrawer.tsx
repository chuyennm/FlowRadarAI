import { useEffect, useRef, useState } from 'react';
import type { ChatMsg, MarketState, RegimeResult } from '../types';
import { askQuestion } from '../services/geminiService';
import { kvGet, kvSet } from '../services/indexedDbCache';
import { Markdown } from './Markdown';

const SUGGESTIONS = [
  'Tại sao vàng và BTC lại giảm cùng lúc hôm nay?',
  'VN-Index sẽ phản ứng thế nào sáng mai?',
  'DXY cần vượt mốc nào để xác nhận Cash is King?',
  'Carry-trade Yên Nhật có rủi ro rã không?',
];

export function QaDrawer({
  open, onClose, state, regime, hasKey, onOpenSettings,
}: {
  open: boolean; onClose: () => void; state: MarketState | null; regime: RegimeResult | null; hasKey: boolean; onOpenSettings: () => void;
}) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { kvGet<ChatMsg[]>('chat').then((m) => m && setMsgs(m)); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, pending]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);

  async function send(q: string) {
    const text = q.trim();
    if (!text || !state || !regime || pending != null) return;
    setErr(null);
    setInput('');
    const next: ChatMsg[] = [...msgs, { role: 'user', text, at: Date.now() }];
    setMsgs(next);
    setPending('');
    abortRef.current = new AbortController();
    try {
      const ans = await askQuestion(state, regime, msgs, text, (t) => setPending(t), abortRef.current.signal);
      const done: ChatMsg[] = [...next, { role: 'model', text: ans || '(không có nội dung)', at: Date.now() }];
      setMsgs(done);
      void kvSet('chat', done.slice(-30));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPending(null);
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 fade-in" onClick={onClose}>
      <aside
        className="glass slide-up mt-auto flex h-[85dvh] w-full flex-col rounded-t-3xl sm:mt-0 sm:h-full sm:max-w-md sm:rounded-none sm:border-y-0 sm:border-r-0"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-slate-800 p-4">
          <div>
            <div className="text-sm font-bold text-slate-100">💬 Hỏi đáp vĩ mô</div>
            <div className="text-[11px] text-slate-500">Đã nạp sẵn snapshot thị trường realtime</div>
          </div>
          <div className="flex items-center gap-1">
            {msgs.length > 0 && (
              <button onClick={() => { setMsgs([]); void kvSet('chat', []); }} className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-800">Xóa</button>
            )}
            <button onClick={onClose} className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800" aria-label="Đóng">✕</button>
          </div>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {!hasKey && (
            <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
              Cần Gemini API key để hỏi đáp.
              <button onClick={onOpenSettings} className="ml-1 font-semibold text-teal-300 underline">Thêm key</button>
            </div>
          )}
          {msgs.length === 0 && hasKey && (
            <div className="space-y-2">
              <div className="text-xs text-slate-500">Gợi ý câu hỏi:</div>
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => void send(s)} className="block w-full rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-left text-xs text-slate-300 hover:border-teal-400/40">
                  {s}
                </button>
              ))}
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}>
              <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-[13px] ${m.role === 'user' ? 'bg-teal-500/15 text-teal-50' : 'bg-slate-800/70 text-slate-200'}`}>
                {m.role === 'user' ? m.text : <Markdown text={m.text} />}
              </div>
            </div>
          ))}
          {pending != null && (
            <div className="flex">
              <div className="max-w-[88%] rounded-2xl bg-slate-800/70 px-3 py-2 text-[13px] text-slate-200">
                {pending ? <Markdown text={pending + ' ▍'} /> : <span className="animate-pulse text-slate-400">Đang suy nghĩ…</span>}
              </div>
            </div>
          )}
          {err && <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-xs text-rose-300">{err}</div>}
          <div ref={endRef} />
        </div>

        <form className="safe-bottom flex gap-2 border-t border-slate-800 p-3" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!hasKey}
            placeholder={hasKey ? 'Hỏi về dòng tiền, DXY, vàng, VN-Index…' : 'Thêm API key để hỏi'}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-teal-400/60"
          />
          <button disabled={!hasKey || pending != null || !input.trim()} className="rounded-xl bg-teal-400 px-4 text-sm font-bold text-slate-950 disabled:opacity-40">
            Gửi
          </button>
        </form>
      </aside>
    </div>
  );
}
