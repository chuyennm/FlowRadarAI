import type { usePWAInstall } from '../hooks/usePWAInstall';

type PWA = ReturnType<typeof usePWAInstall>;

const PhoneIcon = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="6" y="2" width="12" height="20" rx="2.5" />
    <path d="M12 7v7m0 0-3-3m3 3 3-3" />
  </svg>
);

export function InstallAppButton({ pwa, compact = false }: { pwa: PWA; compact?: boolean }) {
  if (!pwa.canInstall) return null;
  return (
    <button
      onClick={() => void pwa.install()}
      className="group inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-400 to-sky-500 px-3 py-1.5 text-[13px] font-semibold text-slate-950 shadow-[0_0_20px_-6px_rgba(45,212,191,.7)] transition hover:brightness-110 active:scale-95"
      aria-label="Cài App lên Điện Thoại"
    >
      <PhoneIcon />
      <span className={compact ? 'hidden sm:inline' : ''}>Cài App lên Điện Thoại</span>
      {compact && <span className="sm:hidden">Cài App</span>}
    </button>
  );
}

export function InstallSmartBar({ pwa }: { pwa: PWA }) {
  if (!pwa.showSmartBar) return null;
  return (
    <div className="fixed inset-x-3 bottom-[76px] z-40 mx-auto max-w-md slide-up md:bottom-4">
      <div className="glass flex items-center gap-3 rounded-2xl p-3 shadow-2xl shadow-black/50">
        <img src={`${import.meta.env.BASE_URL}pwa-64x64.png`} alt="" className="h-11 w-11 rounded-xl" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-100">Cài FlowRadar lên màn hình chính</div>
          <div className="text-xs text-slate-400">Mở tức thì · chạy offline · như app thật</div>
        </div>
        <button
          onClick={() => void pwa.install()}
          className="rounded-lg bg-teal-400 px-3 py-2 text-xs font-bold text-slate-950 active:scale-95"
        >
          Cài đặt
        </button>
        <button onClick={pwa.dismissBar} className="p-1 text-slate-500 hover:text-slate-300" aria-label="Đóng">
          ✕
        </button>
      </div>
    </div>
  );
}

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);
const AddIcon = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="#F1F5F9" strokeWidth="2" strokeLinecap="round">
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </svg>
);

function AndroidGuide({ pwa }: { pwa: PWA }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 fade-in sm:items-center" onClick={() => pwa.setIosGuideOpen(false)}>
      <div className="glass w-full max-w-md rounded-t-3xl p-5 pb-8 slide-up sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="text-base font-bold text-slate-100">Cài FlowRadar lên Android</div>
        <ol className="mt-4 space-y-3">
          <li className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3 text-sm text-slate-200">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky-500/15 font-bold text-sky-400">1</span>
            Bấm menu <b className="mx-1 text-lg leading-none">⋮</b> ở góc trên bên phải Chrome
          </li>
          <li className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3 text-sm text-slate-200">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-500/15 font-bold text-teal-400">2</span>
            <span>Chọn <b>"Cài đặt ứng dụng"</b> hoặc <b>"Thêm vào màn hình chính"</b></span>
          </li>
        </ol>
        <button onClick={() => pwa.setIosGuideOpen(false)} className="mt-5 w-full rounded-xl bg-slate-800 py-3 text-sm font-semibold text-slate-200">Đã hiểu</button>
      </div>
    </div>
  );
}

export function IosInstallGuide({ pwa }: { pwa: PWA }) {
  if (!pwa.iosGuideOpen) return null;
  if (pwa.platform === 'android-manual') return <AndroidGuide pwa={pwa} />;
  const nonSafari = pwa.platform === 'ios-other';
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 fade-in sm:items-center" onClick={() => pwa.setIosGuideOpen(false)}>
      <div className="glass w-full max-w-md rounded-t-3xl p-5 pb-8 slide-up sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-600 sm:hidden" />
        <div className="flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}pwa-192x192.png`} alt="" className="h-12 w-12 rounded-xl" />
          <div>
            <div className="text-base font-bold text-slate-100">Cài FlowRadar lên iPhone / iPad</div>
            <div className="text-xs text-slate-400">Chỉ 2 bước · không cần App Store</div>
          </div>
        </div>
        {nonSafari && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            Mẹo: cách ổn định nhất là mở trang này bằng <b>Safari</b>. Trên iOS 16.4+ bạn cũng có thể dùng nút Chia sẻ của trình duyệt hiện tại.
          </div>
        )}
        <ol className="mt-5 space-y-3">
          <li className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky-500/15 text-sm font-bold text-sky-400">1</span>
            <span className="flex-1 text-sm text-slate-200">
              Bấm biểu tượng <b>Chia sẻ (Share)</b> ở thanh dưới Safari
            </span>
            <ShareIcon />
          </li>
          <li className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-500/15 text-sm font-bold text-teal-400">2</span>
            <span className="flex-1 text-sm text-slate-200">
              Cuộn xuống, chọn <b>"Thêm vào MH chính"</b> (Add to Home Screen) → <b>Thêm</b>
            </span>
            <AddIcon />
          </li>
        </ol>
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-500">
          <span className="animate-bounce text-lg">⬇</span> Nút Chia sẻ nằm ở thanh dưới cùng
        </div>
        <button
          onClick={() => pwa.setIosGuideOpen(false)}
          className="mt-4 w-full rounded-xl bg-slate-800 py-3 text-sm font-semibold text-slate-200 active:scale-[.98]"
        >
          Đã hiểu
        </button>
      </div>
    </div>
  );
}
