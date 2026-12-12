// POST /api/lead-application: submit the chapter lead application.
// Accepts JSON (from the page script) or a plain form post (no JavaScript).
// Adds the member to the leads channel, stores the answers, and sends them to
// the leads by email and, if a review channel is set, on Discord. One
// application per member.
import { applicationEmail, applicationMessage, applicationsOpen, reviewChannel, validate } from "../_lib/application.js";
import { postMessage } from "../_lib/discord.js";
import { joinGroup } from "../_lib/follow.js";
import { discordFailure, signedInMember } from "../_lib/guard.js";
import { channelUrl } from "../_lib/groups.js";
import { error, json, now } from "../_lib/http.js";
import { mailConfigured, sendMail } from "../_lib/mail.js";

const FORM_PAGE = "/leads/apply/";

async function readInput(request) {
  const type = request.headers.get("Content-Type") || "";
  try {
    if (type.startsWith("application/json")) return { input: await request.json(), isForm: false };
    if (type.startsWith("application/x-www-form-urlencoded") || type.startsWith("multipart/form-data")) {
      const form = await request.formData();
      return { input: Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")), isForm: true };
    }
  } catch {
    // A malformed body is treated as empty, so validation reports what's missing.
    return { input: {}, isForm: !type.startsWith("application/json") };
  }
  return { input: {}, isForm: false };
}

// Sends the application to the leads. Returns where it arrived.
async function deliver(env, user, data, submittedAt) {
  const sent = { emailed: false, message: null };
  if (mailConfigured(env)) {
    try {
      await sendMail(env, applicationEmail(user, data, submittedAt));
      sent.emailed = true;
    } catch (e) {
      console.error("emailing lead application failed", e.message);
    }
  }
  const channel = reviewChannel(env);
  if (channel) {
    try {
      const msg = await postMessage(env, channel, applicationMessage(user.id, data));
      sent.message = { channel, id: msg.id };
    } catch (e) {
      console.error("posting lead application failed", e.status, e.code, e.message);
    }
  }
  return sent;
}

// What a plain form post is told, by response status.
function formResult(res) {
  if (res.status === 401) return "signed_out";
  if (res.status === 409) return "signed_out"; // not_in_server: signing in again re-adds them
  if (res.status === 503) return "unavailable";
  return "error";
}

export async function onRequestPost({ request, env }) {
  const { input, isForm } = await readInput(request);
  // Form posts get a redirect back to the page instead of JSON.
  const reply = (res, result = formResult(res)) =>
    (isForm ? Response.redirect(new URL(`${FORM_PAGE}?result=${result}`, request.url), 303) : res);

  const { res, user } = await signedInMember(request, env);
  if (res) return reply(res);
  if (!applicationsOpen(env)) return reply(error(503, "group_unavailable", "Lead applications open soon."));

  const existing = await env.DB.prepare("SELECT created_at FROM lead_applications WHERE user_id = ?").bind(user.id).first();
  if (existing) return reply(json({ error: "already_applied", message: "You already applied.", submittedAt: existing.created_at }, 409), "already");

  const { data, errors } = validate(input);
  if (errors) return reply(json({ error: "invalid", message: "Check the highlighted fields.", fields: errors }, 422), "invalid");

  try {
    await joinGroup(env, user.id, "leads");
  } catch (e) {
    return reply(discordFailure(e, "lead application"));
  }

  // Claim the one application per member first, so a double submit sends it once.
  const t = now();
  const { meta } = await env.DB.prepare(
    `INSERT OR IGNORE INTO lead_applications
       (user_id, name, location, city, hours, background, affiliation, owasp_member, motivation, ideas, experience, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(user.id, data.name, data.location, data.city, data.hours, data.background, data.affiliation,
    data.owasp_member, data.motivation, data.ideas, data.experience, t).run();
  if (meta.changes === 0) return reply(error(409, "already_applied", "You already applied."), "already");

  const sent = await deliver(env, user, data, t);
  if (!sent.emailed && !sent.message) {
    // Nobody would see it: drop the row so the member can send it again.
    await env.DB.prepare("DELETE FROM lead_applications WHERE user_id = ? AND created_at = ?").bind(user.id, t).run();
    return reply(error(502, "not_delivered", "We couldn't send your application just now. Your answers are still here; try again in a minute."));
  }
  if (sent.message) {
    await env.DB.prepare("UPDATE lead_applications SET message_channel_id = ?, message_id = ? WHERE user_id = ?")
      .bind(sent.message.channel, sent.message.id, user.id).run();
  }

  return reply(json({ submittedAt: t, channelUrl: channelUrl(env, "leads") }, 201), "submitted");
}
