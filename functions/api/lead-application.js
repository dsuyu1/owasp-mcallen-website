// POST /api/lead-application: submit the chapter lead application.
// Accepts JSON (from the page script) or a plain form post (no JavaScript).
// Adds the member to the leads channel, stores the answers and posts them to
// the leads on Discord. One application per member.
import { applicationMessage, validate } from "../_lib/application.js";
import { postMessage } from "../_lib/discord.js";
import { joinGroup } from "../_lib/follow.js";
import { discordFailure, signedInMember } from "../_lib/guard.js";
import { GROUPS, channelUrl, groupConfigured } from "../_lib/groups.js";
import { error, json, now } from "../_lib/http.js";

const FORM_PAGE = "/leads/apply/";

async function readInput(request) {
  const type = request.headers.get("Content-Type") || "";
  if (type.startsWith("application/json")) return { input: await request.json().catch(() => ({})), isForm: false };
  if (type.startsWith("application/x-www-form-urlencoded") || type.startsWith("multipart/form-data")) {
    const form = await request.formData();
    return { input: Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")), isForm: true };
  }
  return { input: {}, isForm: false };
}

export async function onRequestPost({ request, env }) {
  const { input, isForm } = await readInput(request);
  // Form posts get a redirect back to the page instead of JSON.
  const reply = (res, query) => (isForm ? Response.redirect(new URL(`${FORM_PAGE}?${query}`, request.url), 303) : res);

  const { res, user } = await signedInMember(request, env);
  if (res) return reply(res, `result=${res.status === 401 ? "signed_out" : "error"}`);
  if (!groupConfigured(env, "leads")) {
    return reply(error(503, "group_unavailable", "Lead applications open soon."), "result=unavailable");
  }

  const existing = await env.DB.prepare("SELECT created_at FROM lead_applications WHERE user_id = ?").bind(user.id).first();
  if (existing) return reply(error(409, "already_applied", "You already applied."), "result=already");

  const { data, errors } = validate(input);
  if (errors) return reply(json({ error: "invalid", message: "Check the highlighted fields.", fields: errors }, 422), "result=invalid");

  try {
    await joinGroup(env, user.id, "leads");
  } catch (e) {
    return reply(discordFailure(e, "lead application"), "result=error");
  }

  const t = now();
  const { meta } = await env.DB.prepare(
    `INSERT OR IGNORE INTO lead_applications
       (user_id, name, location, city, hours, background, affiliation, owasp_member, motivation, ideas, experience, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(user.id, data.name, data.location, data.city, data.hours, data.background, data.affiliation,
    data.owasp_member, data.motivation, data.ideas, data.experience, t).run();
  if (meta.changes === 0) return reply(error(409, "already_applied", "You already applied."), "result=already");

  // Post it for the leads to read. The application is saved either way.
  const reviewChannel = env.DISCORD_LEAD_APPLICATIONS_CHANNEL_ID || env[GROUPS.leads.channelEnv];
  if (reviewChannel) {
    try {
      const msg = await postMessage(env, reviewChannel, applicationMessage(user.id, data));
      await env.DB.prepare("UPDATE lead_applications SET message_channel_id = ?, message_id = ? WHERE user_id = ?")
        .bind(reviewChannel, msg.id, user.id).run();
    } catch (e) {
      console.error("posting lead application failed", e.status, e.code, e.message);
    }
  }

  return reply(json({ submittedAt: t, channelUrl: channelUrl(env, "leads") }, 201), "result=submitted");
}
