// One page for who we are, the MLDSN Nepal community, and working with us as a trainer.
import React, { useEffect } from 'react';
import { User } from '../../types';
import PublicLayout, { button, COMPANY_URL, CONTACT_EMAIL } from '../../components/public/PublicLayout';

const COMMUNITY_URL = 'https://mldsnnepal.org';
const section = 'mt-14 scroll-mt-20';
const heading = 'text-2xl font-bold tracking-tight';
const card = 'rounded-xl border border-slate-200 p-5';

const mail = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;

const LOOKING_FOR = [
  'Hands-on, relevant experience in the subject you would teach, from work, research or building real projects.',
  'A wish to teach by building: exercises, small projects and clear explanations, so learners can do things themselves.',
  'Willingness to prepare course material, with exams that check what learners have understood.',
];

const STEPS = [
  { title: 'Write to us', text: 'Tell us who you are, the subject you could teach and your relevant experience. A link to your profile, portfolio or publications helps.' },
  { title: 'We talk', text: 'We reply to discuss the course, the audience and how you would teach it.' },
  { title: 'Teach on the Academy', text: 'Trainers get an instructor account to build their course, post material and run classes in the Academy.' },
];

export default function About({ user }: { user: User | null }) {
  // Old links to the separate Community section land here
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <PublicLayout user={user} title="About | Mountech Academy">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">About Mountech Academy</h1>
        <p className="mt-4 text-slate-700 leading-relaxed">
          Mountech Academy is the training platform of <a href={COMPANY_URL} className="font-semibold text-[#163d63] hover:underline">MounTech Solution</a>, based in Kathmandu, Nepal.
        </p>
        <p className="mt-2 font-semibold text-[#163d63]">Elevating Intelligence. Empowering People.</p>
        <p className="mt-2 text-slate-700">Learn by building. Climb without limits.</p>
        <p className="mt-4 text-sm text-slate-600">
          On this page: <a href="#community" className="text-[#163d63] hover:underline">Community</a> · <a href="#careers" className="text-[#163d63] hover:underline">Careers</a> · <a href="#trainers" className="text-[#163d63] hover:underline">Become a trainer</a>
        </p>

        <section id="community" className={section} aria-labelledby="community-heading">
          <h2 id="community-heading" className={heading}>Community</h2>
          <p className="mt-4 text-slate-700 leading-relaxed">
            Mountech Academy is home to the MLDSN Nepal community. MLDSN Nepal runs workshops, webinars and panels on machine learning and data science, and keeps the record of its past events on its own website.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href={COMMUNITY_URL} className={button.primary}>Visit MLDSN Nepal</a>
            <a href={mail('Joining MLDSN Nepal')} className={button.secondary}>Contact the community</a>
          </div>
        </section>

        <section id="careers" className={section} aria-labelledby="careers-heading">
          <h2 id="careers-heading" className={heading}>Careers</h2>
          <p className="mt-4 text-slate-700 leading-relaxed">
            We do not list fixed vacancies on this page. If you would like to work with MounTech Solution or Mountech Academy, write to us with what you do and what you would like to work on, and we will get back to you.
          </p>
          <a href={mail('Careers at Mountech Academy')} className={`${button.secondary} mt-5`}>Write to us about careers</a>
          <p className="mt-2 text-sm text-slate-600">Opens an email to {CONTACT_EMAIL}.</p>
        </section>

        <section id="trainers" className={section} aria-labelledby="trainers-heading">
          <h2 id="trainers-heading" className={heading}>We are looking for trainers</h2>
          <p className="mt-4 text-slate-700 leading-relaxed">
            We are looking for trainers with relevant experience to teach on Mountech Academy.
          </p>
          <h3 className="mt-6 font-bold">What we look for</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
            {LOOKING_FOR.map((t) => <li key={t}>{t}</li>)}
          </ul>
          <h3 className="mt-8 font-bold">How it works</h3>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className={card}>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-sm font-bold">{i + 1}</span>
                <p className="mt-3 font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-slate-600">{s.text}</p>
              </li>
            ))}
          </ol>
          <a href={mail('Trainer application')} className={`${button.primary} mt-6`}>Apply to be a trainer</a>
          <p className="mt-2 text-sm text-slate-600">Opens an email to {CONTACT_EMAIL}.</p>
        </section>
      </div>
    </PublicLayout>
  );
}
