import React from 'react';

export const card = 'rounded-xl border border-slate-200 bg-white p-5';
export const textLink = 'font-semibold text-[#163d63] underline underline-offset-2 hover:text-[#0f2c49]';

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Date and time in the reader's own time zone, with the zone named so nobody has to guess */
export const whenZone = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
