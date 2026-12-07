import React, { useEffect, useState } from 'react';
import { User } from '../../types';
import { navigate } from '../../utils/router';
import PublicLayout, { button, CONTACT_EMAIL } from '../../components/public/PublicLayout';
import { input, label, issuedOn } from './Shell';
import solutionLogo from '../../assets/images/mountech_solution_logo.png';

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

  return (
    <PublicLayout user={user} title="Check a certificate | Mountech Academy">
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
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
          {result && (
            <>
              <p className={`rounded-t-xl border px-5 py-3 font-bold ${result.valid ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
                {result.valid ? '✓ This certificate was issued by Mountech Academy' : 'This certificate has been withdrawn'}
              </p>
              <div className="flex flex-col overflow-hidden rounded-b-xl border border-t-0 border-slate-300 bg-white sm:flex-row">
                <div className="flex items-center gap-3 bg-[#0f2c49] p-4 text-white sm:w-44 sm:flex-col sm:items-start sm:justify-between sm:p-5">
                  <img src={solutionLogo} alt="MounTech Solution" className="h-14 w-auto rounded bg-white p-1.5" />
                  <p className="text-sm font-bold">Mountech Academy</p>
                </div>
                <div className="min-w-0 flex-1 border-[#c29938] p-5 sm:border-l-4 sm:p-8">
                  <p className="font-serif text-2xl font-bold tracking-widest text-[#0f2c49]">CERTIFICATE</p>
                  <p className="text-xs font-bold tracking-[0.3em] text-[#8a6a1f]">OF COMPLETION</p>
                  <dl className="mt-5 space-y-4">
                    <div>
                      <dt className="text-sm text-slate-600">Name</dt>
                      <dd className="break-words font-serif text-3xl font-bold text-[#0f2c49]">{result.learnerName}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-slate-600">Course</dt>
                      <dd className="text-lg font-bold text-[#146c36]">{result.courseTitle}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-10 gap-y-3 border-t border-slate-200 pt-4">
                      <div>
                        <dt className="text-xs text-slate-600">Date issued</dt>
                        <dd className="text-sm font-semibold">{issuedOn(result.issuedAt)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-600">Instructor</dt>
                        <dd className="text-sm font-semibold">{result.instructorName || 'Not stated'}</dd>
                      </div>
                    </div>
                  </dl>
                </div>
              </div>
            </>
          )}
        </div>

        <p className="text-sm text-slate-600">Questions: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </div>
    </PublicLayout>
  );
}
