// What to do right after Discord sign-in, carried through the OAuth round trip:
//   project:<slug>   follow a project
//   group:<name>     join a group members can join with one click (volunteers)
//   server           only join the chapter server (before applying, say)
import { GROUPS } from "./groups.js";
import { isProject } from "./projects.js";

export function parseIntent(value) {
  if (typeof value !== "string") return null;
  if (value === "server") return "server";
  const [kind, name, extra] = value.split(":");
  if (extra !== undefined) return null;
  if (kind === "project" && isProject(name)) return `project:${name}`;
  if (kind === "group" && Object.hasOwn(GROUPS, name) && GROUPS[name].joinable) return `group:${name}`;
  return null;
}
