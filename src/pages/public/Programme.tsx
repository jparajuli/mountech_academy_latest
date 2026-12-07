// Information pages for the two programmes delivered to institutions rather
// than to individual accounts. The text is copied from mountech.com.np.
import React from 'react';
import { User } from '../../types';
import PublicLayout, { button, CONTACT_EMAIL } from '../../components/public/PublicLayout';
import modules from '../../data/schoolModules.json';

const section = 'mt-12';
const heading = 'text-xl font-bold';
const card = 'rounded-xl border border-slate-200 p-5';
const BANDS = ['Grades 7–8', 'Grades 9–10', 'Grades 11–12'];

const enquiry = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;

function Page({ user, title, tags, intro, subject, action, children }: {
  user: User | null; title: string; tags: string; intro: string; subject: string; action: string; children: React.ReactNode;
}) {
  const enquire = (
    <div>
      <a href={enquiry(subject)} className={button.primary}>{action}</a>
      <p className="mt-2 text-sm text-slate-600">Opens an email to {CONTACT_EMAIL}.</p>
    </div>
  );
  return (
    <PublicLayout user={user} title={`${title} | Mountech Academy`}>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <p className="text-sm font-semibold text-slate-600">{tags}</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-4 text-slate-700 leading-relaxed">{intro}</p>
        <div className="mt-6">{enquire}</div>
        {children}
        <div className="mt-12 border-t border-slate-200 pt-8">{enquire}</div>
      </div>
    </PublicLayout>
  );
}

function Cards({ items }: { items: { kicker?: string; title: string; text: string }[] }) {
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2">
      {items.map((i) => (
        <li key={i.title} className={card}>
          {i.kicker && <p className="text-xs font-semibold text-slate-600">{i.kicker}</p>}
          <h3 className="font-bold">{i.title}</h3>
          <p className="mt-1 text-sm text-slate-600">{i.text}</p>
        </li>
      ))}
    </ul>
  );
}

const Points = ({ items }: { items: string[] }) => (
  <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-700">{items.map((i) => <li key={i}>{i}</li>)}</ul>
);

export function SchoolPage({ user }: { user: User | null }) {
  return (
    <Page user={user} title="AI in School: AI Literacy & Responsible AI" subject="AI in School enquiry" action="Bring the programme to your school"
      tags="On-site · Grades 7–12 · 36 hours · No coding required"
      intro="A 36-hour capacity-building programme for secondary students, delivered as 12 three-hour modules. It is not a programming course. Students learn to understand AI, use it well, question it, use it responsibly and apply it across their school subjects. Activities use Nepal-relevant examples and can be delivered in Nepali or English.">
      <p className="mt-6 rounded-xl bg-slate-50 p-4 font-semibold">Learn with AI, not outsource learning to AI.</p>

      <section className={section}>
        <h2 className={heading}>Three grade bands, one connected pathway</h2>
        <Cards items={[
          { kicker: 'Grades 7–8 · Explore', title: 'AI Explorer', text: 'Discovery, games, visual activities, everyday AI, basic prompting, safety and asking good questions.' },
          { kicker: 'Grades 9–10 · Investigate', title: 'AI Problem Solver', text: 'Adds training data, bias, evidence, prompt iteration, hallucinations, source verification and ethical dilemmas.' },
          { kicker: 'Grades 11–12 · Evaluate', title: 'Responsible AI Innovator', text: 'Adds model limitations, reliability, intellectual property, social consequences, research methods and responsible innovation.' },
        ]} />
      </section>

      <section className={section}>
        <h2 className={heading}>36-hour syllabus</h2>
        <p className="mt-1 text-sm text-slate-600">Open a module to see objectives and how each grade band is assessed.</p>
        <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
          {modules.map((m, i) => (
            <details key={m.title} className="p-4">
              <summary className="cursor-pointer font-semibold">
                {i + 1}. {m.title} <span className="font-normal text-slate-600">· 3 h · {m.focus}</span>
              </summary>
              <p className="mt-3 text-sm font-semibold">Students will</p>
              <ul className="list-disc pl-5 text-sm text-slate-700">{m.will.map((w) => <li key={w}>{w}</li>)}</ul>
              <p className="mt-3 text-sm"><span className="font-semibold">Hands-on:</span> {m.activity}</p>
              <p className="mt-3 text-sm font-semibold">Assessment by grade band</p>
              <ul className="text-sm text-slate-700">{m.assess.map((a, b) => <li key={a}><span className="font-medium">{BANDS[b]}:</span> {a}</li>)}</ul>
            </details>
          ))}
        </div>
      </section>

      <section className={section}>
        <h2 className={heading}>Sample programmes for schools</h2>
        <Cards items={[
          { kicker: '36 h · one term', title: 'Full programme', text: 'All 12 modules as weekly 3-hour sessions, ending with an AI Innovation Day for parents and the community.' },
          { kicker: '6 days · 6 h/day', title: 'Holiday bootcamp', text: 'Two modules a day during winter or summer break. Same 36 hours and assessment, delivered intensively.' },
          { kicker: '1 day · 6 h', title: 'AI taster workshop', text: 'AI or Not AI?, Predict the Next Word and AI Detective, for a school deciding whether to adopt the full programme.' },
          { kicker: '6 h · before launch', title: 'Teacher preparation', text: 'Six one-hour sessions that prepare teachers to run the programme and set classroom AI rules.' },
        ]} />
      </section>

      <section className={section}>
        <h2 className={heading}>Classroom requirements</h2>
        <p className="mt-3 text-slate-700">Teacher computer and projector, a school-approved AI tool, about one device per 2–4 students, printed activity cards, poster paper and markers. Machine-learning games, ethics court and prompt planning all work without devices.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>On completion: Certificate in AI Literacy & Responsible AI</h2>
        <p className="mt-3 text-slate-700">Awarded at the student’s grade-band level. It recognises practical AI literacy, critical thinking and responsible use — not “AI expertise”.</p>
        <Points items={['80%+ attendance', 'Core practical activities completed', 'Safe, responsible AI use demonstrated', 'Verification activities completed', 'Portfolio submitted & Innovation Challenge completed', 'Minimum 60/100 overall']} />
      </section>
    </Page>
  );
}

