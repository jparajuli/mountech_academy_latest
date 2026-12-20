// Videos, files and links under a module ("materials").
// Staff upload straight to storage with a short-lived link; learners open items through short-lived links
// that are only given after a course-access check. Nothing is ever deleted: "remove" hides an item.
import { Request, Response } from "express";
import db from "../db/database.js";
import { canManageCourse } from "../utils/access.js";
import { checkUpload, linkProvider, providerLabel, viewable } from "../utils/materialRules.js";
import * as storage from "../utils/storage.js";
import { moduleLocked } from "../utils/progression.js";
import { parseSlidesMarker } from "../utils/slidesRules.js";
import { slidesLink } from "./slidesController.js";

export interface MaterialRow {
  id: number; lesson_id: number; kind: "video" | "file" | "link"; title: string; status: "uploading" | "processing" | "ready" | "failed";
  problem: string | null; published: number; position: number; object_key: string | null; file_name: string | null;
  content_type: string | null; size_bytes: number | null; mux_asset_id: string | null; playback_id: string | null;
  duration_seconds: number | null; url: string | null; link_type: string | null; provider: string | null;
}

const now = () => new Date().toISOString();
const baseName = (name: string | null) => (name || "").split("/").pop() || "";

// The material, but only if it belongs to this course (so a course id can never reach another course's item)
export function materialOf(courseId: string, id: string | number): MaterialRow | undefined {
  return db.prepare(`
    SELECT m.* FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE m.id = ? AND l.course_id = ?
  `).get(Number(id), courseId) as MaterialRow | undefined;
}

const lessonOf = (courseId: string, lessonId: string | number) =>
  db.prepare("SELECT id FROM lessons WHERE id = ? AND course_id = ?").get(Number(lessonId), courseId) as { id: number } | undefined;

const nextPosition = (lessonId: number) =>
  ((db.prepare("SELECT MAX(position) AS p FROM materials WHERE lesson_id = ?").get(lessonId) as any)?.p ?? 0) + 1;

// What staff see for one item
export function staffView(m: MaterialRow) {
  return {
    id: m.id,
    kind: m.kind,
    title: m.title,
    status: m.status,
    problem: m.problem || "",
    published: m.published === 1,
    fileName: baseName(m.file_name),
    sizeBytes: m.size_bytes,
    durationSeconds: m.duration_seconds,
    url: m.kind === "link" && !parseSlidesMarker(m.url) ? m.url : null,
    linkType: m.link_type,
    provider: providerLabel(m.provider),
  };
}

export const materialsForStaff = (lessonId: number) =>
  (db.prepare("SELECT * FROM materials WHERE lesson_id = ? ORDER BY position, id").all(lessonId) as MaterialRow[]).map(staffView);

// What a learner sees: published and ready items only, with where they stopped
export function materialsForLearner(lessonId: number, email: string) {
  const rows = db.prepare(`
    SELECT m.*, p.seconds AS seen_seconds, p.done AS seen_done FROM materials m
    LEFT JOIN material_progress p ON p.material_id = m.id AND p.email = ?
    WHERE m.lesson_id = ? AND m.published = 1 AND m.status = 'ready' ORDER BY m.position, m.id
  `).all(email, lessonId) as (MaterialRow & { seen_seconds: number | null; seen_done: number | null })[];
  return rows.map((m) => ({
    id: m.id,
    kind: m.kind,
    title: m.title,
    fileName: baseName(m.file_name),
    sizeBytes: m.size_bytes,
    durationSeconds: m.duration_seconds,
    linkType: m.link_type,
    provider: providerLabel(m.provider),
    seconds: m.seen_seconds ?? 0,
    done: m.seen_done === 1,
  }));
}

// Staff: ask for a link to upload one file or video
export async function requestUpload(req: Request, res: Response) {
  const { courseId, lessonId } = req.params;
  const lesson = lessonOf(courseId, lessonId);
  if (!lesson) return res.status(404).json({ error: "Module not found." });
  const { kind, title, fileName, size } = req.body;

  const check = checkUpload(kind, fileName, size);
  if (check.ok === false) return res.status(400).json({ error: check.error });

  const at = now();
  const id = Number(
    db.prepare(`
      INSERT INTO materials (lesson_id, kind, title, status, published, position, file_name, content_type, size_bytes, created_by, created_at)
      VALUES (?, ?, ?, 'uploading', 0, ?, ?, ?, ?, ?, ?)
    `).run(lesson.id, kind, title, nextPosition(lesson.id), check.name, check.contentType, size, req.user!.email, at).lastInsertRowid
  );
  // The server picks the place; the browser cannot choose or reuse a key
  const key = `courses/${courseId}/modules/${lesson.id}/${id}-${check.name.replace(/ /g, "_")}`;
  try {
    const url = await storage.uploadUrl(key, check.contentType, size);
    db.prepare("UPDATE materials SET object_key = ? WHERE id = ?").run(key, id);
    res.status(201).json({ success: true, id, uploadUrl: url, headers: { "Content-Type": check.contentType } });
  } catch (err: any) {
    db.prepare("UPDATE materials SET status = 'failed', problem = ? WHERE id = ?").run("File storage is not set up.", id);
    res.status(503).json({ error: "Uploads are not available yet: file storage is not set up." });
  }
}

