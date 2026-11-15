import { useId } from 'react';

export function Sparkline({
  data, width = 96, height = 30, color, invert = false,
}: { data: number[]; width?: number; height?: number; color?: string; invert?: boolean }) {
  const id = useId();
  const pts = data.filter((v) => Number.isFinite(v));
  if (pts.length < 2) return <div style={{ width, height }} className="rounded bg-slate-800/40" />;
  const min = Math.min(...pts), max = Math.max(...pts);
  const span = max - min || 1;
  const step = width / (pts.length - 1);
  const xy = pts.map((v, i) => [i * step, height - 2 - ((v - min) / span) * (height - 4)] as const);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const rising = pts.at(-1)! >= pts[0];
  const c = color ?? ((invert ? !rising : rising) ? '#34D399' : '#FB7185');
  const [lx, ly] = xy.at(-1)!;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c} stopOpacity=".28" />
          <stop offset="1" stopColor={c} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={c} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="2.2" fill={c} />
    </svg>
  );
}
