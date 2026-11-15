import { useState } from 'react';
import type { useAi } from '../hooks/useAi';
import { REGIMES } from '../engine/regimeCopy';
import { Markdown } from './Markdown';
import { ago, dateTime, hhmm } from '../utils/format';

type Ai = ReturnType<typeof useAi>;

export function AiCard({ ai, onOpenSettings, onAsk }: { ai: Ai; onOpenSettings: () => void; onAsk: () => void }) {
  const [showHist, setShowHist] = useState(false);
  const a = ai.analysis;
  const isStreaming = ai.streaming != null;

  return (
    <section id="ai" className="glass relative overflow-hidden rounded-2xl p-4">
      <div className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-teal-400/10 blur-3xl" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <span className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-teal-400 to-sky-500 text-[11px] text-slate-950">AI</span>
            Nhận định chiến lược · Gemini
          </h2>
          {a && !isStreaming && (
            <div className="mt-1 text-[11px] text-slate-500">
              {a.model} · {dateTime(a.createdAt)} ({ago(a.createdAt)}){a.tokens?.output ? ` · ${(a.tokens.prompt ?? 0) + a.tokens.output} tokens` : ''}
            </div>
          )}
        </div>
        {ai.hasKey && (
          <button
            onClick={ai.forceRefresh}
            disabled={isStreaming}
            className="shrink-0 rounded-lg border border-teal-400/40 bg-teal-400/10 px-2.5 py-1.5 text-xs font-semibold text-teal-300 transition hover:bg-teal-400/20 disabled:opacity-50"
          >
            {isStreaming ? 'Đang phân tích…' : '⚡ Phân Tích Lại Ngay'}
          </button>
        )}
      </div>

      {!ai.hasKey && (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-4 text-center">
          <div className="text-sm font-semibold text-slate-200">Mở khóa phân tích AI chuyên sâu</div>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">
            Radar, La bàn và Engine nhận định vẫn chạy 100% miễn phí. Thêm <b>Gemini API key miễn phí</b> của bạn để có bản tin vĩ mô & hỏi đáp. Key chỉ lưu trên máy bạn.
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <button onClick={onOpenSettings} className="rounded-lg bg-teal-400 px-3 py-2 text-xs font-bold text-slate-950">Thêm API key</button>
            <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300">
              Lấy key miễn phí ↗
            </a>
          </div>
        </div>
      )}

      {ai.hasKey && ai.decision && !ai.decision.run && ai.decision.code === 'cached' && a && !isStreaming && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          ♻️ Dòng tiền chưa đổi pha — Dùng lại nhận định lúc {hhmm(a.createdAt)} để tiết kiệm API
        </div>
      )}
      {a && !isStreaming && a.trigger && (
        <div className="mt-2 text-[11px] text-slate-500">Kích hoạt bởi: {a.trigger} · Pha lúc đó: <span style={{ color: REGIMES[a.regime].color }}>{REGIMES[a.regime].title}</span></div>
      )}

      {ai.error && <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">{ai.error}</div>}

      <div className={`text-[13.5px] text-slate-300 ${ai.hasKey ? 'mt-3 min-h-[60px]' : ''}`}>
        {isStreaming ? (
          ai.streaming ? <Markdown text={ai.streaming + ' ▍'} /> : (
            <div className="space-y-2"><div className="skeleton h-3 w-11/12 rounded" /><div className="skeleton h-3 w-9/12 rounded" /><div className="skeleton h-3 w-10/12 rounded" /></div>
          )
        ) : a ? (
          <Markdown text={a.text} />
        ) : ai.hasKey ? (
          <p className="text-xs text-slate-500">Đang chờ dữ liệu thị trường mới nhất để phân tích…</p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={onAsk} className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700">
          💬 Hỏi đáp vĩ mô
        </button>
        {ai.history.length > 1 && (
          <button onClick={() => setShowHist((s) => !s)} className="text-xs text-slate-400 underline-offset-2 hover:underline">
            {showHist ? 'Ẩn' : 'Xem'} {ai.history.length - 1} nhận định trước
          </button>
        )}
      </div>
      {showHist && (
        <div className="mt-3 space-y-2 fade-in">
          {ai.history.slice(1).map((h) => (
            <details key={h.id} className="rounded-lg border border-slate-800 bg-slate-950/40 p-2.5">
              <summary className="cursor-pointer text-xs text-slate-400">
                {dateTime(h.createdAt)} · <span style={{ color: REGIMES[h.regime].color }}>{REGIMES[h.regime].title}</span>
              </summary>
              <Markdown text={h.text} className="mt-2 text-xs text-slate-300" />
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
