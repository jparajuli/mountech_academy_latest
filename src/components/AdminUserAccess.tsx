import React, { useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { adminAddUser, adminDeleteUsers, adminListUsers, adminResendInvite, adminUpdateUser, fetchAdminCoursesList, InviteResult, ManagedUser } from '../api';
import { Course } from '../types';

type Role = ManagedUser['role'];

const ROLES: { value: Role; label: string; help: string }[] = [
  { value: 'student', label: 'Student', help: 'Sees the courses they are enrolled in.' },
  { value: 'instructor', label: 'Instructor', help: 'Teaches and edits the courses assigned to them.' },
  { value: 'admin', label: 'Admin', help: 'Full access to courses, users and payments.' },
];

const ROLE_BADGE: Record<Role, string> = {
  admin: 'bg-rose-50 text-rose-700 border-rose-200',
  instructor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  student: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const STATUS_BADGE: Record<ManagedUser['status'], string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  invited: 'bg-amber-50 text-amber-700 border-amber-200',
  unverified: 'bg-gray-100 text-gray-600 border-gray-200',
  deactivated: 'bg-red-50 text-red-700 border-red-200',
};

const badge = 'inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold capitalize';
const field = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#163d63] disabled:bg-gray-100 disabled:text-gray-500';

// `user` is undefined when adding someone new.
function UserDialog({ user, courses, isSelf, onClose, onSaved }: {
  user?: ManagedUser;
  courses: Course[];
  isSelf: boolean;
  onClose: () => void;
  onSaved: (message: string, link?: string) => void;
}) {
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [role, setRole] = useState<Role>(user?.role ?? 'student');
  const [active, setActive] = useState(user?.status !== 'deactivated');
  const [courseIds, setCourseIds] = useState<string[]>(user?.courseIds ?? []);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const locked = isSelf || !!user?.roleLocked;
  // Courses picked for one role don't carry over to another.
  const changeRole = (next: Role) => {
    setRole(next);
    setCourseIds(next === user?.role ? user.courseIds : []);
  };
  const toggle = (id: string) =>
    setCourseIds((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (user) {
        const res = await adminUpdateUser({
          email: user.email,
          ...(locked ? {} : { role, active }),
          ...(role === 'admin' ? {} : { courseIds }),
        });
        onSaved(res.message, res.inviteLink);
      } else {
        const res = await adminAddUser({ name, email, role, courseIds: role === 'admin' ? [] : courseIds });
        onSaved(
          res.emailSent ? `Added ${name}. We emailed ${email} a link to set a password.`
            : `Added ${name}, but the invite email could not be sent. Send them this link yourself:`,
          res.inviteLink
        );
      }
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-gray-900/50 flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="user-dialog-title" className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 id="user-dialog-title" className="text-lg font-bold text-gray-900">{user ? 'Edit access' : 'Add user'}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-700 hover:text-gray-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="block text-sm font-medium text-gray-700">
          Full name
          <input className={`${field} mt-1`} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} disabled={!!user} autoFocus />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Email
          <input className={`${field} mt-1`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={!!user} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Role
          <select id="user-role" className={`${field} mt-1`} value={role} onChange={(e) => changeRole(e.target.value as Role)} disabled={locked}>
            {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          <span className="block mt-1 text-xs font-normal text-gray-500">
            {user?.roleLocked ? 'Set by server settings (ADMIN_EMAILS or INSTRUCTOR_EMAILS).'
              : isSelf ? "You can't change your own role."
              : ROLES.find((r) => r.value === role)!.help}
          </span>
        </label>

        {role !== 'admin' && (
          <fieldset>
            <legend className="text-sm font-medium text-gray-700">
              {role === 'instructor' ? 'Teaches these courses' : 'Enrolled in these courses'}
            </legend>
            <div className="mt-1 border border-gray-200 rounded-lg max-h-44 overflow-y-auto divide-y divide-gray-100">
              {courses.map((c) => {
                const finished = role === 'student' && !!user?.completedCourseIds.includes(c.id);
                return (
                  <label key={c.id} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-800 cursor-pointer">
                    <input type="checkbox" checked={courseIds.includes(c.id)} onChange={() => toggle(c.id)} disabled={finished} />
                    <span className="flex-1">{c.title}</span>
                    {finished ? <span className="text-xs text-slate-700">Completed</span>
                      : c.isPaid && role === 'student' ? <span className="text-xs text-amber-700">Paid</span> : null}
                  </label>
                );
              })}
            </div>
            {role === 'student' && <p className="mt-1 text-xs text-gray-500">Adding a paid course gives access without payment.</p>}
          </fieldset>
        )}

        {user && !locked && (
          <label className="flex items-center gap-2 text-sm text-gray-800">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Account is active (untick to block sign-in)
          </label>
        )}

        {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer">Cancel</button>
          <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-[#163d63] rounded-lg hover:bg-[#0f2c49] disabled:opacity-50 cursor-pointer">
            {saving ? 'Saving…' : user ? 'Save changes' : 'Add and invite'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AdminUserAccess({ currentEmail }: { currentEmail: string }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [dialog, setDialog] = useState<{ user?: ManagedUser } | null>(null);
  const [notice, setNotice] = useState<{ text: string; link?: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () =>
    Promise.all([adminListUsers(), fetchAdminCoursesList()])
      .then(([u, c]) => {
        setUsers(u.users);
        setCourses(c.courses);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const resend = async (user: ManagedUser) => {
    setError('');
    try {
      const res: InviteResult = await adminResendInvite(user.email);
      setNotice({ text: res.emailSent ? `Invite sent to ${user.email}.` : `The email could not be sent. Send ${user.name} this link yourself:`, link: res.inviteLink });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Only accounts the server will delete: deactivated, never verified, no records
  const remove = async (list: ManagedUser[]) => {
    const what = list.length === 1 ? `Delete ${list[0].email}?` : `Delete ${list.length} deactivated accounts that never verified their email?`;
    if (!window.confirm(`${what} This cannot be undone. A note stays in the activity log.`)) return;
    setError('');
    setNotice(null);
    try {
      const res = await adminDeleteUsers(list.map((u) => u.email));
      const left = res.skipped.length ? ` ${res.skipped.length} could not be deleted: ${res.skipped.map((s) => `${s.email} (${s.reason})`).join('; ')}` : '';
      setNotice({ text: `Deleted ${res.deleted.length} ${res.deleted.length === 1 ? 'account' : 'accounts'}.${left}` });
    } catch (err: any) {
      setError(err.message);
    }
    load();
  };

  const needle = query.trim().toLowerCase();
  const shown = users.filter(
    (u) => (roleFilter === 'all' || u.role === roleFilter) && (!needle || `${u.name} ${u.email}`.toLowerCase().includes(needle))
  );
  const deletable = shown.filter((u) => u.canDelete);
  const title = (id: string) => courses.find((c) => c.id === id)?.title ?? id;
  const isSelf = (u?: ManagedUser) => !!u && u.email.toLowerCase() === currentEmail.toLowerCase();

  return (
    <div id="admin-user-access" className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input className={`${field} pl-9`} placeholder="Search name or email" aria-label="Search users" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className={`${field} sm:w-44`} aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | Role)}>
          <option value="all">All roles</option>
          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}s</option>)}
        </select>
        <button type="button" id="btn-add-user" onClick={() => { setNotice(null); setDialog({}); }} className="flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#163d63] rounded-lg hover:bg-[#0f2c49] cursor-pointer">
          <Plus className="w-4 h-4" /> Add user
        </button>
      </div>

      {deletable.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <span>{deletable.length} deactivated {deletable.length === 1 ? 'account' : 'accounts'} never verified {deletable.length === 1 ? 'its' : 'their'} email and {deletable.length === 1 ? 'has' : 'have'} no courses, results or sign-ins.</span>
          <button type="button" id="btn-delete-unverified" onClick={() => remove(deletable)} className="cursor-pointer rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800">
            Delete {deletable.length === 1 ? 'it' : `all ${deletable.length}`}
          </button>
        </div>
      )}

      {notice && (
        <div role="status" className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
          {notice.text}
          {notice.link && <code className="block mt-1 break-all select-all bg-white border border-emerald-200 rounded p-2 text-xs">{notice.link}</code>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

      <div className="relative bg-white border border-gray-200 rounded-2xl overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Courses</th>
              <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {shown.map((u) => (
              <tr key={u.email}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-gray-900">{u.name}{isSelf(u) && <span className="ml-1 text-xs font-normal text-slate-700">(you)</span>}</div>
                  <div className="text-xs text-gray-500">{u.email}</div>
                </td>
                <td className="px-4 py-3"><span className={`${badge} ${ROLE_BADGE[u.role]}`}>{u.role}</span></td>
                <td className="px-4 py-3"><span className={`${badge} ${STATUS_BADGE[u.status]}`}>{u.status}</span></td>
                <td className="px-4 py-3 text-gray-700" title={u.courseIds.map(title).join('\n')}>
                  {u.role === 'admin' ? 'All' : u.courseIds.length === 0 ? <span className="text-slate-700">None</span>
                    : u.courseIds.length === 1 ? title(u.courseIds[0]) : `${u.courseIds.length} courses`}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {(u.status === 'invited' || u.status === 'unverified') && (
                    <button type="button" onClick={() => resend(u)} className="mr-3 text-sm font-semibold text-gray-600 hover:underline cursor-pointer">Send invite</button>
                  )}
                  <button type="button" onClick={() => { setNotice(null); setDialog({ user: u }); }} className="text-sm font-semibold text-[#163d63] hover:underline cursor-pointer">Edit</button>
                  {u.canDelete && (
                    <button type="button" onClick={() => remove([u])} className="ml-3 text-sm font-semibold text-red-700 hover:underline cursor-pointer">
                      Delete<span className="sr-only"> {u.email}</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">{loading ? 'Loading users…' : 'No users match.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-gray-500">People who sign up on their own start as students. To remove a spam sign-up, deactivate it first; then Delete appears if it never verified and has no records.</p>

      {dialog && (
        <UserDialog
          user={dialog.user}
          courses={courses}
          isSelf={isSelf(dialog.user)}
          onClose={() => setDialog(null)}
          onSaved={(text, link) => { setDialog(null); setNotice({ text, link }); load(); }}
        />
      )}
    </div>
  );
}
