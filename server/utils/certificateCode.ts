import crypto from "crypto";
import { getBaseUrl } from "./baseUrl.js";

// No 0/O or 1/I, so a code can be read off paper
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newCertificateCode(): string {
  return "MTA-" + Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
}

// The public page that confirms a certificate
export function certificateUrl(code: string): string {
  return `${getBaseUrl().replace(/\/$/, "")}/certificates/${code}`;
}

// A certificate carries one date everywhere: the day in Kathmandu
export function certificateDate(issuedAt: string): string {
  return new Date(issuedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kathmandu" });
}
