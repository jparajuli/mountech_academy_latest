// What the public home page shows. Anyone can read it; only admins change it.
import { Request, Response } from "express";
import db from "../db/database.js";
import type { HomeSettings } from "../../src/types";

const KEY = "home";

// Starting point until an admin saves their own choice
const DEFAULTS: HomeSettings = {
  banner: { enabled: false, text: "", link: "" },
  featuredCourseIds: [],
  paths: {
    newToAi: ["ai-python-for-beginners", "chatgpt-prompt-engineering"],
    developer: ["building-systems-chatgpt-api", "practical-rag-vector-databases", "ai-agentic-design-patterns"],
    dataMl: ["deep-learning-specialization", "generative-ai-with-llms", "build-train-llm-jax"],
  },
};

function read(): HomeSettings {
  const row = db.prepare("SELECT value FROM site_settings WHERE key = ?").get(KEY) as { value: string } | undefined;
  return row ? JSON.parse(row.value) : DEFAULTS;
}

export function getHomeSettings(_req: Request, res: Response) {
  return res.json({ settings: read() });
}

export function updateHomeSettings(req: Request, res: Response) {
  const settings = req.body as HomeSettings;
  const known = new Set((db.prepare("SELECT id FROM courses").all() as { id: string }[]).map((c) => c.id));
  const chosen = [settings.featuredCourseIds, ...Object.values(settings.paths)].flat();
  if (chosen.some((id) => !known.has(id))) {
    return res.status(400).json({ error: "One of the chosen courses does not exist." });
  }

  db.prepare(`
    INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at
  `).run(KEY, JSON.stringify(settings), (req as any).user.email, new Date().toISOString());

  return res.json({ settings, message: "Home page saved." });
}