// Staff: the browser says the upload finished; check it, then start video processing
export async function completeUpload(req: Request, res: Response) {
  const m = materialOf(req.params.courseId, req.params.materialId);
  if (!m || m.status !== "uploading" || !m.object_key) return res.status(404).json({ error: "No upload is waiting for this item." });
  try {
    const stored = await storage.objectInfo(m.object_key);
    if (!stored) {
      db.prepare("UPDATE materials SET status = 'failed', problem = ?, updated_at = ? WHERE id = ?").run("The file did not arrive. Please upload it again.", now(), m.id);
      return res.status(409).json({ error: "The file did not arrive. Please upload it again." });
    }
    if (stored.size !== m.size_bytes) {
      db.prepare("UPDATE materials SET status = 'failed', problem = ?, updated_at = ? WHERE id = ?").run("The uploaded file was not complete. Please upload it again.", now(), m.id);
      return res.status(409).json({ error: "The uploaded file was not complete. Please upload it again." });
    }
    if (m.kind === "file") {
      db.prepare("UPDATE materials SET status = 'ready', updated_at = ?, updated_by = ? WHERE id = ?").run(now(), req.user!.email, m.id);
    } else {
      const asset = await storage.createMuxAsset(m.object_key, String(m.id));
      db.prepare("UPDATE materials SET status = 'processing', mux_asset_id = ?, playback_id = ?, updated_at = ?, updated_by = ? WHERE id = ?")
        .run(asset.assetId, asset.playbackId, now(), req.user!.email, m.id);
    }
    res.json({ success: true, material: staffView(materialOf(req.params.courseId, m.id)!) });
  } catch (err: any) {
    const notSetUp = err instanceof storage.NotSetUp;
    console.error("[MATERIAL COMPLETE]", err.message);
    db.prepare("UPDATE materials SET status = 'failed', problem = ?, updated_at = ? WHERE id = ?")
      .run(notSetUp ? "Video hosting is not set up." : "The video could not be sent for processing. Please try again.", now(), m.id);
    res.status(notSetUp ? 503 : 502).json({ error: notSetUp ? "Video hosting is not set up yet." : "The video could not be sent for processing." });
  }
}

// Staff: the browser could not send the file
export function reportFailure(req: Request, res: Response) {
  const m = materialOf(req.params.courseId, req.params.materialId);
  if (!m || m.status !== "uploading") return res.status(404).json({ error: "No upload is waiting for this item." });
  db.prepare("UPDATE materials SET status = 'failed', problem = ?, updated_at = ? WHERE id = ?").run("The upload did not finish.", now(), m.id);
  res.json({ success: true });
}

// Staff: ask the video service whether processing has finished
export async function checkVideo(req: Request, res: Response) {
  const m = materialOf(req.params.courseId, req.params.materialId);
  if (!m) return res.status(404).json({ error: "Item not found." });
  if (m.status === "processing" && m.mux_asset_id) {
    try {
      const asset = await storage.getMuxAsset(m.mux_asset_id);
      if (asset.status === "ready") {
        db.prepare("UPDATE materials SET status = 'ready', playback_id = COALESCE(?, playback_id), duration_seconds = ?, updated_at = ? WHERE id = ?")
          .run(asset.playbackId, asset.duration, now(), m.id);
      } else if (asset.status === "errored") {
        db.prepare("UPDATE materials SET status = 'failed', problem = ?, updated_at = ? WHERE id = ?").run(asset.problem, now(), m.id);
      }
    } catch (err: any) {
      console.error("[MATERIAL CHECK]", err.message); // try again at the next check
    }
  }
  res.json({ success: true, material: staffView(materialOf(req.params.courseId, m.id)!) });
}

// Staff: add a link, such as a Google Drive file
export function addLink(req: Request, res: Response) {
  const { courseId, lessonId } = req.params;
  const lesson = lessonOf(courseId, lessonId);
  if (!lesson) return res.status(404).json({ error: "Module not found." });
  const { title, url, linkType } = req.body;
  const id = Number(
    db.prepare(`
      INSERT INTO materials (lesson_id, kind, title, status, published, position, url, link_type, provider, created_by, created_at)
      VALUES (?, 'link', ?, 'ready', 0, ?, ?, ?, ?, ?, ?)
    `).run(lesson.id, title, nextPosition(lesson.id), url, linkType, linkProvider(url), req.user!.email, now()).lastInsertRowid
  );
  res.status(201).json({ success: true, id });
}

