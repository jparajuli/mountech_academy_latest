// The admin activity record: every change an administrator or instructor made, and every sign-in.
// Read only. Nothing here edits or removes a row.
import { Request, Response } from "express";
import db from "../db/database.js";
import { catchAsync } from "../utils/catchAsync.js";

const MAX_PAGE = 200;
const MAX_EXPORT = 5000;

type Row = { id: number; at: string; actor: string; action: string; subject: string | null };

const clean = (value: unknown, max = 100) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const day = (value: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(clean(value, 10)) ? clean(value, 10) : "");
const like = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Builds the WHERE clause from the filters. Values always go in as parameters. */
function filters(req: Request) {
  const kind = req.query.kind === "signins" ? "signins" : "changes";
  const q = clean(req.query.q);
  const actor = clean(req.query.actor);
  const action = clean(req.query.action);
  const from = day(req.query.from);
  const to = day(req.query.to);

  // Both tables start their time with yyyy-mm-dd, so the first ten characters compare as a date
  const at = kind === "signins" ? "timestamp" : "at";
  const who = kind === "signins" ? "email" : "actor";
  const what = kind === "signins" ? "status" : "action";
  const detail = kind === "signins" ? "details" : "subject";

  const where: string[] = [];
  const args: string[] = [];
  if (q) { where.push(`(${who} LIKE ? ESCAPE '\\' OR ${what} LIKE ? ESCAPE '\\' OR IFNULL(${detail}, '') LIKE ? ESCAPE '\\')`); args.push(like(q), like(q), like(q)); }
  if (actor) { where.push(`${who} = ? COLLATE NOCASE`); args.push(actor); }
  if (action) { where.push(`${what} = ?`); args.push(action); }
  if (from) { where.push(`substr(${at}, 1, 10) >= ?`); args.push(from); }
  if (to) { where.push(`substr(${at}, 1, 10) <= ?`); args.push(to); }

  const table = kind === "signins" ? "logins" : "change_log";
  const select = `SELECT id, ${at} AS at, ${who} AS actor, ${what} AS action, ${detail} AS subject FROM ${table}`;
  return { kind, table, at, who, what, select, clause: where.length ? ` WHERE ${where.join(" AND ")}` : "", args };
}

const courseTitle = (id: string | null) =>
  (id && (db.prepare("SELECT title FROM courses WHERE id = ?").get(id) as { title: string } | undefined)?.title) || id;

const named = (rows: Row[], kind: string) => (kind === "changes" ? rows.map((r) => ({ ...r, subject: courseTitle(r.subject) })) : rows);

export const getActivity = catchAsync(async (req: Request, res: Response) => {
  const f = filters(req);
  const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 50, 1), MAX_PAGE);
  const offset = Math.max(parseInt(req.query.offset as string) || 0, 0);

  const total = (db.prepare(`SELECT COUNT(*) AS n FROM ${f.table}${f.clause}`).get(...f.args) as { n: number }).n;
  const rows = db.prepare(`${f.select}${f.clause} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...f.args, limit, offset) as Row[];
  // The choices for the filter lists come from the whole record, not the current page
  const actions = (db.prepare(`SELECT DISTINCT ${f.what} AS v FROM ${f.table} ORDER BY v`).all() as { v: string }[]).map((r) => r.v);
  const actors = (db.prepare(`SELECT DISTINCT ${f.who} AS v FROM ${f.table} ORDER BY v LIMIT 500`).all() as { v: string }[]).map((r) => r.v);

  res.json({ success: true, kind: f.kind, rows: named(rows, f.kind), total, limit, offset, actions, actors });
});

/** A spreadsheet can run text that starts with these characters as a formula, so they are made plain text */
const cell = (value: unknown) => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const exportActivity = catchAsync(async (req: Request, res: Response) => {
  const f = filters(req);
  const rows = named(db.prepare(`${f.select}${f.clause} ORDER BY id DESC LIMIT ?`).all(...f.args, MAX_EXPORT) as Row[], f.kind);
  const header = f.kind === "signins" ? ["When", "Email", "Result", "Details"] : ["When", "Who", "What", "Subject"];
  const csv = [header.map(cell).join(","), ...rows.map((r) => [r.at, r.actor, r.action, r.subject].map(cell).join(","))].join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${f.kind === "signins" ? "sign-ins" : "changes"}.csv"`);
  res.send(`﻿${csv}\r\n`);
});
