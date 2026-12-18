import nodemailer from "nodemailer";

type Transporter = ReturnType<typeof nodemailer.createTransport>;

let transporter: Transporter | null = null;
let warned = false;

// Transactional e-mail goes through any SMTP server (your provider's relay, a
// self-hosted server, or Mailpit from the local Supabase stack). It is optional:
// without SMTP_HOST / SMTP_FROM the message is skipped and reported once in the
// server log, so the app runs out of the box.
function getMailer() {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from) {
    if (!warned) {
      warned = true;
      console.warn(
        "SMTP_HOST / SMTP_FROM not set: transactional e-mails are skipped."
      );
    }
    return null;
  }

  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASSWORD;
    transporter = nodemailer.createTransport({
      host,
      port,
      // Implicit TLS on 465; other ports upgrade with STARTTLS when offered.
      secure: process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE === "true"
        : port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });
  }
  return { transporter, from };
}

/** Returns true when the e-mail was handed to the SMTP server, false when skipped. */
export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<boolean> {
  const mailer = getMailer();
  if (!mailer) {
    return false;
  }
  await mailer.transporter.sendMail({
    to: params.to,
    from: mailer.from,
    subject: params.subject,
    text: params.text,
    html: params.html ?? params.text.replace(/\n/g, "<br/>"),
  });
  return true;
}
