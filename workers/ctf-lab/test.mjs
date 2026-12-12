// Tests for the lab Worker: node workers/ctf-lab/test.mjs
import worker, { escapeHtml } from "./index.js";
import { createHmac } from "node:crypto";

const env = { LAB_SECRET: "test-secret", PORTAL_URL: "https://example.org/ctf/" };
const hex = (k, m) => createHmac("sha256", k).update(m).digest("hex");
const B = "https://lab.example";
let failed = 0;
const check = (label, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? "  " + extra : ""}`); if (!ok) failed++; };
const get = (path, cookie, method = "GET") =>
  worker.fetch(new Request(B + path, { method, headers: cookie ? { Cookie: cookie } : {} }), env);

const subject = "0123456789abcdef";
const exp = Math.floor(Date.now() / 1000) + 3600;
const token = `${subject}.${exp}.${hex(env.LAB_SECRET, `${subject}.${exp}`)}`;
const flag = `MZ{gallery-${hex(env.LAB_SECRET, `flag:${subject}`).slice(0, 12)}}`;
const cookie = `lab=${token}`;

let r = await get(`/start?t=${token}`);
check("valid token: 303 to /", r.status === 303 && r.headers.get("Location") === "/");
const sc = r.headers.get("Set-Cookie") || "";
check("valid token: cookie set", sc.startsWith(`lab=${token};`) && /HttpOnly/.test(sc) && /Secure/.test(sc) && /SameSite=Lax/.test(sc), sc);

const past = Math.floor(Date.now() / 1000) - 10;
for (const [label, t] of [
  ["expired", `${subject}.${past}.${hex(env.LAB_SECRET, `${subject}.${past}`)}`],
  ["bad signature", `${subject}.${exp}.${"0".repeat(64)}`],
  ["wrong secret", `${subject}.${exp}.${hex("other", `${subject}.${exp}`)}`],
  ["malformed", "nope"],
  ["uppercase subject", `${subject.toUpperCase()}.${exp}.${hex(env.LAB_SECRET, `${subject.toUpperCase()}.${exp}`)}`],
]) {
  r = await get(`/start?t=${encodeURIComponent(t)}`);
  check(`${label} token refused`, r.status === 400 && !r.headers.get("Set-Cookie"));
}

r = await get("/", cookie);
let html = await r.text();
const myIds = [...html.matchAll(/href="\/photo\/(\d+)"/g)].map((m) => Number(m[1]));
check("home lists my photos and public ones only", [1009, 1010, 1011, 1012].every((id) => myIds.includes(id)) && !myIds.includes(1004) && !myIds.includes(1003) && !myIds.includes(1006));
check("home names the agent", html.includes("agent-0123"));
check("home never shows the token or flag", !html.includes(token) && !html.includes("MZ{"));

r = await get("/api/photos", cookie);
const list = await r.json();
check("list endpoint: only my photos", list.photos.map((p) => p.id).join() === "1009,1010,1011,1012", JSON.stringify(list));

r = await get("/api/photos/1004", cookie);
const p = await r.json();
check("IDOR: private photo 1004 has the flag", r.status === 200 && p.caption.includes(flag) && p.lesson === true, p.caption);
r = await get("/api/photos/1006", cookie);
check("other private photos have no flag", !(await r.text()).includes("MZ{"));
r = await get("/api/photos/9999", cookie);
check("unknown photo: 404", r.status === 404);

r = await get("/api/photos/1004");
check("no cookie: practice flag", (await r.json()).caption.includes("MZ{practice-run-not-scored}"));
r = await get("/practice");
check("practice sets cookie", r.status === 303 && (r.headers.get("Set-Cookie") || "").startsWith("lab=practice;"));
r = await get("/", "lab=practice");
check("practice banner", (await r.text()).includes("Practice mode"));
r = await get("/api/photos/1004", `lab=${subject}.${past}.${hex(env.LAB_SECRET, `${subject}.${past}`)}`);
check("expired cookie: practice flag", (await r.json()).caption.includes("practice"));

r = await worker.fetch(new Request(B + "/"), {});
check("no LAB_SECRET: 503", r.status === 503);

r = await get("/photo/1004", cookie);
html = await r.text();
check("photo page has CSP and no inline script", (r.headers.get("Content-Security-Policy") || "").includes("script-src 'self'") && !/<script>(?!<\/script>)/.test(html) && html.includes('<script src="/app.js"></script>'));
check("photo page doesn't contain the flag", !html.includes("MZ{"));
for (const path of ["/photo/abc", "/photo/99999999999999999999", "/photo/1004%00", "/%3Cscript%3E", "/" + "a".repeat(5000)]) {
  r = await get(path, cookie);
  const body = await r.text();
  check(`odd path ${path.slice(0, 30)} handled`, r.status === 404 && !body.includes("<script>alert") && !body.includes("<script%3E") && r.headers.get("Content-Security-Policy"));
}
r = await get("/nowhere", cookie);
check("unknown path: 404 with headers", r.status === 404 && r.headers.get("X-Robots-Tag") === "noindex, nofollow");
r = await get("/", cookie, "POST");
check("POST: 405", r.status === 405);
r = await get("/img/1004.svg", cookie);
let body = await r.text();
check("svg image", r.status === 200 && r.headers.get("Content-Type") === "image/svg+xml" && body.startsWith("<svg"));
check("someone else's private picture is blank", body.includes("Private photo") && !body.includes("Vault inventory"));
r = await get("/img/1001.svg", cookie);
check("public picture shows its title", (await r.text()).includes("Welcome to Pixel Vault"));
r = await get("/img/1009.svg", cookie);
check("your own private picture shows its title", (await r.text()).includes("My first upload"));
check("escapeHtml", escapeHtml(`<a href="x">'&`) === "&lt;a href=&quot;x&quot;&gt;&#39;&amp;");

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
