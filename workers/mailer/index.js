// owaspmcallen-mailer: emails chapter-lead applications to the chapter leads.
//
// The website's Pages Functions can't send email themselves, so they call this
// Worker through a service binding (MAILER). It has no workers.dev URL and no
// routes, so nothing else can reach it. Its send_email binding only allows one
// sender and one recipient, so even a bug here can't mail anyone else.
//
// POST /send  {subject, text, html}  ->  200 {messageId} | 4xx/5xx {error, message}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

const MAX_BODY = 200_000; // characters; an application is a few KB

export default {
  async fetch(request, env) {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/send") {
      return json({ error: "not_found" }, 404);
    }
    let msg;
    try {
      msg = await request.json();
    } catch {
      return json({ error: "bad_request", message: "Expected JSON." }, 400);
    }
    const { subject, text, html } = msg || {};
    if (typeof subject !== "string" || !subject.trim() || typeof text !== "string" || !text
        || (html !== undefined && typeof html !== "string") || text.length + (html?.length || 0) > MAX_BODY) {
      return json({ error: "bad_request", message: "Need a subject and a text body." }, 400);
    }
    try {
      const { messageId } = await env.EMAIL.send({
        from: { email: env.MAIL_FROM, name: env.MAIL_FROM_NAME || "OWASP McAllen" },
        to: env.MAIL_TO,
        subject: subject.replace(/[\r\n]+/g, " ").slice(0, 998),
        text,
        ...(html ? { html } : {}),
      });
      return json({ messageId });
    } catch (e) {
      // e.code is one of Email Service's E_* codes, e.g. E_EMAIL_SENDING_NOT_READY
      // while the domain is still being set up, or E_RECIPIENT_PLAN_RESTRICTED if
      // the recipient address hasn't been verified yet.
      console.error("send failed", e.code, e.message);
      return json({ error: e.code || "send_failed", message: e.message }, 502);
    }
  },
};
