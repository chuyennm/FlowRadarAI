import { Fragment, type ReactNode } from 'react';

/** Minimal, XSS-safe markdown: **bold**, *italic*, `code`, bullet lists, paragraphs. */
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={k++} className="num rounded bg-slate-800 px-1 text-[0.85em]">{t.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
      list = [];
    }
  };
  for (const raw of lines) {
    const l = raw.trim();
    const b = l.match(/^([-*•]|\d+[.)])\s+(.*)$/);
    if (b) { list.push(b[2]); continue; }
    flush();
    if (!l) continue;
    const h = l.match(/^#{1,4}\s+(.*)$/);
    blocks.push(h ? <p key={blocks.length} className="font-semibold text-slate-100">{inline(h[1])}</p> : <p key={blocks.length}>{inline(l)}</p>);
  }
  flush();
  return <div className={`prose-ai ${className}`}>{blocks.map((b, i) => <Fragment key={i}>{b}</Fragment>)}</div>;
}
