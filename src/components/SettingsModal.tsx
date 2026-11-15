import { useEffect, useState } from 'react';
import { DEFAULT_MODELS, listModels, settings, testKey } from '../services/geminiService';

export function SettingsModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [key, setKey] = useState('');
  const [model, setModel] = useState(settings.getModel());
  const [auto, setAuto] = useState(settings.getAuto());
  const [models, setModels] = useState<string[]>(DEFAULT_MODELS);
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setKey(settings.getKey()); setModel(settings.getModel()); setAuto(settings.getAuto()); setStatus(null); }
  }, [open]);

  if (!open) return null;

  const save = () => {
    settings.setKey(key);
    settings.setModel(model.trim() || DEFAULT_MODELS[0]);
    settings.setAuto(auto);
    onSaved();
    onClose();
  };

  const test = async () => {
    setBusy(true);
    setStatus(null);
    settings.setKey(key);
    settings.setModel(model);
    try {
      await testKey();
      setStatus({ ok: true, msg: `Kết nối thành công với ${model}` });
      try {
        const ms = await listModels();
        if (ms.length) setModels(Array.from(new Set([...ms.filter((m) => /flash/.test(m)), ...ms])));
      } catch { /* optional */ }
    } catch (e) {
      setStatus({ ok: false, msg: (e as Error).message });
    } finally {
      setBusy(false);
      onSaved();
    }
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/70 fade-in sm:items-center" onClick={onClose}>
      <div className="glass w-full max-w-md rounded-t-3xl p-5 pb-8 slide-up sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-100">⚙️ Cài đặt AI</h3>
          <button onClick={onClose} className="text-slate-400" aria-label="Đóng">✕</button>
        </div>

        <label className="mt-4 block text-xs font-semibold text-slate-300">Google Gemini API Key</label>
        <div className="mt-1 flex gap-2">
          <input
            type={show ? 'text' : 'password'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="AIza…"
            autoComplete="off"
            spellCheck={false}
            className="num flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-teal-400/60"
          />
          <button onClick={() => setShow((s) => !s)} className="rounded-xl border border-slate-700 px-3 text-xs text-slate-400">{show ? 'Ẩn' : 'Hiện'}</button>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
          🔒 Key chỉ lưu trong <b>localStorage</b> của trình duyệt này và chỉ gửi trực tiếp tới <span className="num">generativelanguage.googleapis.com</span>. Không có máy chủ trung gian.{' '}
          <a className="text-teal-300 underline" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer">Lấy key miễn phí ↗</a>
        </p>

        <label className="mt-4 block text-xs font-semibold text-slate-300">Model</label>
        <input
          list="fr-models"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          className="num mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-teal-400/60"
        />
        <datalist id="fr-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {DEFAULT_MODELS.map((m) => (
            <button key={m} onClick={() => setModel(m)} className={`num rounded-md border px-2 py-0.5 text-[10px] ${model === m ? 'border-teal-400/60 text-teal-300' : 'border-slate-700 text-slate-400'}`}>
              {m}
            </button>
          ))}
        </div>

        <label className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-800 p-3">
          <div>
            <div className="text-xs font-semibold text-slate-200">Tự động phân tích thông minh</div>
            <div className="text-[11px] text-slate-500">Chỉ gọi AI khi đổi pha, có cú sốc (DXY ≥0.8%, Vàng ≥2%, CK ≥2%, BTC ≥4%) hoặc sau 4 giờ</div>
          </div>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="h-5 w-5 accent-teal-400" />
        </label>

        {status && (
          <div className={`mt-3 rounded-lg border p-2.5 text-xs ${status.ok ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-300'}`}>
            {status.msg}
          </div>
        )}

        <div className="mt-5 flex gap-2">
          <button onClick={() => void test()} disabled={!key || busy} className="flex-1 rounded-xl border border-slate-700 py-3 text-sm font-semibold text-slate-200 disabled:opacity-40">
            {busy ? 'Đang kiểm tra…' : 'Kiểm tra key'}
          </button>
          <button onClick={save} className="flex-1 rounded-xl bg-teal-400 py-3 text-sm font-bold text-slate-950">Lưu</button>
        </div>
        {settings.getKey() && (
          <button onClick={() => { settings.setKey(''); setKey(''); onSaved(); }} className="mt-3 w-full text-center text-[11px] text-rose-400/80 hover:underline">
            Xóa API key khỏi thiết bị này
          </button>
        )}
      </div>
    </div>
  );
}
