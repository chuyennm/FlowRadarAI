import { useEffect, useMemo, useState } from 'react';
import type { CalendarEvent } from '../types';
import { newsInfo } from '../data/newsGlossary';
import { dateTime } from '../utils/format';

const TZ = 'Asia/Ho_Chi_Minh';
const DAY = 86400_000;
const LS = 'fr_cal_filter';

const dayKey = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t); // yyyy-mm-dd (VN)
const timeVN = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const dayLabel = (t: number) =>
  new Date(t).toLocaleDateString('vi-VN', { timeZone: TZ, weekday: 'long', day: '2-digit', month: '2-digit' });

/** Monday 00:00 (VN time) of the week containing t */
function weekStart(t: number) {
  const vn = new Date(t + 7 * 3600_000); // shift to VN wall-clock, then use UTC getters
  const dow = (vn.getUTCDay() + 6) % 7; // Mon=0
  return Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate() - dow) - 7 * 3600_000;
}

export function countdown(ms: number) {
  if (ms <= 0) return 'đang diễn ra';
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  if (d) return `${d} ngày ${h} giờ`;
  if (h) return `${h} giờ ${mm} phút`;
  return `${mm} phút`;
}

export function nextRedUsd(events: CalendarEvent[] = [], now = Date.now()) {
  return events.find((e) => e.country === 'USD' && e.impact === 'High' && e.t > now - 15 * 60000) ?? null;
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

/** Compact chip for the top of the page: next USD red-folder release + countdown */
export function NextRedNewsChip({ events, onClick }: { events?: CalendarEvent[]; onClick: () => void }) {
  const now = useNow();
  const e = nextRedUsd(events, now);
  if (!e) return null;
  const info = newsInfo(e.title);
  const soon = e.t - now < 2 * 3600_000;
  return (
    <button onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition hover:brightness-110 ${soon ? 'border-rose-500/50 bg-rose-500/15' : 'border-rose-500/25 bg-rose-500/5'}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full bg-rose-500 ${soon ? 'live-dot text-rose-500' : ''}`} />
      <span className="shrink-0 font-semibold text-rose-300">Tin đỏ USD kế tiếp</span>
      <span className="min-w-0 flex-1 truncate text-slate-200">{info?.vi ?? e.title}</span>
      <span className="num shrink-0 text-slate-300">{timeVN(e.t)} · còn {countdown(e.t - now)}</span>
    </button>
  );
}

type Filter = { medium: boolean; allCcy: boolean };

export function EconomicCalendar({ calendar, onNotify }: { calendar?: { fetchedAt: number; events: CalendarEvent[] }; onNotify?: () => void }) {
  const now = useNow();
  const [f, setF] = useState<Filter>(() => {
    try { return { medium: true, allCcy: false, ...JSON.parse(localStorage.getItem(LS) ?? '{}') }; } catch { return { medium: true, allCcy: false }; }
  });
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { try { localStorage.setItem(LS, JSON.stringify(f)); } catch { /* ignore */ } }, [f]);

  const thisWeek = weekStart(now);
  const nextWeek = thisWeek + 7 * DAY;
  const weekAfter = nextWeek + 7 * DAY;

  const events = useMemo(() => (calendar?.events ?? []).filter((e) =>
    (f.allCcy ? e.impact === 'High' || (f.medium && e.impact === 'Medium') || (e.country === 'USD' && e.impact === 'Holiday')
      : e.country === 'USD' && (e.impact === 'High' || e.impact === 'Holiday' || (f.medium && e.impact === 'Medium')))
    && e.t >= thisWeek && e.t < weekAfter,
  ), [calendar, f, thisWeek, weekAfter]);

  const weeks = [
    { label: 'Tuần này', from: thisWeek, to: nextWeek },
    { label: 'Tuần sau', from: nextWeek, to: weekAfter },
  ].map((w) => {
    const list = events.filter((e) => e.t >= w.from && e.t < w.to);
    const days = new Map<string, CalendarEvent[]>();
    for (const e of list) { const k = dayKey(e.t); days.set(k, [...(days.get(k) ?? []), e]); }
    return { ...w, days: [...days.entries()], red: list.filter((e) => e.impact === 'High').length };
  });
  const next = nextRedUsd(calendar?.events, now);
  const today = dayKey(now);
  const fmtRange = (a: number, b: number) =>
    `${new Date(a).toLocaleDateString('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit' })} – ${new Date(b - 1).toLocaleDateString('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit' })}`;

  const chip = (on: boolean) => `rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${on ? 'border-teal-400/50 bg-teal-400/10 text-teal-200' : 'border-slate-700 text-slate-400'}`;

  return (
    <section id="calendar" className="glass scroll-mt-20 rounded-2xl p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100">📅 Lịch tin kinh tế USD <span className="ml-1 text-[11px] font-normal text-slate-500">giờ Việt Nam</span></h2>
          <p className="text-[11px] text-slate-500">
            <span className="text-rose-400">●</span> Tin đỏ = tác động mạnh · <span className="text-orange-400">●</span> Tin cam = trung bình. Bấm từng tin để xem giải thích.
          </p>
        </div>
        <div className="flex gap-1.5">
          <button className={chip(f.medium)} onClick={() => setF({ ...f, medium: !f.medium })}>+ Tin cam</button>
          <button className={chip(f.allCcy)} onClick={() => setF({ ...f, allCcy: !f.allCcy })}>Mọi tiền tệ</button>
        </div>
      </div>

      {next && (
        <div className="mt-3 rounded-xl border border-rose-500/30 bg-gradient-to-r from-rose-500/15 to-transparent p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">⏰ Tin đỏ USD kế tiếp · còn {countdown(next.t - now)}</div>
          <div className="mt-0.5 text-sm font-bold text-slate-50">{newsInfo(next.title)?.vi ?? next.title}</div>
          <div className="num text-[11px] text-slate-400">{dayLabel(next.t)} · {timeVN(next.t)} · Dự báo {next.forecast || '—'} · Kỳ trước {next.previous || '—'}</div>
          {onNotify && <button onClick={onNotify} className="mt-2 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30">🔔 Nhắc tôi trước khi tin ra</button>}
        </div>
      )}

      {!calendar?.events?.length && (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">Chưa tải được lịch tin. Dữ liệu sẽ có sau lần cập nhật máy chủ tiếp theo.</div>
      )}

      <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        {weeks.map((w) => (
          <div key={w.label}>
            <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span className="text-xs font-bold text-slate-200">{w.label} <span className="num font-normal text-slate-500">({fmtRange(w.from, w.to)})</span></span>
              <span className="text-[11px] text-rose-300">{w.red} tin đỏ</span>
            </div>
            {w.days.length === 0 ? (
              <div className="rounded-lg bg-slate-900/50 p-3 text-[11px] leading-relaxed text-slate-500">
                {w.label === 'Tuần sau'
                  ? 'Lịch tuần sau thường được công bố vào cuối tuần (thứ Sáu – Chủ nhật). App sẽ tự cập nhật khi có.'
                  : 'Không có tin phù hợp bộ lọc.'}
              </div>
            ) : (
              <div className="space-y-3">
                {w.days.map(([k, list]) => (
                  <div key={k}>
                    <div className={`mb-1 text-[11px] font-semibold capitalize ${k === today ? 'text-teal-300' : 'text-slate-400'}`}>
                      {dayLabel(list[0].t)}{k === today && ' · Hôm nay'}
                    </div>
                    <ul className="space-y-1">
                      {list.map((e) => {
                        const id = `${e.country}${e.title}${e.t}`;
                        const info = newsInfo(e.title);
                        const past = e.t < now - 30 * 60000;
                        const isNext = next && e === next;
                        return (
                          <li key={id}>
                            <button onClick={() => setOpen(open === id ? null : id)}
                              className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${isNext ? 'border-rose-500/50 bg-rose-500/10' : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'} ${past ? 'opacity-50' : ''}`}>
                              <div className="flex items-center gap-2">
                                <span className="num w-11 shrink-0 text-xs text-slate-300">{e.impact === 'Holiday' ? 'Cả ngày' : timeVN(e.t)}</span>
                                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${e.impact === 'High' ? 'bg-rose-500' : e.impact === 'Medium' ? 'bg-orange-400' : 'bg-slate-500'}`} />
                                {f.allCcy && <span className="num w-8 shrink-0 text-[10px] font-bold text-slate-400">{e.country}</span>}
                                <span className="min-w-0 flex-1">
                                  <span className={`block truncate text-xs font-semibold ${e.impact === 'High' ? 'text-slate-50' : 'text-slate-300'}`}>{info?.vi ?? e.title}</span>
                                  {info && <span className="block truncate text-[10px] text-slate-500">{e.title}</span>}
                                </span>
                                {(e.forecast || e.previous) && (
                                  <span className="num shrink-0 text-right text-[10px] leading-tight text-slate-400">
                                    <span className="block">DB {e.forecast || '—'}</span>
                                    <span className="block text-slate-500">Trước {e.previous || '—'}</span>
                                  </span>
                                )}
                              </div>
                              {open === id && (
                                <div className="mt-2 space-y-1 border-t border-slate-800 pt-2 text-[11px] leading-relaxed text-slate-300 fade-in">
                                  <p>{info?.why ?? 'Dữ liệu kinh tế có thể gây biến động cho USD và các tài sản liên quan.'}</p>
                                  {info?.hot && <p className="text-amber-200">📈 {info.hot}</p>}
                                  <p className="text-slate-500">Giờ Mỹ: {new Date(e.t).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit' })} ET</p>
                                </div>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {calendar?.fetchedAt ? <div className="mt-3 text-[10px] text-slate-600">Nguồn: ForexFactory · cập nhật {dateTime(calendar.fetchedAt)}</div> : null}
    </section>
  );
}
