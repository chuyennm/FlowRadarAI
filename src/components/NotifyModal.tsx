import { useState } from 'react';
import cfg from '../data/alertConfig.json';

const PLAY = 'https://play.google.com/store/apps/details?id=io.heckel.ntfy';
const APPSTORE = 'https://apps.apple.com/app/ntfy/id1625396347';
const host = cfg.server.replace(/^https?:\/\//, '');

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function NotifyButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200" aria-label="Thông báo" title="Bật thông báo đẩy">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
    </button>
  );
}

export function NotifyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!open) return null;
  const ios = isIOS();
  const android = /Android/i.test(navigator.userAgent);

  const copy = async (t: string) => {
    try { await navigator.clipboard.writeText(t); setCopied(t); setTimeout(() => setCopied(null), 1500); } catch { /* ignore */ }
  };

  return (
    <div className="fixed inset-0 z-[57] flex items-end justify-center bg-black/70 fade-in sm:items-center" onClick={onClose}>
      <div className="glass max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 pb-8 slide-up sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-600 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-50">🔔 Nhận thông báo đẩy</h3>
            <p className="mt-0.5 text-xs text-slate-400">Máy chủ FlowRadar quét thị trường mỗi ~15 phút và báo ngay cả khi bạn đóng app.</p>
          </div>
          <button onClick={onClose} className="text-slate-400" aria-label="Đóng">✕</button>
        </div>

        <ol className="mt-4 space-y-2 text-[13px] text-slate-300">
          <li className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sky-500/15 text-xs font-bold text-sky-400">1</span>
            <div className="flex-1">
              Cài app miễn phí <b>ntfy</b> (mã nguồn mở, không cần tài khoản):
              <div className="mt-2 flex flex-wrap gap-2">
                {!ios && <a href={PLAY} target="_blank" rel="noreferrer" className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700">▶ Google Play</a>}
                {!android && <a href={APPSTORE} target="_blank" rel="noreferrer" className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700"> App Store</a>}
                <a href={`${cfg.server}/app`} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300">💻 Hoặc dùng trên máy tính</a>
              </div>
            </div>
          </li>
          <li className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-500/15 text-xs font-bold text-teal-400">2</span>
            <div className="flex-1">
              Trong ntfy bấm <b>＋ (Subscribe)</b>, dán <b>tên kênh</b> bên dưới, máy chủ để mặc định <span className="num text-slate-400">{host}</span>. Chọn kênh nào tùy bạn.
            </div>
          </li>
        </ol>

        <div className="mt-3 space-y-2">
          {cfg.channels.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <div className="flex items-center gap-2">
                <span className="text-lg leading-none">{c.emoji}</span>
                <span className="flex-1 text-sm font-semibold text-slate-100">{c.name}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{c.desc}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="num min-w-0 basis-full truncate sm:basis-auto sm:flex-1 rounded-lg bg-slate-900 px-2 py-1.5 text-[11px] text-teal-200">{c.topic}</code>
                <button onClick={() => void copy(c.topic)} className="shrink-0 rounded-lg bg-teal-400 px-3 py-1.5 text-xs font-bold text-slate-950">
                  {copied === c.topic ? '✓ Đã chép' : 'Sao chép'}
                </button>
                <a href={`${cfg.server}/${c.topic}`} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300" title="Mở kênh (app ntfy trên Android sẽ tự nhận link)">
                  Mở
                </a>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-200/90">
          ⓘ Kênh là công khai và chỉ chứa tín hiệu thị trường chung — không có dữ liệu cá nhân của bạn. Lịch quét của GitHub đôi khi trễ 5–15 phút so với dự kiến, nên nhắc tin đỏ được gửi sớm 15–45 phút.
        </div>
      </div>
    </div>
  );
}
