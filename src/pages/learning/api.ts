import { apiFetch, getToken } from '../../api';

export interface Check { key: string; label: string; met: boolean; detail: string }
export interface Resource { id: number; kind: 'video' | 'document' | 'slides'; title: string; url: string }
export interface Submission {
  id: number; kind: 'capstone' | 'project'; url: string; note: string; submittedAt: string;
  status: 'submitted' | 'passed' | 'needs_work'; grade: number | null; feedback: string; gradedBy: string | null;
}
export interface CertificateState { code: string; issuedAt: string; url: string; withdrawn: boolean }

export interface ClassroomData {
  course: { id: string; title: string; delivery: 'cohort' | 'self-paced' };
  learner: boolean;
  expired: boolean;
  cohort: { name: string; startDate: string; endDate: string; instructorName: string } | null;
  classes: { id: number; title: string; start: string; end: string; counts: boolean; present: boolean | null; recordingUrl: string }[];
  attendance: { classes: number; present: number; percent: number; required: number; needed: number } | null;
  modules: {
    chapter: string; title: string; description: string; done: boolean; uploads: boolean;
    notes: string; resources: Resource[]; quizzes: { id: number; title: string; passed: boolean }[];
  }[];
  checks: Check[];
  submissions: Submission[];
  certificate: CertificateState | null;
}

export interface Cohort {
  id: number; name: string; startDate: string; endDate: string; seats: number; taken: number;
  instructorProfileId: number | null; instructorName: string;
}
export interface ManageData {
  course: { id: string; title: string; delivery: 'cohort' | 'self-paced' };
  cohorts: Cohort[];
  classes: { id: number; title: string; start: string; end: string; cohortId: number | null; marked: number; meetingUrl: string; provider: string; notes: string; recordingUrl: string }[];
  modules: { lessonId: number; title: string; resources: Resource[]; notes: { body: string; published: boolean } | null }[];
  draftExams: number;
  learners: { email: string; name: string; cohortId: number | null }[];
  instructors?: { id: number; name: string }[];
}
export interface GradeRow {
  name: string; email: string; cohort: string;
  attendance: { classes: number; present: number; percent: number };
  modulesDone: number; modulesTotal: number; bestQuiz: number | null;
  capstone: Submission | null; project: Submission | null; certificate: CertificateState | null;
}

const send = (method: string, url: string, body?: object) =>
  apiFetch(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) });

const course = (id: string) => `/api/courses/${id}`;
const admin = (id: string) => `/api/admin/courses/${id}`;

export const getClassroom = (id: string): Promise<ClassroomData> => send('GET', `${course(id)}/classroom`);
export const submitWork = (id: string, body: object) => send('POST', `${course(id)}/submissions`, body);
export const markModules = (id: string, completed: number[]) => send('PUT', `${course(id)}/progress`, { completed });

export const getManage = (id: string): Promise<ManageData> => send('GET', `${course(id)}/manage`);
export const getGradebook = (id: string): Promise<{ rows: GradeRow[] }> => send('GET', `${course(id)}/gradebook`);
export interface AttendanceLearner { email: string; name: string; present: boolean | null; joinedAt: string | null; markedBy: string | null; markedAt: string | null }
export const getAttendance = (id: string, session: number): Promise<{ learners: AttendanceLearner[] }> =>
  send('GET', `${course(id)}/sessions/${session}/attendance`);
export const saveAttendance = (id: string, session: number, marks: object[]) => send('PUT', `${course(id)}/sessions/${session}/attendance`, { marks });
export interface ReportPreview {
  classMinutes: number; lines: number; unmatchedCount: number;
  learners: { email: string; name: string; minutes: number | null; matchedBy: 'email' | 'name' | null }[];
  unmatched: { name: string; email: string; minutes: number }[];
}
// The file is sent as plain text, which the server accepts at a larger size than JSON
export const readAttendanceReport = (id: string, session: number, csv: string): Promise<ReportPreview> =>
  apiFetch(`${course(id)}/sessions/${session}/attendance/import`, { method: 'POST', body: csv, headers: { 'Content-Type': 'text/plain' } });
export const gradeWork = (id: string, submission: number, body: object) => send('PUT', `${course(id)}/submissions/${submission}/grade`, body);
export const saveNotes = (id: string, lesson: number, body: { body: string; published: boolean }) => send('PUT', `${course(id)}/lessons/${lesson}/notes`, body);
export const addResource = (id: string, lesson: number, body: object) => send('POST', `${course(id)}/lessons/${lesson}/resources`, body);
export const removeResource = (id: string, resource: number) => send('DELETE', `${course(id)}/resources/${resource}`);

export const setDelivery = (id: string, delivery: string) => send('PUT', `${admin(id)}/delivery`, { delivery });
export const createCohort = (id: string, body: object) => send('POST', `${admin(id)}/cohorts`, body);
export const updateCohort = (id: string, cohort: number, body: object) => send('PUT', `${admin(id)}/cohorts/${cohort}`, body);
export const removeCohort = (id: string, cohort: number) => send('DELETE', `${admin(id)}/cohorts/${cohort}`);
export const setLearnerCohort = (id: string, email: string, cohortId: number | null) => send('PUT', `${admin(id)}/learners`, { email, cohortId });
export const scheduleClass = (id: string, body: object) => send('POST', `${admin(id)}/sessions`, body);
export const updateClass = (id: string, session: number, body: { meeting_url: string; notes: string; recording_url: string }) =>
  send('PUT', `${course(id)}/sessions/${session}`, body);
export const joinClass = (session: number): Promise<{ meetUrl: string; provider: string; notes: string }> => send('GET', `/api/sessions/${session}/join`);
export const removeClass = (id: string, session: number) => send('DELETE', `${admin(id)}/sessions/${session}`);
export const setWithdrawn = (code: string, withdrawn: boolean) => send('POST', `/api/admin/certificates/${code}/${withdrawn ? 'withdraw' : 'restore'}`);

// A file download that carries the sign-in token in a header, not in the address
export async function download(url: string, filename: string): Promise<{ again?: string }> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (res.status === 409) return { again: (await res.json()).downloadedAt };
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'The download failed.');
  const href = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
  return {};
}
