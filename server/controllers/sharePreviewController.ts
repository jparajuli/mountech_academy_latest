// What LinkedIn and other apps read to build the preview of a shared certificate
// link. Their crawlers do not run JavaScript, so they are sent plain HTML.
// People get the normal page: vercel.json sends only these crawlers here.
import { NextFunction, Request, Response } from "express";
import db from "../db/database.js";
import { certificateDate, certificateUrl } from "../utils/certificateCode.js";
import { escapeHtml } from "../utils/html.js";
import { getBaseUrl } from "../utils/baseUrl.js";

// Keep in step with the user-agent rule in vercel.json
export const CRAWLERS = /LinkedInBot|facebookexternalhit|Twitterbot|Slackbot|WhatsApp/;

export function certificatePreview(req: Request, res: Response, next: NextFunction) {
  if (!CRAWLERS.test(req.get("user-agent") || "")) return next();

  const code = String(req.params.code).trim().toUpperCase();
  const c = db.prepare("SELECT code, learner_name, course_title, issued_at, revoked_at FROM certificates WHERE code = ?").get(code) as any;

  const title = !c
    ? "Certificate not found"
    : c.revoked_at
      ? "This certificate has been withdrawn"
      : `${c.learner_name} completed ${c.course_title}`;
  const description = c && !c.revoked_at
    ? `Certificate issued by Mountech Academy on ${certificateDate(c.issued_at)}. Code ${c.code}.`
    : "Mountech Academy certificate check.";
  const tags = {
    "og:type": "website",
    "og:site_name": "Mountech Academy",
    "og:title": title,
    "og:description": description,
    "og:url": c ? certificateUrl(c.code) : `${getBaseUrl().replace(/\/$/, "")}/certificates`,
    "og:image": `${getBaseUrl().replace(/\/$/, "")}/certificate-share.png`,
    "og:image:width": "1200",
    "og:image:height": "627",
  };

  res.status(c ? 200 : 404).setHeader("Cache-Control", "no-store");
  res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
${Object.entries(tags).map(([property, content]) => `<meta property="${property}" content="${escapeHtml(content)}">`).join("\n")}
<meta name="twitter:card" content="summary_large_image">
</head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></body></html>`);
}

// The same for a course page: the title, a short description and the fee, so a shared link shows the course.
export function coursePreview(req: Request, res: Response, next: NextFunction) {
  if (!CRAWLERS.test(req.get("user-agent") || "")) return next();

  const c = db.prepare(`
    SELECT id, title, description, duration, price_label, isPaid FROM courses
    WHERE id = ? AND is_locked = 0 AND type IN ('Masterclass', 'Professional Programme')
  `).get(String(req.params.id)) as any;
  if (!c) return next();

  const base = getBaseUrl().replace(/\/$/, "");
  const fee = c.isPaid === 1 ? (c.price_label || "Fee on request") : "Free";
  const title = `${c.title} | Mountech Academy`;
  const facts = [c.duration, fee].filter(Boolean).join(" · ");
  const description = [String(c.description || "").replace(/[.\s]+$/, ""), facts].filter(Boolean).join(". ").slice(0, 300);
  const tags: Record<string, string> = {
    "og:type": "website",
    "og:site_name": "Mountech Academy",
    "og:title": title,
    "og:description": description,
    "og:url": `${base}/courses/${c.id}`,
    "og:image": `${base}/apple-touch-icon.png`,
  };
  res.setHeader("Cache-Control", "public, max-age=300");
  res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
${Object.entries(tags).map(([property, content]) => `<meta property="${property}" content="${escapeHtml(content)}">`).join("\n")}
<meta name="twitter:card" content="summary">
</head><body><h1>${escapeHtml(c.title)}</h1><p>${escapeHtml(description)}</p></body></html>`);
}
