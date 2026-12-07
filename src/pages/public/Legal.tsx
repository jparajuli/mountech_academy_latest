import React from 'react';
import { User } from '../../types';
import PublicLayout, { CONTACT_EMAIL } from '../../components/public/PublicLayout';

export default function Legal({ user, name }: { user: User | null; name: 'Privacy' | 'Terms' }) {
  return (
    <PublicLayout user={user} title={`${name} | Mountech Academy`}>
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
        <p className="mt-4 text-slate-700">This page is still being written.</p>
        <p className="mt-2 text-slate-700">
          Questions in the meantime: <a className="font-semibold text-[#163d63] underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>
      </div>
    </PublicLayout>
  );
}