// Staff: rename, show or hide, or move an item. Hiding is how an item is removed.
export function updateMaterial(req: Request, res: Response) {
  const m = materialOf(req.params.courseId, req.params.materialId);
  if (!m) return res.status(404).json({ error: "Item not found." });
  const { title, published, move } = req.body;
  if (published && m.status !== "ready") return res.status(409).json({ error: "This item can be shown once it is ready." });

  db.prepare("UPDATE materials SET title = ?, published = ?, updated_by = ?, updated_at = ? WHERE id = ?")
    .run(title ?? m.title, published === undefined ? m.published : published ? 1 : 0, req.user!.email, now(), m.id);

  if (move) {
    const siblings = db.prepare("SELECT id FROM materials WHERE lesson_id = ? ORDER BY position, id").all(m.lesson_id) as { id: number }[];
    const at = siblings.findIndex((s) => s.id === m.id);
    const to = move === "up" ? at - 1 : at + 1;
    if (to >= 0 && to < siblings.length) {
      [siblings[at], siblings[to]] = [siblings[to], siblings[at]];
      const set = db.prepare("UPDATE materials SET position = ? WHERE id = ?");
      siblings.forEach((s, i) => set.run(i + 1, s.id));
    }
  }
  res.json({ success: true });
}

// Anyone with access to the course: a short-lived way to open one item
export async function openMaterial(req: Request, res: Response) {
  const { courseId } = req.params;
  const user = req.user!;
  const m = materialOf(courseId, req.params.materialId);
  const staff = canManageCourse(user, courseId);
  // Learners never learn that a hidden or unfinished item exists
  if (!m || (!staff && (m.published !== 1 || m.status !== "ready"))) return res.status(404).json({ error: "Item not found." });
  if (!staff && moduleLocked(m.lesson_id, user.email)) return res.status(403).json({ error: "Pass the quiz of the module before this one to open this." });

  try {
    if (m.kind === "link" && parseSlidesMarker(m.url)) {
      return res.json({ kind: "link", url: slidesLink(courseId, m.id, user.email), provider: providerLabel(m.provider) });
    }
    if (m.kind === "link") return res.json({ kind: "link", url: m.url, provider: providerLabel(m.provider) });

    if (m.kind === "file") {
      if (!m.object_key) return res.status(404).json({ error: "Item not found." });
      const download = req.query.download === "1";
      const url = await storage.downloadUrl(m.object_key, {
        fileName: baseName(m.file_name),
        contentType: m.content_type || undefined,
        inline: !download && viewable(baseName(m.file_name)),
      });
      return res.json({ kind: "file", url, fileName: baseName(m.file_name), expiresInSeconds: 600 });
    }

    if (!m.playback_id) return res.status(409).json({ error: "This video is still being prepared." });
    return res.json({ kind: "video", playbackId: m.playback_id, token: storage.playbackToken(m.playback_id), startAt: learnerSeconds(user.email, m.id) });
  } catch (err: any) {
    if (err instanceof storage.NotSetUp) return res.status(503).json({ error: "This cannot be opened yet: storage is not set up." });
    console.error("[MATERIAL OPEN]", err.message);
    res.status(500).json({ error: "This could not be opened. Please try again." });
  }
}

const learnerSeconds = (email: string, materialId: number) =>
  ((db.prepare("SELECT seconds FROM material_progress WHERE email = ? AND material_id = ?").get(email.toLowerCase(), materialId) as any)?.seconds ?? 0) as number;

// Learners: remember where they stopped, and whether they finished
export function saveProgress(req: Request, res: Response) {
  const { courseId } = req.params;
  const user = req.user!;
  const m = materialOf(courseId, req.params.materialId);
  if (!m || m.published !== 1 || m.status !== "ready") return res.status(404).json({ error: "Item not found." });
  // Staff looking around leave no trace
  if (canManageCourse(user, courseId)) return res.json({ success: true });
  if (moduleLocked(m.lesson_id, user.email)) return res.status(403).json({ error: "Pass the quiz of the module before this one to open this." });
  const { seconds, done } = req.body;
  db.prepare(`
    INSERT INTO material_progress (email, material_id, seconds, done, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email, material_id) DO UPDATE SET seconds = excluded.seconds,
      done = CASE WHEN excluded.done = 1 THEN 1 ELSE material_progress.done END, updated_at = excluded.updated_at
  `).run(user.email.toLowerCase(), m.id, Math.round(seconds), done ? 1 : 0, now());
  res.json({ success: true });
}
