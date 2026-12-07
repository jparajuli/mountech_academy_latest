// Helper to determine base URL securely, with full support for local, Codespaces, and custom configurations without Host Header Injection vulnerabilities.
export function getBaseUrl(): string {
  if (process.env.FRONTEND_URL) return process.env.FRONTEND_URL;
  if (process.env.APP_URL) return process.env.APP_URL;
  if (process.env.CODESPACES === "true" && process.env.CODESPACE_NAME) {
    const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || "app.github.dev";
    return `https://${process.env.CODESPACE_NAME}-3000.${domain}`;
  }
  return "http://localhost:3000";
}
