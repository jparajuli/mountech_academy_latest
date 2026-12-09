import React from 'react';
import { LucideIcon } from 'lucide-react';
import { Link } from '../../utils/router';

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

/** A real progress bar: the native element draws grey in some browsers when nothing is done yet */
export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
      <div className="h-full rounded-full bg-emerald-700" style={{ width: `${pct}%` }} />
    </div>
  );
}

const TONES = {
  ok: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  warn: 'border-amber-300 bg-amber-50 text-amber-950',
  info: 'border-sky-300 bg-sky-50 text-sky-950',
  plain: 'border-slate-300 bg-white text-slate-700',
};
export type Tone = keyof typeof TONES;

/** A small status label; the words carry the meaning, the colour only helps */
export function Chip({ tone = 'plain', icon: Icon, children }: { tone?: Tone; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}{children}
    </span>
  );
}

/** A number or short fact with an icon; a link when href is given */
export function Stat({ icon: Icon, value, label, href, tone = 'plain' }: { icon: LucideIcon; value: React.ReactNode; label: string; href?: string; tone?: Tone }) {
  const body = (
    <>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${TONES[tone]}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0">
        <span className="block text-2xl font-extrabold leading-tight text-[#163d63]">{value}</span>
        <span className="block text-sm text-slate-700">{label}</span>
      </span>
    </>
  );
  const cls = `${card} flex items-center gap-3 !p-4`;
  return href ? <Link href={href} className={`${cls} hover:border-[#163d63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163d63]`}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** An empty list that says what to do next */
export function Empty({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-700">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
