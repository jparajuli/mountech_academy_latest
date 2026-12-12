import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { User } from '../../types';
import { Link, rememberReturnTo, usePath } from '../../utils/router';
import solutionLogo from '../../assets/images/mountech_solution_logo.png';

export const CONTACT_EMAIL = 'aimldsn@gmail.com';
export const COMPANY_URL = 'https://mountech.com.np';

export const button = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#163d63] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0f2c49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163d63]',
  secondary: 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163d63]',
};

const NAV = [
  { href: '/courses', label: 'Courses' },
  { href: '/#learning-paths', label: 'Learning paths' },
  { href: '/ai-in-school', label: 'AI in School' },
  { href: '/ai-training', label: 'AI Training' },
  { href: '/about', label: 'About' },
];

function Account({ user }: { user: User | null }) {
  if (user) return <Link href="/dashboard" className={button.primary}>My dashboard</Link>;
  // A fresh visit to sign-in forgets any course remembered earlier
  const forget = () => rememberReturnTo(null);
  return (
    <>
      <Link href="/signin" onClick={forget} className={button.secondary}>Sign in</Link>
      <Link href="/signin?mode=signup" onClick={forget} className={button.primary}>Create free account</Link>
    </>
  );
}

export default function PublicLayout({ user, title, children }: { user: User | null; title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePath();

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => setOpen(false), [path]);

  // Jump to a section when arriving from another page, once its content exists
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  });

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 font-sans">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-white focus:px-3 focus:py-2 focus:rounded">Skip to content</a>

      <aside aria-label="MounTech Solution" className="bg-[#0f2c49] text-xs text-sky-100">
        <div className="mx-auto max-w-6xl px-4 py-1.5 sm:px-6">
          <a href={COMPANY_URL} className="hover:underline focus-visible:outline-2 focus-visible:outline-white">← MounTech Solution · mountech.com.np</a>
        </div>
      </aside>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3 shrink-0" aria-label="Mountech Academy home">
            <img src={solutionLogo} alt="MounTech Solution" className="h-10 w-auto" />
            <span className="border-l border-slate-200 pl-3 text-lg font-extrabold tracking-tight">Academy</span>
          </Link>
          <nav aria-label="Main" className="hidden xl:flex items-center gap-5 text-sm font-semibold text-slate-700">
            {NAV.map((n) => <Link key={n.href} href={n.href} onClick={() => document.getElementById(n.href.split('#')[1])?.scrollIntoView()} className="hover:text-[#163d63] hover:underline">{n.label}</Link>)}
          </nav>
          <div className="hidden xl:flex items-center gap-2"><Account user={user} /></div>
          <button type="button" className="xl:hidden rounded-lg border border-slate-300 p-2" aria-expanded={open} aria-controls="mobile-menu" aria-label="Menu" onClick={() => setOpen(!open)}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <div id="mobile-menu" className="xl:hidden border-t border-slate-200 px-4 py-4 space-y-4">
            <nav aria-label="Main" className="flex flex-col gap-3 text-base font-semibold text-slate-700">
              {NAV.map((n) => <Link key={n.href} href={n.href} onClick={() => setOpen(false)}>{n.label}</Link>)}
            </nav>
            <div className="flex flex-col gap-2"><Account user={user} /></div>
          </div>
        )}
      </header>

      <main id="content" className="flex-1">{children}</main>

      <footer className="bg-[#0f2c49] text-sky-100">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 sm:grid-cols-3">
          <div>
            <p className="text-base font-bold text-white">Mountech Academy</p>
            <p className="mt-1 text-sm">Learn by building. Climb without limits.</p>
          </div>
          <ul className="space-y-2 text-sm">
            <li><Link href="/courses" className="hover:underline">Courses</Link></li>
            <li><Link href="/ai-in-school" className="hover:underline">AI in School</Link></li>
            <li><Link href="/ai-training" className="hover:underline">AI Training</Link></li>
            <li><Link href="/certificates" className="hover:underline">Check a certificate</Link></li>
            <li><Link href="/about" className="hover:underline">About, community and careers</Link></li>
            <li><Link href="/about#trainers" className="hover:underline">Become a trainer</Link></li>
            <li><a href={`mailto:${CONTACT_EMAIL}`} className="hover:underline break-all">{CONTACT_EMAIL}</a></li>
          </ul>
          <ul className="space-y-2 text-sm">
            <li><Link href="/privacy" className="hover:underline">Privacy</Link></li>
            <li><Link href="/terms" className="hover:underline">Terms</Link></li>
            <li><a href={COMPANY_URL} className="hover:underline">mountech.com.np</a></li>
          </ul>
        </div>
        <p className="border-t border-white/10 px-4 py-4 text-center text-xs text-sky-100/80">© {new Date().getFullYear()} MounTech Solution</p>
      </footer>
    </div>
  );
}
