import React from 'react';
import type { Course } from '../../types';
import { CONTACT_EMAIL, REGISTRATION_STEPS, courseFaq, glanceFacts } from '../../utils/courseFacts';

export function Glance({ course }: { course: Course }) {
  const rows = glanceFacts(course);
  return (
    <section aria-labelledby="glance-title" className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5">
      <h2 id="glance-title" className="text-lg font-bold">At a glance</h2>
      <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">{r.label}</dt>
            <dd className="text-sm text-slate-900">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function HowRegistrationWorks() {
  return (
    <section className="mt-10" aria-labelledby="how-title">
      <h2 id="how-title" className="text-xl font-bold">How registering works</h2>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-slate-700">
        {REGISTRATION_STEPS.map((s) => <li key={s}>{s}</li>)}
      </ol>
    </section>
  );
}

export function CourseFaq({ course }: { course: Course }) {
  return (
    <section className="mt-10" aria-labelledby="faq-title">
      <h2 id="faq-title" className="text-xl font-bold">Questions before you register</h2>
      <div className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200">
        {courseFaq(course).map((f) => (
          <details key={f.q} className="group p-4">
            <summary className="cursor-pointer font-semibold">{f.q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function ContactLine() {
  return (
    <p className="mt-3 text-xs text-slate-600">
      Questions? <a className="font-semibold text-[#163d63] underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </p>
  );
}
