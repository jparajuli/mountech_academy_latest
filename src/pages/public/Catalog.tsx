import React, { useState } from 'react';
import { User } from '../../types';
import PublicLayout, { button } from '../../components/public/PublicLayout';
import PublicCourseCard from '../../components/public/PublicCourseCard';
import { useCatalog } from './useCatalog';

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-[#163d63]';

export default function Catalog({ user }: { user: User | null }) {
  const { courses, loading, error } = useCatalog();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ type: '', difficulty: '', topic: '' });

  const text = search.trim().toLowerCase();
  const shown = courses.filter((c) =>
    (!filters.type || c.type === filters.type) &&
    (!filters.difficulty || c.difficulty === filters.difficulty) &&
    (!filters.topic || c.topic === filters.topic) &&
    (!text || [c.title, c.description, c.topic, ...(c.skillsAcquired || [])].join(' ').toLowerCase().includes(text)));

  const select = (key: keyof typeof filters, label: string) => (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <select className={`${field} mt-1`} value={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}>
        <option value="">All</option>
        {Array.from(new Set(courses.map((c) => c[key]))).sort().map((v) => <option key={v} value={v}>{v}</option>)}
      </select>
    </label>
  );

  const clear = () => {
    setSearch('');
    setFilters({ type: '', difficulty: '', topic: '' });
  };

  return (
    <PublicLayout user={user} title="Courses | Mountech Academy">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Courses</h1>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <label className="block text-sm font-medium text-slate-700">
            Search
            <input type="search" className={`${field} mt-1`} placeholder="Title, topic or skill" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          {select('type', 'Type')}
          {select('difficulty', 'Level')}
          {select('topic', 'Topic')}
        </div>

        <p role="status" className="mt-6 text-sm text-slate-600">
          {loading ? 'Loading courses…' : error || `${shown.length} ${shown.length === 1 ? 'course' : 'courses'}`}
        </p>
        {!loading && !error && shown.length === 0 && (
          <button type="button" onClick={clear} className={`${button.secondary} mt-4`}>Clear search and filters</button>
        )}
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => <PublicCourseCard key={c.id} course={c} />)}
        </div>
      </div>
    </PublicLayout>
  );
}
