// Reads the attendance report that Google Meet or Zoom lets a host download as a CSV file.
// Only names, emails and minutes are used. Nothing here saves anything.

export class ReportError extends Error {}

export interface ReportRow {
  name: string;
  email: string; // lower case, or "" when the tool did not record one
  minutes: number;
}

/** Splits CSV text into rows. Handles quotes, doubled quotes, line breaks inside quotes and a leading byte order mark. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

// The tool that wrote the file decides the separator; pick the one that appears most in the first lines
function delimiterOf(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 15).join("\n");
  const count = (d: string) => head.split(d).length - 1;
  return [",", ";", "\t"].reduce((best, d) => (count(d) > count(best) ? d : best), ",");
}

/** "1 hr 5 min", "45 min", "30 sec", "1:05:30", "42" (minutes) → minutes, rounded down */
export function minutesOf(value: string): number | null {
  const text = value.trim().toLowerCase();
  if (!text) return null;
  const clock = text.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (clock) return clock[3] !== undefined ? Number(clock[1]) * 60 + Number(clock[2]) : Number(clock[1]);
  if (/^\d+(?:[.,]\d+)?$/.test(text)) return Math.floor(Number(text.replace(",", ".")));
  const parts = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g)];
  if (!parts.length) return null;
  let total = 0;
  for (const [, n, unit] of parts) {
    const amount = Number(n.replace(",", "."));
    total += unit.startsWith("h") ? amount * 60 : unit.startsWith("m") ? amount : amount / 60;
  }
  return Math.floor(total);
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** One row per participant line in the file, after finding the table among any lines about the meeting */
export function parseAttendanceReport(text: string): ReportRow[] {
  if (!text.trim()) throw new ReportError("The file is empty.");
  const rows = parseCsv(text, delimiterOf(text));

  // Zoom puts meeting details above the participants, so look for the line that names the columns
  const headerAt = rows.findIndex((r) => r.some((c) => /e-?mail/i.test(c)) && r.some((c) => /duration/i.test(c)));
  if (headerAt < 0) {
    const hasEmail = rows.some((r) => r.some((c) => /e-?mail/i.test(c)));
    throw new ReportError(hasEmail
      ? "This file has no Duration column. Download the participants or attendance report, not the meeting summary."
      : "This file has no Email column. Download the participants or attendance report as a CSV file.");
  }

  const header = rows[headerAt].map((c) => c.trim().toLowerCase());
  const find = (test: (h: string) => boolean) => header.findIndex(test);
  const emailAt = find((h) => /e-?mail/.test(h));
  const durationAt = (() => {
    const total = find((h) => /total.*duration/.test(h));
    return total >= 0 ? total : find((h) => /duration/.test(h));
  })();
  const firstAt = find((h) => /^first name$/.test(h));
  const lastAt = find((h) => /^last name$/.test(h));
  const nameAt = find((h) => /^name\b|^participant|^display name|^user name/.test(h));

  const out: ReportRow[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const email = (row[emailAt] ?? "").trim().toLowerCase();
    const name = (firstAt >= 0 ? `${row[firstAt] ?? ""} ${row[lastAt] ?? ""}` : nameAt >= 0 ? row[nameAt] ?? "" : "").replace(/\s+/g, " ").trim();
    const minutes = minutesOf(row[durationAt] ?? "");
    if (minutes === null) continue; // a line about something else, such as a second table
    if (email && !EMAIL.test(email)) continue;
    if (!email && !name) continue;
    out.push({ name, email, minutes });
    if (out.length > 5000) throw new ReportError("This report has more than 5000 lines.");
  }
  if (!out.length) throw new ReportError("No participants were found in this file.");
  return out;
}
