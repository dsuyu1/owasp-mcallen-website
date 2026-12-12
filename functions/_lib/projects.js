// Projects people can follow. The slug is the stable key used in the database,
// in URLs (/projects/#<slug>) and for the Discord role. Add a project here and
// on public/projects/index.html; the bot creates its Discord role on first use.
export const PROJECTS = {
  "robot-tara":     { name: "Robot TARA",          kind: "chapter" },
  "top-10":         { name: "OWASP Top 10",        kind: "owasp" },
  "juice-shop":     { name: "OWASP Juice Shop",    kind: "owasp" },
  "cheat-sheets":   { name: "OWASP Cheat Sheets",  kind: "owasp" },
  "genai-security": { name: "OWASP GenAI Security", kind: "owasp" },
  "asvs":           { name: "OWASP ASVS",          kind: "owasp" },
  "wstg":           { name: "OWASP WSTG",          kind: "owasp" },
};

export const isProject = (slug) => typeof slug === "string" && Object.hasOwn(PROJECTS, slug);

// Name of the Discord role members get when they follow a project.
// Slugs removed from PROJECTS still have roles to clean up, so fall back to the slug.
export const roleName = (slug) => `Project: ${PROJECTS[slug]?.name ?? slug}`;
