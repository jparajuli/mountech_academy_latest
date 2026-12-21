// Lecture slides, shown only to people who may open the module they belong to.
// The pages sit inside the server (server/slides), never in a public folder. A learner gets a link that works for
// a few minutes, only after the same checks as for a notebook: enrolled in the course, the module's material not
// locked, and the item shown. Every request is checked again, so a copied link soon stops working.
import fs from "fs";
import path from "path";
import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import db from "../db/database.js";
import { getBootstrapRole, getJwtSecret } from "../config/security.js";
import { canManageCourse, canViewCourse } from "../utils/access.js";
import { moduleLocked } from "../utils/progression.js";
import { checkCourseSunset } from "../middlewares/auth.js";
import { parseSlidesMarker } from "../utils/slidesRules.js";
import { materialOf } from "./materialController.js";

const COOKIE = "academy_slides";
const LINK_SECONDS = 5 * 60;
const COOKIE_SECONDS = 3 * 60 * 60;

/** A link that opens one slideshow for this person for a few minutes. */
export function slidesLink(courseId: string, materialId: number, email: string): string {
  const t = jwt.sign({ typ: "slides", email: email.toLowerCase(), mid: materialId }, getJwtSecret(), { expiresIn: LINK_SECONDS });
  return `/api/courses/${encodeURIComponent(courseId)}/slides/${materialId}?t=${t}`;
}

const page = (res: Response, status: number, message: string) =>
  res.status(status).set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" }).type("html").send(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MounTech Academy</title>` +
    `<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem;color:#12263a"><h1 style="font-size:1.4rem">MounTech Academy</h1><p>${message}</p><p><a href="/">Go to MounTech Academy</a></p></body>`
  );

function cookieOf(req: Request, name: string): string {
  const found = (req.headers.cookie || "").split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return found ? found.slice(name.length + 1) : "";
}

function who(req: Request, materialId: number): { email: string; fresh: boolean } | null {
  const readToken = (raw: string, typ: string) => {
    try {
      const p = jwt.verify(raw, getJwtSecret(), { algorithms: ["HS256"] }) as any;
      return p?.typ === typ && typeof p.email === "string" ? p : null;
    } catch { return null; }
  };
  const t = typeof req.query.t === "string" ? readToken(req.query.t, "slides") : null;
  if (t && t.mid === materialId) return { email: t.email, fresh: true };
  const c = readToken(cookieOf(req, COOKIE), "slides-id");
  return c ? { email: c.email, fresh: false } : null;
}

// Stops a learner whose 15 days after the certificate have passed, the same rule as for every other course item
function sunsetClosed(user: { email: string; role: string }, courseId: string): boolean {
  let closed = false;
  const res: any = { status() { closed = true; return this; }, json() { return this; } };
  checkCourseSunset({ user, params: { courseId }, body: {}, query: {} } as any, res, () => {});
  return closed;
}

// A course may keep its decks in server/slides/<courseId>/module-N.html. The Python course keeps its older place, server/slides/module-N.html.
function slidesFile(courseId: string, module: number): string {
  const own = path.join(process.cwd(), "server", "slides", courseId, `module-${module}.html`);
  return fs.existsSync(own) ? own : path.join(process.cwd(), "server", "slides", `module-${module}.html`);
}

export function serveSlides(req: Request, res: Response) {
  const { courseId } = req.params;
  const materialId = Number(req.params.materialId);
  const id = who(req, materialId);
  if (!id) return page(res, 401, "This link has expired or was not made for you. Open the slides again from your course.");

  const row = db.prepare("SELECT email, role, is_active FROM users WHERE email = ?").get(id.email) as { email: string; role: string; is_active: number } | undefined;
  if (!row || row.is_active === 0) return page(res, 403, "You do not have access to these slides.");
  const user = { email: row.email, role: getBootstrapRole(row.email) ?? row.role };

  const m = Number.isInteger(materialId) ? materialOf(courseId, materialId) : undefined;
  const target = m && m.kind === "link" ? parseSlidesMarker(m.url) : null;
  const file = target && target.courseId === courseId && target.module >= 0 && target.module <= 99 ? slidesFile(target.courseId, target.module) : "";
  if (!m || !target || !file || !fs.existsSync(file)) return page(res, 404, "These slides were not found.");

  if (!canManageCourse(user, courseId)) {
    // Learners never learn that a hidden item exists
    if (m.published !== 1 || m.status !== "ready") return page(res, 404, "These slides were not found.");
    if (!canViewCourse(user, courseId) || sunsetClosed(user, courseId)) return page(res, 403, "You need to be enrolled in this course to open these slides.");
    if (moduleLocked(m.lesson_id, user.email)) return page(res, 403, "Pass the quiz of the module before this one to open these slides.");
  }

  const html = fs.readFileSync(file, "utf8").replace(/\{\{BACK\}\}/g, `/courses/${encodeURIComponent(courseId)}/learn?section=modules`);
  if (id.fresh) {
    // Lets a reload or a long lecture keep working for a few hours; every request is still checked above
    const keep = jwt.sign({ typ: "slides-id", email: user.email }, getJwtSecret(), { expiresIn: COOKIE_SECONDS });
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    res.append("Set-Cookie", `${COOKIE}=${keep}; Path=/api/courses; Max-Age=${COOKIE_SECONDS}; HttpOnly; SameSite=Lax${secure}`);
  }
  res.set({ "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" }).type("html").send(html);
}

// The logo on the slides: not private, and small
export function slidesLogo(_req: Request, res: Response) {
  res.set("Cache-Control", "public, max-age=86400").type("png").send(fs.readFileSync(path.join(process.cwd(), "server", "slides", "logo.png")));
}
