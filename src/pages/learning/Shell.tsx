import React, { useCallback, useEffect, useState } from 'react';
import { Link } from '../../utils/router';
import solutionLogo from '../../assets/images/mountech_solution_logo.png';
import { textLink } from '../dashboard/ui';

export const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#163d63] focus-within:outline-2 focus-within:outline-[#163d63]';
export const label = 'block space-y-1 text-sm font-semibold text-slate-700';
export const small = 'inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

export const day = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** A certificate carries one date everywhere: the day in Kathmandu. */
export const issuedOn = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' });

/** Loads a page's data and runs its changes, reloading after each one. */
export function useData<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reload = useCallback(
    () => load().then(setData).catch((e) => setError(e.message)),
    [key] // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => { reload(); }, [reload]);

  // Resolves true when the change was saved
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    let ok = true;
    try {
      await action();
    } catch (e: any) {
      ok = false;
      setError(e.message);
    }
    await reload();
    setBusy(false);
    return ok;
  };
  return { data, error, busy, run };
}

export default function Shell({ title, subtitle, courseId, staff, error, loading, children }: {
  title: string; subtitle?: string; courseId?: string; staff?: boolean; error: string; loading: boolean; children: React.ReactNode;
}) {
  useEffect(() => { document.title = `${title} | Mountech Academy`; }, [title]);
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3" aria-label="Mountech Academy home">
            <img src={solutionLogo} alt="MounTech Solution" className="h-10 w-auto" />
            <span className="border-l border-slate-200 pl-3 text-lg font-extrabold tracking-tight">Academy</span>
          </Link>
          <nav aria-label="Main" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <Link href="/dashboard" className={textLink}>My dashboard</Link>
            {staff && <Link href="/guide" className={textLink}>Instructor guide</Link>}
            {courseId && <Link href={`/courses/${courseId}`} className={textLink}>Course page</Link>}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
          {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {loading && !error && <p role="status" className="text-sm text-slate-600">Loading…</p>}
        {children}
      </main>
    </div>
  );
}
