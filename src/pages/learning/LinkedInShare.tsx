import React, { useState } from 'react';
import { small } from './Shell';

// MounTech Solution's LinkedIn company page, so profile entries link to it and show its logo
const LINKEDIN_ORGANIZATION_ID = '55052818';

/** Lets a learner put an earned certificate on LinkedIn, or copy its link. */
export default function LinkedInShare({ courseTitle, certificate }: {
  courseTitle: string; certificate: { code: string; issuedAt: string; url: string };
}) {
  const [copied, setCopied] = useState('');
  // Year and month of the day in Kathmandu, as printed on the certificate
  const [issueYear, issueMonth] = new Date(certificate.issuedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' }).split('-').map(Number);
  const add = `https://www.linkedin.com/profile/add?${new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: courseTitle,
    organizationId: LINKEDIN_ORGANIZATION_ID,
    issueYear: String(issueYear),
    issueMonth: String(issueMonth),
    certUrl: certificate.url,
    certId: certificate.code,
  })}`;
  const post = `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: certificate.url })}`;

  const copy = () =>
    navigator.clipboard.writeText(certificate.url).then(() => setCopied('Link copied'), () => setCopied(certificate.url));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={add} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg bg-[#0a66c2] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#004182]">
        Add to LinkedIn profile
      </a>
      <a href={post} target="_blank" rel="noopener noreferrer" className={small}>Share as a LinkedIn post</a>
      <button type="button" onClick={copy} className={small}>Copy link</button>
      <span role="status" className="break-all text-sm text-slate-700">{copied}</span>
    </div>
  );
}
