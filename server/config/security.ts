import crypto from "crypto";
import jwt from "jsonwebtoken";

const isProduction = () => process.env.NODE_ENV === "production";

let cachedJwtSecret: string | null = null;

/**
 * Secret used to sign session tokens.
 * Production refuses to run without JWT_SECRET. In development a random
 * per-process secret is used (sessions reset when the server restarts).
 */
export function getJwtSecret(): string {
  if (cachedJwtSecret) return cachedJwtSecret;
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv) {
    if (isProduction() && fromEnv.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters long in production.");
    }
    cachedJwtSecret = fromEnv;
  } else if (isProduction()) {
    throw new Error("JWT_SECRET is not set. Refusing to start in production without it.");
  } else {
    console.warn("[SECURITY] JWT_SECRET is not set. Using a random development secret; sessions will reset on restart.");
    cachedJwtSecret = crypto.randomBytes(48).toString("hex");
  }
  return cachedJwtSecret;
}

/**
 * Development-only shortcuts (returning verification/reset links in API
 * responses, logging in through OAuth without a provider token).
 * Off unless explicitly enabled, and never available in production.
 */
export function devAuthShortcutsEnabled(): boolean {
  return !isProduction() && process.env.ENABLE_DEV_AUTH_SHORTCUTS === "true";
}

function parseEmailList(value: string | undefined, fallback: string[]): string[] {
  if (value === undefined) return fallback;
  return value.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

/** Accounts that are always granted a role, configurable through ADMIN_EMAILS / INSTRUCTOR_EMAILS. */
export function getBootstrapRole(email: string): "admin" | "instructor" | null {
  const normalized = email.trim().toLowerCase();
  const admins = parseEmailList(process.env.ADMIN_EMAILS, [
    "admin@mountech.academy",
    "developer@mountech.academy",
  ]);
  const instructors = parseEmailList(process.env.INSTRUCTOR_EMAILS, ["instructor@mountech.academy"]);
  if (admins.includes(normalized)) return "admin";
  if (instructors.includes(normalized)) return "instructor";
  return null;
}

/** Constant-time string comparison for shared secrets. */
export function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ---------------------------------------------------------------------------
// Firebase ID token verification (no firebase-admin dependency needed)
// ---------------------------------------------------------------------------

const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebaseCerts(): Promise<Record<string, string>> {
  if (certCache && certCache.expiresAt > Date.now()) return certCache.certs;
  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) throw new Error(`Could not fetch Firebase signing certificates (${response.status}).`);
  const certs = (await response.json()) as Record<string, string>;
  const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control") || "")?.[1] || 3600);
  certCache = { certs, expiresAt: Date.now() + maxAge * 1000 };
  return certs;
}

export function getFirebaseProjectId(): string | undefined {
  return process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || undefined;
}

export interface VerifiedFirebaseUser {
  email: string;
  name?: string;
  emailVerified: boolean;
}

/** Verifies a Firebase Auth ID token and returns the identity it proves. */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const projectId = getFirebaseProjectId();
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID is not configured on the server.");

  const decoded = jwt.decode(idToken, { complete: true });
  const kid = decoded && typeof decoded === "object" ? decoded.header.kid : undefined;
  if (!kid) throw new Error("Malformed identity token.");

  const certs = await getFirebaseCerts();
  const cert = certs[kid];
  if (!cert) throw new Error("Identity token signed with an unknown key.");

  const payload = jwt.verify(idToken, cert, {
    algorithms: ["RS256"],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  }) as jwt.JwtPayload & { email?: string; name?: string; email_verified?: boolean };

  if (!payload.sub) throw new Error("Identity token has no subject.");
  if (!payload.email) throw new Error("Identity token does not include an email address.");

  return {
    email: payload.email.trim().toLowerCase(),
    name: payload.name,
    emailVerified: payload.email_verified === true,
  };
}
