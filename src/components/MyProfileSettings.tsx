import React, { useEffect, useState } from 'react';
import { User } from '../types';
import { fetchInstructorByEmail, saveMyInstructorProfile } from '../api';

const empty = { full_name: '', academic_title: '', short_bio: '', linkedin_url: '', avatar_url: '' };

const input = 'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900 focus:outline-2 focus:outline-[#0070f3]';
const label = 'block text-sm font-semibold text-gray-800';
const hint = 'mt-1 block text-xs font-normal text-gray-600';

/** An instructor's own details. Saving creates the profile if there is none yet. */
export default function MyProfileSettings({ user }: { user: User }) {
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const load = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const { profile } = await fetchInstructorByEmail(user.email);
      const untouched = profile.academic_title === 'Instructor' && !profile.short_bio;
      setForm({
        full_name: profile.full_name || user.name,
        academic_title: untouched ? '' : profile.academic_title || '',
        short_bio: profile.short_bio || '',
        linkedin_url: profile.linkedin_url || '',
        avatar_url: profile.avatar_url || '',
      });
    } catch (err: any) {
      // 404 means no profile yet. Anything else must not show an empty form that could overwrite one.
      if (err.status === 404) setForm({ ...empty, full_name: user.name });
      else setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [user.email]);

  const field = (name: keyof typeof empty) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setForm({ ...form, [name]: e.target.value });
      setSaved(false);
    },
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const { profile } = await saveMyInstructorProfile(form);
      setForm({
        full_name: profile.full_name, academic_title: profile.academic_title, short_bio: profile.short_bio || '',
        linkedin_url: profile.linkedin_url || '', avatar_url: profile.avatar_url || '',
      });
      setSaved(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p role="status" className="text-center text-sm text-gray-600">Loading your profile…</p>;
  if (loadFailed) {
    return (
      <p role="alert" className="mx-auto max-w-2xl rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
        Your profile could not be loaded. <button type="button" onClick={load} className="cursor-pointer font-semibold underline">Try again</button>
      </p>
    );
  }

  return (
    <section aria-labelledby="my-profile-title" className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-8">
      <div>
        <h1 id="my-profile-title" className="text-xl font-extrabold text-gray-900">My instructor profile</h1>
        <p className="mt-1 text-sm text-gray-600">
          Your name, title and photo are shown publicly on the courses you teach. Signed-in learners also see your bio and LinkedIn link.
          Your name appears on certificates for those courses.
        </p>
      </div>

      <form onSubmit={save} className="space-y-4">
        <label className={label}>Full name
          <input className={input} required autoComplete="name" {...field('full_name')} />
        </label>
        <label className={label}>Title
          <input className={input} required placeholder="For example: Lecturer in Computer Science" {...field('academic_title')} />
        </label>
        <div>
          <label className={label}>Short bio
            <textarea className={input} required rows={5} maxLength={500} aria-describedby="bio-count" {...field('short_bio')} />
          </label>
          <p id="bio-count" className={hint}>{500 - form.short_bio.length} characters left</p>
        </div>
        <label className={label}>LinkedIn link (optional)
          <input className={input} type="url" placeholder="https://www.linkedin.com/in/…" {...field('linkedin_url')} />
        </label>
        <label className={label}>Photo link (optional)
          <input className={input} type="url" placeholder="https://…" {...field('avatar_url')} />
          <span className={hint}>The web address of a photo of you that is already online.</span>
        </label>
        {/^https?:\/\//i.test(form.avatar_url) && (
          <img src={form.avatar_url} alt="Preview of your photo" referrerPolicy="no-referrer" className="h-20 w-20 rounded-full border border-gray-200 object-cover" />
        )}

        {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {saved && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">Your profile is saved.</p>}

        <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-[#163d63] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0f2c49] disabled:opacity-50">
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </section>
  );
}
