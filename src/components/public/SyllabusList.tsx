import type { SyllabusItem } from '../../types';

// The lesson list as learners see it on the course page
export function SyllabusList({ items }: { items: SyllabusItem[] }) {
  return (
    <ol className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
      {items.map((s, i) => (
        <li key={i} className="p-4">
          <p className="text-xs font-semibold text-slate-600">{s.chapter}</p>
          <p className="font-semibold">{s.title}</p>
          {s.description && <p className="mt-1 text-sm text-slate-600">{s.description}</p>}
          {s.duration && <p className="mt-1 text-sm text-slate-600">About {s.duration}</p>}
        </li>
      ))}
    </ol>
  );
}
