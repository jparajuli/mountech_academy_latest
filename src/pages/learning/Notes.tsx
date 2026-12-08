import React from 'react';

// **bold** and `code` within a line. Text is only ever placed as text, never as HTML.
const inline = (text: string) =>
  text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part.startsWith('`') && part.endsWith('`') ? <code key={i} className="rounded bg-slate-100 px-1 text-[0.9em]">{part.slice(1, -1)}</code>
        : part);

/** Lesson notes: headings (##), bullet lists (-), code blocks (```) and paragraphs. */
export default function Notes({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const key = blocks.length;
    if (line.startsWith('```')) {
      const code: string[] = [];
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
      blocks.push(<pre key={key} tabIndex={0} className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100"><code>{code.join('\n')}</code></pre>);
    } else if (/^#{1,6} /.test(line)) {
      blocks.push(<h4 key={key} className="pt-2 font-bold text-slate-900">{inline(line.replace(/^#+ /, ''))}</h4>);
    } else if (line.startsWith('- ')) {
      const items = [line.slice(2)];
      while (lines[i + 1]?.startsWith('- ')) items.push(lines[++i].slice(2));
      blocks.push(<ul key={key} className="list-disc space-y-1 pl-5">{items.map((item, n) => <li key={n}>{inline(item)}</li>)}</ul>);
    } else if (line.trim()) {
      blocks.push(<p key={key}>{inline(line)}</p>);
    }
  }
  return <div className="space-y-2 text-sm leading-relaxed text-slate-700">{blocks}</div>;
}
