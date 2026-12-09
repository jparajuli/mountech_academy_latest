import React, { useState } from 'react';
import { User } from '../../types';
import PublicLayout, { button } from '../../components/public/PublicLayout';
import PublicCourseCard from '../../components/public/PublicCourseCard';
import { useCatalog } from './useCatalog';

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-[#163d63]';

// The website's filter names, in its order; other topics keep their own name
const CATEGORIES: [topic: string, label: string][] = [
  ['Agentic AI & Systems', 'Agentic AI'],
  ['Security & Cloud', 'Security'],
  ['Data & Engineering', 'Data'],
  ['Emerging Tech', 'Emerging'],
  ['AI for Professions', 'Professions'],
];

export default function Catalog({ user, enrolledCourseIds = [] }: { user: User | null; enrolledCourseIds?: string[] }) {
  const { courses, loading, error } = useCatalog();
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('');

  const present = new Set(courses.map((c) => c.topic));
  const chips: [string, string][] = [
    ['', 'All'],
    ...CATEGORIES.filter(([t]) => present.has(t)),
    ...[...present].filter((t) => !CATEGORIES.some(([k]) => k === t)).sort().map((t): [string, string] => [t, t]),
  ];

  const rank = (t: string) => {
    const i = CATEGORIES.findIndex(([k]) => k === t);
    return i < 0 ? CATEGORIES.length : i;
  };
  const text = search.trim().toLowerCase();
  const shown = courses
    .filter((c) =>
      (!topic || c.topic === topic) &&
      (!text || [c.title, c.description, c.topic, ...(c.skillsAcquired || [])].join(' ').toLowerCase().includes(text)))
    .sort((a, b) => Number(a.type !== 'Masterclass') - Number(b.type !== 'Masterclass') || rank(a.topic) - rank(b.topic));

  const clear = () => {
    setSearch('');
    setTopic('');
  };

  return (
    <PublicLayout user={user} title="Courses | Mountech Academy">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Courses</h1>
        <label className="mt-6 block max-w-md text-sm font-medium text-slate-700">
          Search
          <input type="search" className={`${field} mt-1`} placeholder="Title, topic or skill" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Category">
          {chips.map(([value, label]) => (
            <button key={label} type="button" aria-pressed={topic === value} onClick={() => setTopic(value)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163d63] ${topic === value ? 'border-[#163d63] bg-[#163d63] text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
              {label}
            </button>
          ))}
        </div>

        <p role="status" className="mt-6 text-sm text-slate-600">
          {loading ? 'Loading courses…' : error || `${shown.length} ${shown.length === 1 ? 'course' : 'courses'}`}
        </p>
        {!loading && !error && shown.length === 0 && (
          <button type="button" onClick={clear} className={`${button.secondary} mt-4`}>Clear search and filters</button>
        )}
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => <PublicCourseCard key={c.id} course={c} enrolled={enrolledCourseIds.includes(c.id)} level={2} />)}
        </div>
      </div>
    </PublicLayout>
  );
}
