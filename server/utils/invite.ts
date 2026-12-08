import crypto from "crypto";
import db from "../db/database.js";
import * as UserRepository from "../repositories/UserRepository.js";
import { getBaseUrl } from "./baseUrl.js";

export const INVITE_DAYS = 7;

// A fresh set-your-password link for someone who has not set up their account yet
export function createInviteLink(email: string) {
  const token = crypto.randomBytes(32).toString("hex");
  UserRepository.saveResetToken(email, token, new Date(Date.now() + INVITE_DAYS * 86400000).toISOString());
  db.prepare("UPDATE users SET invited_at = datetime('now') WHERE email = ?").run(email);
  return `${getBaseUrl().replace(/\/$/, "")}/signin?resetToken=${token}&invite=1`;
}
