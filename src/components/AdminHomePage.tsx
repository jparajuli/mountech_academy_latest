import React, { useEffect, useState } from 'react';
import { Course, HomeSettings, LEARNING_PATHS } from '../types';
import { fetchCoursesList, fetchHomeSettings, saveHomeSettings } from '../api';

const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

export default function AdminHomePage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [settings, setSettings] = useState<HomeSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // Only published courses can appear on the public site
    Promise.all([fetchCoursesList(), fetchHomeSettings()])
      .then(([c, h]) => {
        setCourses(c.courses);
        setSettings(h.settings);
      })
      .catch((e) => setError(e.message || 'Could not load the home page settings.'));
  }, []);

  if (!settings) return <p role="status" className="text-sm text-slate-600">{error || 'Loading…'}</p>;

  const published = new Set(courses.map((c) => c.id));

  const picker = (title: string, max: number, chosen: string[], onChange: (ids: string[]) => void) => (
    <fieldset className="rounded-xl border border-slate-200 bg-white p-4">
      <legend className="px-1 text-sm font-bold">{title} <span className="font-normal text-slate-500">(up to {max}, shown in the order ticked)</span></legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {courses.map((c) => {
          const position = chosen.indexOf(c.id);
          return (
            <label key={c.id} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={position >= 0}
                disabled={position < 0 && chosen.length >= max}
                onChange={(e) => onChange(e.target.checked ? [...chosen, c.id] : chosen.filter((id) => id !== c.id))}
              />
              <span>{c.title}{position >= 0 && <span className="ml-1 text-xs text-slate-500">#{position + 1}</span>}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    // Locked or deleted courses are dropped from the lists
    const keep = (ids: string[]) => ids.filter((id) => published.has(id));
    try {
      const res = await saveHomeSettings({
        banner: settings.banner,
        featuredCourseIds: keep(settings.featuredCourseIds),
        paths: { newToAi: keep(settings.paths.newToAi), developer: keep(settings.paths.developer), dataMl: keep(settings.paths.dataMl) },
      });
      setSettings(res.settings);
      setMessage(res.message);
    } catch (err: any) {
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const banner = (change: Partial<HomeSettings['banner']>) => setSettings({ ...settings, banner: { ...settings.banner, ...change } });

  return (
    <form id="admin-home-page" onSubmit={save} className="space-y-5">
      <fieldset className="rounded-xl border border-slate-200 bg-white p-4">
        <legend className="px-1 text-sm font-bold">Announcement banner</legend>
        <label className="flex items-center gap-2 text-sm">
          <input id="banner-enabled" type="checkbox" checked={settings.banner.enabled} onChange={(e) => banner({ enabled: e.target.checked })} /> Show the banner
        </label>
        <label className="mt-3 block text-sm">Text
          <input id="banner-text" className={field} maxLength={160} value={settings.banner.text} onChange={(e) => banner({ text: e.target.value })} />
        </label>
        <label className="mt-3 block text-sm">Link (optional, starting with / or https://)
          <input id="banner-link" className={field} maxLength={300} value={settings.banner.link} onChange={(e) => banner({ link: e.target.value })} />
        </label>
      </fieldset>

      {picker('Featured courses', 6, settings.featuredCourseIds, (ids) => setSettings({ ...settings, featuredCourseIds: ids }))}
      {LEARNING_PATHS.map((p) => (
        <React.Fragment key={p.key}>
          {picker(`Learning path: ${p.title}`, 8, settings.paths[p.key], (ids) => setSettings({ ...settings, paths: { ...settings.paths, [p.key]: ids } }))}
        </React.Fragment>
      ))}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
      <button id="save-home-page" type="submit" disabled={saving} className="rounded-lg bg-[#163d63] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        {saving ? 'Saving…' : 'Save home page'}
      </button>
    </form>
  );
}
