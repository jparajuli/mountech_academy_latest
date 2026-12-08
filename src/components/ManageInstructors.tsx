import React, { useEffect, useState } from 'react';
import { InstructorProfile } from '../types';
import {
  fetchInstructors, createInstructorProfileAdmin, updateInstructorProfileApi, emailInstructor,
  fetchAdminCoursesList, EmailResult,
} from '../api';

const empty = { user_email: '', full_name: '', academic_title: '', short_bio: '', linkedin_url: '', avatar_url: '' };

const input = 'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-900 focus:outline-2 focus:outline-[#0070f3]';
const label = 'block text-xs font-semibold text-gray-700';
const primary = 'rounded-lg bg-[#163d63] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0f2c49] disabled:opacity-50 cursor-pointer';
const secondary = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer';

export const ManageInstructors: React.FC = () => {
  const [profiles, setProfiles] = useState<InstructorProfile[]>([]);
  const [courses, setCourses] = useState<{ id: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; link?: string; failed?: boolean } | null>(null);
  const [error, setError] = useState('');
  // null: no form. 0: adding. Otherwise the id of the profile being edited.
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState(empty);
  const [courseIds, setCourseIds] = useState<string[]>([]);

  const load = async () => {
    try {
      const [people, list] = await Promise.all([fetchInstructors(), fetchAdminCoursesList()]);
      setProfiles(people.profiles || []);
      setCourses(((list as any).courses || []).map((c: any) => ({ id: c.id, title: c.title })));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const open = (profile?: InstructorProfile) => {
    setError('');
    setNotice(null);
    setEditing(profile ? profile.id : 0);
    setForm(profile ? {
      user_email: profile.user_email || '', full_name: profile.full_name, academic_title: profile.academic_title,
      short_bio: profile.short_bio || '', linkedin_url: profile.linkedin_url || '', avatar_url: profile.avatar_url || '',
    } : empty);
    setCourseIds(profile?.courseIds || []);
  };

  const told = (result: EmailResult, email: string, done: string) =>
    setNotice(result.emailSent ? { text: `${done} We emailed ${email}.` }
      : { failed: true, text: `${done} The email to ${email} could not be sent.${result.inviteLink ? ' Send them this link yourself:' : ''}`, link: result.inviteLink });

  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice(null);
    try {
      await action();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    act(async () => {
      const { user_email, ...details } = form;
      const email = user_email.trim().toLowerCase();
      if (editing) {
        const result = await updateInstructorProfileApi(editing, { ...details, courseIds });
        if (result.emailSent === undefined) setNotice({ text: `Saved ${details.full_name}.` });
        else told(result, email, `Saved ${details.full_name}.`);
      } else {
        told(await createInstructorProfileAdmin({ user_email: email, ...details, courseIds }), email, `Added ${details.full_name}.`);
      }
      setEditing(null);
      await load();
    });
  };

  const field = (key: keyof typeof empty, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={label}>
      {text}
      <input className={input} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
    </label>
  );

  const titleOf = (id: string) => courses.find((c) => c.id === id)?.title || id;

  if (loading) return <p className="py-12 text-center text-sm text-gray-600">Loading instructors...</p>;

  return (
    <div className="space-y-5" id="manage-instructors-view">
      <div aria-live="polite">
        {notice && (
          <div className={`rounded-lg border p-3 text-sm ${notice.failed ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
            {notice.text}
            {notice.link && <code className="mt-1 block break-all text-xs">{notice.link}</code>}
          </div>
        )}
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {editing === null ? (
        <button type="button" className={primary} onClick={() => open()}>Add instructor</button>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="text-sm font-bold text-gray-900">{editing ? 'Edit instructor' : 'Add instructor'}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('full_name', 'Full name', { required: true })}
            {field('user_email', 'Email', { type: 'email', required: true, disabled: !!editing })}
            {field('academic_title', 'Title', { required: true, placeholder: 'For example, Senior Lecturer' })}
            {field('linkedin_url', 'LinkedIn link (optional)', { type: 'url', placeholder: 'https://' })}
            {field('avatar_url', 'Photo link (optional)', { type: 'url', placeholder: 'https://' })}
          </div>
          <label className={label}>
            About (optional, up to 500 characters)
            <textarea className={input} rows={3} maxLength={500} value={form.short_bio} onChange={(e) => setForm({ ...form, short_bio: e.target.value })} />
          </label>
          <fieldset>
            <legend className={label}>Courses they teach</legend>
            <p className="mt-1 text-xs text-gray-600">The course page and your website show the first assigned instructor, in place of the name listed before.</p>
            <div className="mt-2 grid max-h-52 gap-x-4 overflow-y-auto rounded-lg border border-gray-200 p-3 sm:grid-cols-2">
              {courses.map((c) => (
                <label key={c.id} className="flex items-start gap-2 py-1 text-sm text-gray-800">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={courseIds.includes(c.id)}
                    onChange={(e) => setCourseIds(e.target.checked ? [...courseIds, c.id] : courseIds.filter((id) => id !== c.id))}
                  />
                  {c.title}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-gray-600">
            {editing ? 'They are emailed when you give them a new course.' : 'They are emailed when you save. Someone new also gets a link to set a password.'}
          </p>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={primary}>{busy ? 'Saving...' : editing ? 'Save changes' : 'Add and email'}</button>
            <button type="button" className={secondary} onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}

      {profiles.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 bg-white py-10 text-center text-sm text-gray-600">No instructors yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {profiles.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900">{p.full_name}</p>
                <p className="break-all text-xs text-gray-600">{p.academic_title} · {p.user_email}</p>
                <p className="text-xs text-gray-600">{p.courseIds?.length ? p.courseIds.map(titleOf).join(', ') : 'No course assigned'}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" className={secondary} onClick={() => { open(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={() => act(async () => told(await emailInstructor(p.id), p.user_email || '', 'Done.'))}
                >
                  Email again
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ManageInstructors;