export function TrainingPage({ user }: { user: User | null }) {
  const tiers = [
    { name: 'Tier 1: AI Foundations & Public-Sector Literacy', who: 'Policymakers · department heads · administrative staff · no coding', topics: ['Generative AI and everyday productivity tools', 'AI in administration: document summarisation, automated reporting', 'Data privacy, cybersecurity basics, spotting hallucinations', 'Policy implications and the ethics of algorithmic decisions'] },
    { name: 'Tier 2: Applied Data Science & Workflow Automation', who: 'IT officers · operations managers · data analysts', topics: ['Data analysis and dashboards for public policy (Python, pandas)', 'Automating workflows with custom GPTs and secure API integrations', 'Predictive models for resource allocation — health supplies, infrastructure', 'Clean data pipelines from legacy records'] },
    { name: 'Tier 3: Enterprise AI, Agentic Systems & DPI Integration', who: 'Systems architects · lead developers · national IT teams', topics: ['Event-driven multi-agent architectures for complex workflows', 'Safe integration with legacy systems: anti-corruption layers, human-in-the-loop fail-safes', 'Nepali-language NLP: text-to-speech, translation, spell-checking', 'Audit trails and explainability for high-stakes services such as digital identity'] },
  ];
  return (
    <Page user={user} title="AI Training for Organisations" subject="AI Training enquiry" action="Request a training proposal"
      tags="On-site · Hybrid · Online · Tailored to each organisation"
      intro="Tiered AI and data-science capacity building for government bodies, enterprises, universities and NGOs. Every programme starts with a short organisational assessment, uses sanitised local datasets that mirror your real work, and ends with a prototype and a 90-day plan — so training turns into working improvements, not just certificates.">
      <section className={section}>
        <h2 className={heading}>Three training tiers, matched to role</h2>
        {tiers.map((t) => (
          <div key={t.name} className={`${card} mt-4`}>
            <h3 className="font-bold">{t.name}</h3>
            <p className="text-sm text-slate-600">{t.who}</p>
            <Points items={t.topics} />
          </div>
        ))}
      </section>

      <section className={section}>
        <h2 className={heading}>Educator AI Certification</h2>
        <p className="mt-1 text-sm text-slate-600">For universities, colleges and schools.</p>
        <Cards items={[
          { kicker: 'Level 1', title: 'AI literacy for educators', text: 'Generative AI, prompting, capabilities and limits' },
          { kicker: 'Level 2', title: 'AI-enhanced teaching', text: 'Lesson planning, content and personalised learning design' },
          { kicker: 'Level 3', title: 'AI-enabled research', text: 'Literature analysis, research design, data analysis, academic writing' },
          { kicker: 'Level 4', title: 'Assessment transformation', text: 'AI-resilient and authentic assessment, evaluating critical thinking' },
          { kicker: 'Level 5', title: 'AI leadership & governance', text: 'Institutional strategy, policy, change management' },
        ]} />
      </section>

      <section className={section}>
        <h2 className={heading}>How delivery works</h2>
        <Points items={[
          'Needs assessment — skills survey and a short review of your systems and goals',
          'Custom curriculum — modules chosen from the three tiers to fit your mandate',
          'Delivery — at your office, hybrid, or online for provincial and regional teams',
          'Hands-on prototyping — whiteboarding and labs on sanitised local datasets',
          'Certificate & report — completion certificates and a training report for management',
          'Follow-up — templates, a resource library and technical consultation after training',
        ]} />
      </section>

      <section className={section}>
        <h2 className={heading}>Who we train</h2>
        <Cards items={[
          { title: 'Government offices & ministries', text: 'AI literacy for officials, data skills for IT units, governance for digital public infrastructure' },
          { title: 'Companies & state-owned enterprises', text: 'Telecom, banking, insurance, energy and retail teams — from productivity to agentic automation' },
          { title: 'Universities & colleges', text: 'Educator certification levels 1–5, research enablement and institutional AI policy' },
          { title: 'NGOs & development partners', text: 'Responsible AI for programme, monitoring and reporting teams' },
        ]} />
      </section>
    </Page>
  );
}
