// Where a live class is held. Staff paste a link from the tool they already use;
// without one, the class gets a Jitsi room whose name nobody can guess.
import crypto from "crypto";
import db from "../db/database.js";
import { getBaseUrl } from "./baseUrl.js";

export const PROVIDERS = [
  { id: "google_meet", name: "Google Meet", hosts: ["meet.google.com"] },
  { id: "zoom", name: "Zoom", hosts: ["zoom.us"] },
  { id: "teams", name: "Microsoft Teams", hosts: ["teams.microsoft.com", "teams.live.com"] },
  { id: "jitsi", name: "Jitsi", hosts: ["meet.jit.si", "8x8.vc"] },
] as const;

export const providerName = (id: string | null | undefined) => PROVIDERS.find((p) => p.id === id)?.name ?? "";

/** The provider a link belongs to, or null when it is not one we know. */
export function providerOf(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  return PROVIDERS.find((p) => p.hosts.some((h) => host === h || host.endsWith(`.${h}`)))?.id ?? null;
}

export const MEETING_LINK_HELP = "Use a link from Google Meet, Zoom, Microsoft Teams or Jitsi, starting with https://";

/** The link learners are sent to. The fallback room name is random and kept, so it never changes. */
export function meetingFor(session: { id: number; meeting_url?: string | null; meeting_provider?: string | null; room_token?: string | null }) {
  if (session.meeting_url) {
    return { url: session.meeting_url, provider: session.meeting_provider || providerOf(session.meeting_url) || "" };
  }
  let token = session.room_token;
  if (!token) {
    token = crypto.randomBytes(16).toString("hex");
    db.prepare("UPDATE live_sessions SET room_token = ? WHERE id = ? AND room_token IS NULL").run(token, session.id);
    token = (db.prepare("SELECT room_token FROM live_sessions WHERE id = ?").get(session.id) as { room_token: string }).room_token;
  }
  return { url: `https://meet.jit.si/MountechAcademy-${token}`, provider: "jitsi" };
}

export const classroomUrl = (courseId: string) => `${getBaseUrl().replace(/\/$/, "")}/courses/${encodeURIComponent(courseId)}/learn`;

// --- calendar file ---
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// Lines are limited to 75 bytes; continuation lines start with a space
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  for (const ch of line) {
    if (Buffer.byteLength(current + ch) > (out.length ? 74 : 75)) {
      out.push(current);
      current = "";
    }
    current += ch;
  }
  out.push(current);
  return out.join("\r\n ");
}

/** A calendar entry for one class. It links to the course page, never to the meeting itself. */
export function calendarFile(session: { id: number; course_id: string; title: string; start_time: string; end_time: string }, courseTitle: string) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mountech Academy//Live class//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:class-${session.id}@academy.mountech.com.np`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(session.start_time)}`,
    `DTEND:${stamp(session.end_time)}`,
    `SUMMARY:${text(`${session.title} (${courseTitle})`)}`,
    `DESCRIPTION:${text(`Open the course page to join: ${classroomUrl(session.course_id)}`)}`,
    `URL:${classroomUrl(session.course_id)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
