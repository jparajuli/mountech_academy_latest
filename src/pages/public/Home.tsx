import React, { useEffect, useState } from 'react';
import { feeLabel } from '../../utils/fee';
import { Award, Hammer, Map } from 'lucide-react';
import { Course, HomeSettings, LEARNING_PATHS, User } from '../../types';
import { fetchHomeSettings } from '../../api';
import { Link } from '../../utils/router';
import PublicLayout, { button, CONTACT_EMAIL } from '../../components/public/PublicLayout';
import PublicCourseCard from '../../components/public/PublicCourseCard';
import { useCatalog } from './useCatalog';

const STEPS = [
  { icon: Map, title: 'Choose a path', text: 'Pick a learning path or a single course that fits where you are today.' },
  { icon: Hammer, title: 'Learn by building', text: 'Work through lessons and exercises, and write Python in the browser.' },
  { icon: Award, title: 'Earn a certificate', text: 'Complete a course to download your certificate.' },
];

const section = 'mx-auto max-w-6xl px-4 py-14 sm:px-6 scroll-mt-16';
const heading = 'text-2xl sm:text-3xl font-bold tracking-tight';

export default function Home({ user }: { user: User | null }) {
  const { courses } = useCatalog();
  const [settings, setSettings] = useState<HomeSettings | null>(null);

  useEffect(() => {
    fetchHomeSettings().then((res) => setSettings(res.settings)).catch(() => {});
  }, []);

  // Locked or deleted courses simply drop out
  const pick = (ids: string[] = []) => ids.map((id) => courses.find((c) => c.id === id)).filter(Boolean) as Course[];
  const featured = pick(settings?.featuredCourseIds);
  const paths = LEARNING_PATHS.map((p) => ({ ...p, courses: pick(settings?.paths[p.key]) })).filter((p) => p.courses.length > 0);
  const banner = settings?.banner.enabled ? settings.banner : null;

  return (
    <PublicLayout user={user} title="Mountech Academy | Learn by building">
      {banner && (
        <div className="bg-sky-100 px-4 py-2.5 text-center text-sm font-semibold text-sky-950">
          {banner.link.startsWith('/') ? (
            <Link href={banner.link} className="underline">{banner.text}</Link>
          ) : banner.link ? (
            <a href={banner.link} className="underline" target="_blank" rel="noreferrer">{banner.text}</a>
          ) : banner.text}
        </div>
      )}

      <div className="relative overflow-hidden bg-[#0f2c49] text-white">
        <svg aria-hidden="true" viewBox="0 0 600 200" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-40 w-full text-white/5">
          <path fill="currentColor" d="M0 200 L120 70 L180 125 L300 10 L420 135 L470 90 L600 200 Z" />
        </svg>
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <h1 className="max-w-2xl text-4xl sm:text-5xl font-extrabold leading-tight tracking-tight">Learn by building.<br />Climb without limits.</h1>
          <p className="mt-5 max-w-xl text-lg text-sky-100">Practical IT and AI training from MounTech Solution.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link href="/courses" className={button.secondary}>Browse courses</Link>
            {user ? (
              <Link href="/dashboard" className="inline-flex items-center justify-center rounded-lg border border-white/50 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">My dashboard</Link>
            ) : (
              <Link href="/signin?mode=signup" className="inline-flex items-center justify-center rounded-lg border border-white/50 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">Create free account</Link>
            )}
          </div>
        </div>
      </div>

      <section className={section} aria-labelledby="how-heading">
        <h2 id="how-heading" className={heading}>How it works</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-xl border border-slate-200 p-6">
              <s.icon className="h-7 w-7 text-[#163d63]" aria-hidden="true" />
              <h3 className="mt-4 font-bold">{i + 1}. {s.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {featured.length > 0 && (
        <div className="bg-slate-50">
          <section className={section} aria-labelledby="featured-heading">
            <h2 id="featured-heading" className={heading}>Featured courses</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((c) => <PublicCourseCard key={c.id} course={c} />)}
            </div>
          </section>
        </div>
      )}

      {paths.length > 0 && (
        <section id="learning-paths" className={section} aria-labelledby="paths-heading">
          <h2 id="paths-heading" className={heading}>Learning paths</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {paths.map((p) => (
              <div key={p.key} className="rounded-xl border border-slate-200 p-6">
                <h3 className="text-lg font-bold">{p.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{p.text}</p>
                <ol className="mt-4 space-y-3">
                  {p.courses.map((c, i) => (
                    <li key={c.id} className="flex gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold">{i + 1}</span>
                      <span>
                        <Link href={`/courses/${c.id}`} className="font-semibold text-[#163d63] hover:underline">{c.title}</Link>
                        <span className="block text-xs text-slate-600">{c.duration} · {feeLabel(c)}{c.isSample ? ' · Sample' : ''}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="bg-slate-50">
        <section id="about" className={section} aria-labelledby="about-heading">
          <h2 id="about-heading" className={heading}>About</h2>
          <p className="mt-4 max-w-2xl text-slate-700">
            Mountech Academy is the training platform of MounTech Solution, based in Kathmandu, Nepal.
          </p>
          <p className="mt-2 font-semibold text-[#163d63]">Elevating Intelligence. Empowering People.</p>
        </section>
      </div>

      <section className={section} aria-labelledby="pricing-heading">
        <h2 id="pricing-heading" className={heading}>Free and paid courses</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-6">
            <h3 className="font-bold">Free courses</h3>
            <p className="mt-2 text-sm text-slate-600">Create an account, enroll and start straight away.</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-6">
            <h3 className="font-bold">Paid courses</h3>
            <p className="mt-2 text-sm text-slate-600">
              Register for the course and it stays pending until our staff approve it. Do not send money until we contact you with instructions.
            </p>
          </div>
        </div>
      </section>

      <div className="bg-slate-50">
        <section id="community" className={section} aria-labelledby="community-heading">
          <h2 id="community-heading" className={heading}>Community</h2>
          <p className="mt-4 max-w-2xl text-slate-700">Mountech Academy is home to the MLDSN Nepal community. To take part, write to us.</p>
          <a href={`mailto:${CONTACT_EMAIL}?subject=Joining%20MLDSN%20Nepal`} className={`${button.secondary} mt-5`}>Contact the community</a>
        </section>
      </div>
    </PublicLayout>
  );
}
