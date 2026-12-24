import { createTransport, type Transporter } from 'nodemailer';
import { HttpError } from '../lib/errors';
import type { Settings } from './settings';

export interface Email {
  to: string;
  name?: string | null;
  subject: string;
  body?: string | null;
  /** A path on the site, and what the button to it says. */
  href?: string | null;
  action?: string;
  /** Small print under the button. */
  footnote?: string;
}
type SmtpOptions = { host: string; port: number; secure: boolean; requireTLS: boolean; auth?: { user: string; pass: string }; connectionTimeout: number; greetingTimeout: number; socketTimeout: number };
export type MakeTransport = (options: SmtpOptions) => Pick<Transporter, 'sendMail'>;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Header values must stay on one line. */
const line = (s: string) => s.replace(/[\r\n\t]+/g, ' ').trim();

export function renderEmail(mail: Email, site: { name: string; url: string }): { text: string; html: string } {
  // Only paths on our own site; anything else falls back to the home page.
  const link = mail.href ? site.url + (/^\/(?![/\\])/.test(mail.href) ? mail.href : '/') : null;
  const hello = mail.name ? `Hello ${mail.name.split(' ')[0]},` : 'Hello,';
  const footnote = mail.footnote ?? `You get this because you have an account on ${site.name}. Choose what we send you: ${site.url}/account`;
  const text = [hello, '', mail.subject, mail.body, link ? `\n${mail.action ?? 'Open'}: ${link}` : null, '', footnote].filter((l) => l !== null && l !== undefined).join('\n');
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f6f1f4;font-family:Verdana,Geneva,sans-serif;color:#23141e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffdfb;border-radius:10px">
<tr><td style="background:#3b1f33;border-radius:10px 10px 0 0;padding:18px 28px;color:#f3b13c;font-family:Georgia,serif;font-size:20px;font-weight:bold">${esc(site.name)}</td></tr>
<tr><td style="padding:28px;font-size:16px;line-height:1.6">
<p style="margin:0 0 14px">${esc(hello)}</p>
<h1 style="margin:0 0 10px;font-family:Georgia,serif;font-size:24px;line-height:1.25">${esc(mail.subject)}</h1>
${mail.body ? `<p style="margin:0 0 6px">${esc(mail.body)}</p>` : ''}
${link ? `<p style="margin:24px 0 6px"><a href="${esc(link)}" style="display:inline-block;background:#f3b13c;color:#23141e;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">${esc(mail.action ?? 'Open')}</a></p>` : ''}
</td></tr>
<tr><td style="padding:0 28px 26px;font-size:13px;line-height:1.5;color:#6d5866">${esc(footnote)}</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}

export function createMailer(settings: Settings, site: { name: string; url: string }, makeTransport: MakeTransport = (o) => createTransport(o)) {
  return {
    ready: async () => (await settings.group('email')) !== null,
    /** Throws what the mail server said, for the admin's test and for the retry log. */
    async send(mail: Email): Promise<void> {
      const s = await settings.group('email');
      if (!s) throw new HttpError(409, 'email_not_set_up', 'Email is not set up yet.');
      const port = Number(s.smtp_port ?? 465);
      const transport = makeTransport({
        host: s.smtp_host!,
        port,
        secure: port === 465,
        // Never send the password over an unencrypted connection. Local test servers have none.
        requireTLS: port !== 465 && Boolean(s.smtp_password),
        ...(s.smtp_user && s.smtp_password ? { auth: { user: s.smtp_user, pass: s.smtp_password } } : {}),
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
      await transport.sendMail({ from: { name: site.name, address: s.smtp_from! }, to: mail.to, subject: line(mail.subject), ...renderEmail(mail, site) });
    },
  };
}
export type Mailer = ReturnType<typeof createMailer>;
