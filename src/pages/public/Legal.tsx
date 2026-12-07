// DRAFT for review by MounTech Solution. Describes what the app does today:
// update it whenever the data the app handles changes.
import React from 'react';
import { User } from '../../types';
import PublicLayout, { CONTACT_EMAIL } from '../../components/public/PublicLayout';

type Section = [heading: string, points: string[]];

const PAGES: Record<'Privacy' | 'Terms', { intro: string; sections: Section[] }> = {
  Privacy: {
    intro: 'Mountech Academy is run by MounTech Solution, Kathmandu, Nepal. This page explains what we keep about you and why.',
    sections: [
      ['What we keep', [
        'Your name and email address. Your password is stored only in scrambled (hashed) form.',
        'A record of sign-ins to your account.',
        'Your courses, payment status and payment reference, exam answers and results, and certificate downloads.',
        'Ratings and reviews you write. Other people can see them with your name.',
        'For instructors: the profile you fill in, such as title, biography, photo and links. It is shown on course pages.',
        'We do not ask for or store card or bank account details.',
      ]],
      ['Why', ['To run your account, give you access to your courses, record your results, issue certificates and send you emails about your account.']],
      ['In your browser', ['We keep you signed in, and remember some lesson progress and answers, using your browser’s storage.']],
      ['Services we use', [
        'Vercel hosts the website and Turso stores the database. An email provider delivers our messages.',
        'Google Fonts and jsDelivr deliver fonts and the in-browser Python runtime, so your browser connects to them.',
        'Live classes use Jitsi. Course videos and documents may be delivered by Mux and Cloudflare.',
        'If you choose Google or LinkedIn sign-in, or save code to Google Drive, those companies handle that step.',
        'When instructors use the slide generator, their instructions are sent to Google Gemini.',
      ]],
      ['Your choices', ['You can ask to see, correct or delete your information by emailing us.']],
    ],
  },
  Terms: {
    intro: 'These terms apply when you use Mountech Academy, run by MounTech Solution, Kathmandu, Nepal.',
    sections: [
      ['Your account', [
        'Give your real name and email address, and keep your password to yourself.',
        'We may deactivate an account that is misused or breaks these terms.',
      ]],
      ['Courses and payment', [
        'Free courses are open once you enroll.',
        'A registration for a paid course stays pending until our staff approve it. Do not send money until we contact you with instructions.',
        'Courses marked “Sample” show how the platform works and may change or be removed.',
      ]],
      ['Using the materials', [
        'Course materials are for your own learning. Do not copy, resell or publish them without permission.',
        'Do not try to access other people’s accounts or disrupt the service.',
      ]],
      ['Certificates', ['A certificate records that you completed a course on this platform. It is not an accredited academic qualification.']],
      ['The service', ['We work to keep the academy available but cannot promise it will always be. These terms may change; the current version is on this page.']],
    ],
  },
};

export default function Legal({ user, name }: { user: User | null; name: 'Privacy' | 'Terms' }) {
  const page = PAGES[name];
  return (
    <PublicLayout user={user} title={`${name} | Mountech Academy`}>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
        <p className="mt-4 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900">
          Draft: this page is still under review.
        </p>
        <p className="mt-6 text-slate-700">{page.intro}</p>
        {page.sections.map(([heading, points]) => (
          <section key={heading} className="mt-8">
            <h2 className="text-xl font-bold">{heading}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
              {points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </section>
        ))}
        <p className="mt-8 text-slate-700">
          Questions: <a className="font-semibold text-[#163d63] underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>
      </div>
    </PublicLayout>
  );
}
