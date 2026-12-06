// Entry point for Vercel Functions (REST API only; server.ts remains the full server).
import app from "./app.js";
import { getJwtSecret } from "./config/security.js";

// A random per-instance secret would sign users out at random, so require a real one.
if (!process.env.JWT_SECRET?.trim()) {
  throw new Error("JWT_SECRET is not set.");
}
getJwtSecret();

export default app;
