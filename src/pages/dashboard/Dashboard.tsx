import React, { useEffect, useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { DashboardData, User } from '../../types';
import { fetchDashboard } from '../../api';
import { Link } from '../../utils/router';
import { button, COMPANY_URL } from '../../components/public/PublicLayout';
import solutionLogo from '../../assets/images/mountech_solution_logo.png';
import Learning from './Learning';
import Teaching from './Teaching';
import Overview from './Overview';

const ROLE_LABEL = { admin: 'Administrator', instructor: 'Instructor', student: 'Student' };
const TITLES = { admin: 'Overview', instructor: 'My teaching', student: 'My learning' };

const LINKS = {
  admin: [{ href: '/courses', label: 'Courses' }, { href: '/workspace?tab=admin&section=access', label: 'Control panel' }],
  instructor: [{ href: '/courses', label: 'Courses' }, { href: '/instructor', label: 'Instructor tools' }, { href: '/workspace?tab=instructor-profile', label: 'My profile' }],
  student: [{ href: '/courses', label: 'Courses' }, { href: '/workspace?tab=grades', label: 'My grades' }],
};

/** The start page after signing in; what it shows depends on the role. */
export default function Dashboard({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(false);
  const role = data?.role || user.role || 'student';

  const load = () => fetchDashboard().then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => { document.title = `${TITLES[role]} | Mountech Academy`; }, [role]);

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3" aria-label="Mountech Academy home">
            <img src={solutionLogo} alt="MounTech Solution" className="h-10 w-auto" />
            <span className="border-l border-slate-200 pl-3 text-lg font-extrabold tracking-tight">Academy</span>
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-x-5 text-sm font-semibold text-slate-700 md:flex">
            {LINKS[role].map((l) => <Link key={l.href} href={l.href} className="hover:text-[#163d63] hover:underline">{l.label}</Link>)}
            <a href={COMPANY_URL} className="hover:text-[#163d63] hover:underline">mountech.com.np</a>
          </nav>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="mobile-menu" className={`${button.secondary} cursor-pointer !px-3 md:hidden`}>
              {menu ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />} Menu
            </button>
            <button type="button" onClick={onSignOut} className={`${button.secondary} cursor-pointer`}>
              <LogOut className="h-4 w-4" aria-hidden="true" /> <span className="max-md:sr-only">Sign out</span>
            </button>
          </div>
        </div>
        {menu && (
          <nav id="mobile-menu" aria-label="Main" className="flex flex-col border-t border-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 md:hidden">
            {LINKS[role].map((l) => <Link key={l.href} href={l.href} className="py-3">{l.label}</Link>)}
            <a href={COMPANY_URL} className="py-3">mountech.com.np</a>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f2c49] to-[#163d63] px-6 py-7 text-white sm:px-8">
          <svg aria-hidden="true" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMax slice" className="pointer-events-none absolute bottom-0 right-0 h-full w-2/3 text-white/10">
            <path fill="currentColor" d="M0 120 L90 40 L140 80 L220 10 L300 90 L340 60 L400 120 Z" />
          </svg>
          <div className="relative">
            <p className="text-sm font-semibold uppercase tracking-wider text-sky-200">{ROLE_LABEL[role]}</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{TITLES[role]}</h1>
            <p className="mt-1 text-sm text-sky-100">Signed in as {user.name}<span className="block break-all">{user.email}</span></p>
            <p className="mt-3 text-sm font-semibold text-white">Learn by building. Climb without limits.</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
            {error} <button type="button" onClick={load} className="cursor-pointer font-semibold underline">Try again</button>
          </div>
        )}
        {!data && !error && <p role="status" className="text-sm text-slate-600">Loading…</p>}

        {data?.role === 'instructor' && !!data.missingProfile?.length && (
          <section aria-labelledby="profile-prompt" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <h2 id="profile-prompt" className="text-base font-bold">Complete your instructor profile</h2>
            <p className="mt-1">Please add {data.missingProfile.join(' and ')}. Learners see these on your courses. A photo and LinkedIn link are optional.</p>
            <Link href="/workspace?tab=instructor-profile" className={`${button.primary} mt-3`}>Add my details</Link>
          </section>
        )}
        {data?.role === 'student' && <Learning data={data.learning} />}
        {data?.role === 'instructor' && <Teaching courses={data.teaching || []} />}
        {data?.role === 'admin' && data.overview && <Overview data={data.overview} onChanged={load} />}

        {/* Staff who are also enrolled in courses keep their learning view */}
        {data && data.role !== 'student' && (data.learning.courses.length > 0 || data.learning.pendingPayments.length > 0) && (
          <div className="space-y-4 border-t border-slate-200 pt-8">
            <h2 className="text-2xl font-extrabold tracking-tight">My learning</h2>
            <Learning data={data.learning} />
          </div>
        )}
      </main>
    </div>
  );
}
