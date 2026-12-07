import React, { useEffect, useState } from 'react';
import { User } from '../../types';
import { navigate } from '../../utils/router';
import PublicLayout, { button, CONTACT_EMAIL } from '../../components/public/PublicLayout';
import { input, label, day } from './Shell';

interface Result { valid: boolean; learnerName: string; courseTitle: string; instructorName: string; issuedAt: string }

/** The public page that confirms a certificate. No sign-in. */
export default function Verify({ user, code }: { user: User | null; code: string }) {
  const [entry, setEntry] = useState(code);
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setEntry(code);
    setResult(null);
    setMessage(code ? 'Checking…' : '');
    if (!code) return;
    fetch(`/api/certificates/${encodeURIComponent(code)}`)
      .then(async (res) => {
        if (res.status === 404) return setMessage('No certificate has this code. Check it and try again.');
        if (!res.ok) throw new Error();
        setResult(await res.json());
        setMessage('');
      })
      .catch(() => setMessage('The certificate could not be checked just now. Try again.'));
  }, [code]);

  const rows = result && [
    ['Name', result.learnerName],
    ['Course', result.courseTitle],
    ['Date issued', day(result.issuedAt)],
    ['Instructor', result.instructorName || 'Not stated'],
  ];

  return (
    <PublicLayout user={user} title="Check a certificate | Mountech Academy">
      <div className="mx-auto max-w-xl space-y-6 px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Check a certificate</h1>

        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const next = entry.trim().toUpperCase();
            if (next) navigate(`/certificates/${encodeURIComponent(next)}`);
          }}
        >
          <label className={`${label} min-w-0 flex-1`}>
            Certificate code
            <input className={`${input} font-mono uppercase`} required placeholder="MTA-…" value={entry} onChange={(e) => setEntry(e.target.value)} />
          </label>
          <button type="submit" className={`${button.primary} cursor-pointer`}>Check</button>
        </form>

        <div role="status">
          {message && <p className="text-sm text-slate-700">{message}</p>}
          {result && rows && (
            <div className={`rounded-xl border p-5 ${result.valid ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'}`}>
              <p className={`text-lg font-bold ${result.valid ? 'text-emerald-900' : 'text-amber-900'}`}>
                {result.valid ? '✓ This certificate was issued by Mountech Academy' : 'This certificate has been withdrawn'}
              </p>
              <dl className="mt-3 space-y-2">
                {rows.map(([term, value]) => (
                  <div key={term} className="flex flex-wrap justify-between gap-x-4 text-sm">
                    <dt className="text-slate-600">{term}</dt>
                    <dd className="font-semibold text-slate-900">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <p className="text-sm text-slate-600">Questions: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </div>
    </PublicLayout>
  );
}
