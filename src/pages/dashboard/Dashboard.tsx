import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { DashboardData, User } from '../../types';
import { fetchDashboard } from '../../api';
import { Link } from '../../utils/router';
import { button, COMPANY_URL } from '../../components/public/PublicLayout';
import solutionLogo from '../../assets/images/mountech_solution_logo.png';
import Learning from './Learning';
import Teaching from './Teaching';
import Overview from './Overview';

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
          <div className="order-3 flex w-full flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-slate-700 md:order-2 md:w-auto">
            <nav aria-label="Main" className="contents">
              {LINKS[role].map((l) => <Link key={l.href} href={l.href} className="hover:text-[#163d63] hover:underline">{l.label}</Link>)}
              <a href={COMPANY_URL} className="hover:text-[#163d63] hover:underline">mountech.com.np</a>
            </nav>
          </div>
          <button type="button" onClick={onSignOut} className={`${button.secondary} order-2 cursor-pointer md:order-3`}>
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{TITLES[role]}</h1>
          <p className="break-all text-sm text-slate-600">{user.name} · {user.email}</p>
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
