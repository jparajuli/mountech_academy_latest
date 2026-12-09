// A short, plain guide for instructors and admins
import React from 'react';
import { Link } from '../../utils/router';
import { card, Section, textLink } from '../dashboard/ui';
import Shell from './Shell';

const Steps = ({ items }: { items: React.ReactNode[] }) => (
  <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-800">{items.map((item, i) => <li key={i}>{item}</li>)}</ol>
);

export default function Guide({ isAdmin }: { isAdmin: boolean }) {
  return (
    <Shell title="Instructor guide" subtitle="How to run a course: classes, attendance, materials and grading" staff error="" loading={false}>
      <nav aria-label="On this page" className={`${card} text-sm`}>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {[['open', 'Open your course'], ['classes', 'Classes'], ['attendance', 'Attendance'], ['materials', 'Videos and files'], ['notes', 'Notes and exams'], ['grading', 'Grading']].map(([id, name]) => (
            <li key={id}><a href={`#${id}`} className={textLink}>{name}</a></li>
          ))}
        </ul>
      </nav>

      <Section title="Open your course">
        <div id="open" className={`${card} space-y-2 text-sm text-slate-800`}>
          <p>Sign in, open your dashboard and choose the course. Everything below is on the course's manage page, which has four tabs: Cohorts and learners, Classes and attendance, Modules and materials, and Grading.</p>
          <p>Only admins and the instructors assigned to a course can open its manage page. Learners see the same course on their own progress page.</p>
        </div>
      </Section>

      <Section title="Classes">
        <div id="classes" className={`${card} space-y-3`}>
          <p className="text-sm text-slate-800">Classes happen in Google Meet, Zoom, Microsoft Teams or Jitsi. The academy stores the link and gives it only to learners of that cohort who have been approved.</p>
          <Steps items={[
            isAdmin ? <>Admins: open <b>Classes and attendance</b>, fill in the class title, cohort, start time and length, paste the meeting link and press <b>Schedule class</b>.</> : <>Admins schedule classes. Ask an admin to add yours, or to change its time.</>,
            <>To add or change the link, notes or recording later, press <b>Link and recording</b> on the class. Leave the link empty to use a private Jitsi room the academy makes.</>,
            <>Learners can press Join from 5 minutes before the start. They also get a calendar file, and an email reminder shortly before the class when the academy's reminder job is running.</>,
            <>After the class, paste the recording link into the same form so learners can watch it from their progress page.</>,
          ]} />
        </div>
      </Section>

      <Section title="Attendance">
        <div id="attendance" className={`${card} space-y-3`}>
          <Steps items={[
            <>Once a class has started, press <b>Attendance</b> on it and tick everyone who was there. Press <b>Save attendance</b>.</>,
            <>"Opened the class link" only shows that a learner pressed Join. It does not prove they stayed, so you decide who was present.</>,
            <>To save time, press <b>Import a Google Meet or Zoom report</b>, choose the CSV attendance report of the meeting and set the minimum minutes. Learners are matched by email and ticked for you to check. Nothing is saved until you press Save attendance.</>,
            <>Every change is kept with who made it and when. <b>Download CSV</b> gives a spreadsheet for the course or one cohort.</>,
            <>A learner needs to be marked present at 80% of the cohort's classes to earn a certificate.</>,
          ]} />
        </div>
      </Section>

      <Section title="Videos and files">
        <div id="materials" className={`${card} space-y-3`}>
          <Steps items={[
            <>Open <b>Modules and materials</b>, find the module and choose <b>Add a video or file</b>. Give it a title, choose the file and press <b>Upload</b>. Keep the page open until it finishes.</>,
            <>Files can be pdf, slides, Word, Excel, csv, text, markdown, notebooks (.ipynb) and images, up to 100 MB. Videos can be mp4, mov, webm, m4v or mkv, up to 2 GB.</>,
            <>A video shows <b>Processing</b> for a few minutes, then <b>Ready</b>. If it shows Failed, read the message and upload it again.</>,
            <>New items are hidden. Press <b>Show to learners</b> when an item is ready. <b>Hide</b> removes it from learners; nothing is ever deleted.</>,
            <>Use <b>Add a link</b> for Google Drive, YouTube or other sites. The academy cannot control who can open a Drive file, so share it in Drive with your learners first.</>,
            <>Use <b>Move up</b> and <b>Move down</b> to set the order learners see.</>,
          ]} />
        </div>
      </Section>

      <Section title="Notes and exams">
        <div id="notes" className={`${card} space-y-3`}>
          <Steps items={[
            <>Under each module, open <b>Lesson notes</b>, write them, check the preview and press <b>Publish</b>. A draft is not visible to learners.</>,
            <>Quizzes and exams are made in the exam builder (the link is at the top of Modules and materials). Learners see an exam only after it is published. Once a final exam is published, passing it is needed for a certificate.</>,
          ]} />
        </div>
      </Section>

      <Section title="Grading">
        <div id="grading" className={`${card} space-y-3`}>
          <Steps items={[
            <>Open <b>Grading</b>. Learners send a link to their capstone and project. Open it, then press <b>Pass</b> or <b>Needs more work</b>, with optional feedback and a grade out of 100.</>,
            <>Learners can send again after "Needs more work". Earlier submissions and feedback are kept.</>,
            <>The certificate is issued when attendance, modules, capstone, project and any published final exam are all complete.</>,
          ]} />
        </div>
      </Section>

      <p className="text-sm text-slate-600"><Link href="/dashboard" className={textLink}>Back to my dashboard</Link></p>
    </Shell>
  );
}
