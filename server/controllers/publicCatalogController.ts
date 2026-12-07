// The course list that mountech.com.np reads. It is public and read-only: published
// masterclasses and professional programmes, with nothing about people who use the academy.
import { Request, Response } from "express";
import db from "../db/database.js";
import { getBaseUrl } from "../utils/baseUrl.js";

export function publicCatalog(_req: Request, res: Response) {
  try {
    const rows = db.prepare(`
      SELECT c.id, c.type, c.topic, c.title, c.description, c.fullDescription, c.duration,
             c.skillsAcquired, c.requirements, c.syllabus, c.isPaid, c.price, c.price_label,
             COALESCE(
               (SELECT ip.full_name FROM course_instructors ci
                  JOIN instructor_profiles ip ON ip.id = ci.instructor_profile_id
                 WHERE ci.course_id = c.id ORDER BY ci.display_order LIMIT 1),
               c.instructorName
             ) AS instructor
      FROM courses c
      WHERE c.is_locked = 0 AND c.type IN ('Masterclass', 'Professional Programme')
      ORDER BY c.rowid
    `).all() as any[];

    const site = getBaseUrl().replace(/\/$/, "");
    const courses = rows.map((r) => ({
      id: r.id,
      url: `${site}/courses/${r.id}`,
      type: r.type,
      category: r.topic,
      title: r.title,
      summary: r.description,
      details: r.fullDescription,
      instructor: r.instructor || "",
      duration: r.duration,
      fee: r.isPaid !== 1 ? "Free" : r.price_label || (r.price > 0 ? `$${r.price}` : "Fee on request"),
      outcomes: JSON.parse(r.skillsAcquired || "[]"),
      requirements: JSON.parse(r.requirements || "[]"),
      modules: (JSON.parse(r.syllabus || "[]") as any[]).map((m) => ({ title: m.title, description: m.description || "" })),
    }));

    // Any website may read this list; it carries no cookies or sign-in
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=600");
    return res.json({ courses });
  } catch (err) {
    console.error("[PUBLIC CATALOG ERR]", err);
    return res.status(500).json({ error: "The course list is not available right now." });
  }
}
