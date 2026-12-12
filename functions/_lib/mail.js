// Email to the chapter leads, sent by the owaspmcallen-mailer Worker (see
// workers/mailer). Pages Functions can't hold an email binding, so the Worker is
// bound to the Pages project as the service MAILER. The Worker decides the
// sender and recipient; this side only supplies the message.

export const mailConfigured = (env) => Boolean(env.MAILER);

export class MailError extends Error {
  constructor(status, body) {
    super(`mailer ${status}: ${body?.error || "error"}${body?.message ? ` (${body.message})` : ""}`);
    this.status = status;
    this.code = body?.error;
  }
}

// Sends { subject, text, html }. Resolves to the message id, or throws MailError.
export async function sendMail(env, message) {
  const res = await env.MAILER.fetch("https://mailer/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new MailError(res.status, body);
  return body?.messageId;
}
