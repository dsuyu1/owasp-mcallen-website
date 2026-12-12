// Projects people can follow. The slug is the stable key used in the database,
// in URLs (/projects/#<slug>) and for the Discord role. Add a project here and
// on public/projects/index.html; the bot creates its Discord role on first use.
export const PROJECTS = {
  "robot-tara":             { name: "Robot TARA", kind: "chapter" },
  "genai-security":         { name: "OWASP GenAI Security", kind: "owasp" },
  "aisvs":                  { name: "OWASP AISVS", kind: "owasp" },
  "mcp-top-10":             { name: "OWASP MCP Top 10", kind: "owasp" },
  "agent-control-standard": { name: "OWASP Agent Control Standard", kind: "owasp" },
  "aibom":                  { name: "OWASP AIBOM Initiative", kind: "owasp" },
  "agentic-threat-auditor": { name: "OWASP Agentic Threat Auditor", kind: "owasp" },
  "agentic-evidence":       { name: "OWASP Agentic Evidence", kind: "owasp" },
  "agent-identity":         { name: "Agent Identity & Trust", kind: "owasp" },
  "top-10":                 { name: "OWASP Top 10", kind: "owasp" },
  "asvs":                   { name: "OWASP ASVS", kind: "owasp" },
  "wstg":                   { name: "OWASP WSTG", kind: "owasp" },
  "cheat-sheets":           { name: "OWASP Cheat Sheets", kind: "owasp" },
  "developer-guide":        { name: "OWASP Developer Guide", kind: "owasp" },
  "samm":                   { name: "OWASP SAMM", kind: "owasp" },
  "browser-security":       { name: "OWASP Browser Security", kind: "owasp" },
  "opencre":                { name: "OWASP OpenCRE", kind: "owasp" },
  "xpsd":                   { name: "OWASP Xpsd", kind: "owasp" },
  "cve-lite-cli":           { name: "OWASP CVE Lite CLI", kind: "owasp" },
  "java-encoder":           { name: "OWASP Java Encoder", kind: "owasp" },
  "java-html-sanitizer":    { name: "OWASP Java HTML Sanitizer", kind: "owasp" },
  "blt":                    { name: "OWASP BLT", kind: "owasp" },
  "honeypot":               { name: "OWASP Honeypot", kind: "owasp" },
  "oasis":                  { name: "OWASP OASIS", kind: "owasp" },
  "juice-shop":             { name: "OWASP Juice Shop", kind: "owasp" },
  "wrongsecrets":           { name: "OWASP WrongSecrets", kind: "owasp" },
  "eks-goat":               { name: "OWASP EKS Goat", kind: "owasp" },
  "cornucopia":             { name: "OWASP Cornucopia", kind: "owasp" },
  "ocsd":                   { name: "OWASP OCSD", kind: "owasp" },
};

export const isProject = (slug) => typeof slug === "string" && Object.hasOwn(PROJECTS, slug);

// Name of the Discord role members get when they follow a project.
// Slugs removed from PROJECTS still have roles to clean up, so fall back to the slug.
export const roleName = (slug) => `Project: ${PROJECTS[slug]?.name ?? slug}`;
