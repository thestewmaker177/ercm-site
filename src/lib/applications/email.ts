// Confirmation email to an applicant. Two ways to send, first match wins:
//   1. Cloudflare Email Service, through the EMAIL binding in
//      wrangler.jsonc (uacms.ca onboarded under Compute > Email Service).
//      Sending to applicants needs the Workers Paid plan.
//   2. Resend (https://resend.com), if the RESEND_API_KEY secret is set.
// With neither ready the form still works. A failed send never loses an
// application: the result is stored with it and shown to reviewers.
//
// Sent from applications@uacms.ca. Replies go to the first person in
// Site settings > Contact people.

import { ANALYST_ROLE } from './validate';

export interface ConfirmationInput {
  to: string;
  name: string;
  id: string;            // internal application ID; never shown to the applicant
  cohort: string;
  role: string;          // "Analyst Program" or another opening, e.g. "Quantitative Analyst"
  decisionsBy: string;   // already formatted, e.g. "Monday, January 4, 2027"
  updated: boolean;      // resubmission that replaced an earlier application
  replyTo?: string;
  siteUrl: string;
}

/** Cloudflare's send_email binding (only the part we use). */
export interface SendEmailBinding {
  send(message: {
    to: string | string[];
    from: string | { email: string; name: string };
    subject: string;
    html?: string;
    text?: string;
    replyTo?: string;
  }): Promise<{ messageId: string }>;
}

export interface MailConfig { binding?: SendEmailBinding; apiKey?: string; from?: string }

export const DEFAULT_FROM = 'UACMS Applications <applications@uacms.ca>';

/** "Name <a@b.c>" -> { name, email }; a bare address -> the address. */
export function parseFrom(from: string): string | { email: string; name: string } {
  const m = from.match(/^\s*(.+?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1], email: m[2] } : from.trim();
}

// Cloudflare error codes worth explaining on the reviewer page.
const CF_REASONS: Record<string, string> = {
  E_RECIPIENT_PLAN_RESTRICTED: 'the Cloudflare plan only allows sending to verified addresses; applicants need Workers Paid',
  E_RECIPIENT_NOT_ALLOWED: 'uacms.ca is not onboarded for sending yet',
  E_SENDER_DOMAIN_NOT_AVAILABLE: 'uacms.ca is not onboarded for sending yet',
  E_SENDER_DOMAIN_NOT_CONFIGURED: 'Email Sending is not set up on this account yet',
  E_EMAIL_SENDING_NOT_READY: 'uacms.ca onboarding is still in progress',
  E_RECIPIENT_SUPPRESSED: 'this address bounced before, so Cloudflare suppressed it',
  E_DAILY_LIMIT_EXCEEDED: 'daily sending limit reached',
  E_RATE_LIMIT_EXCEEDED: 'sending too fast; try again shortly',
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function confirmationMessage(c: ConfirmationInput): { subject: string; text: string; html: string } {
  const first = c.name.split(/\s+/)[0] || c.name;
  const program = c.role === ANALYST_ROLE;
  const what = program ? `the UACMS Analyst Program, ${c.cohort}` : `the ${c.role} role at UACMS, ${c.cohort}`;
  const subject = c.updated
    ? `UACMS ${c.role}: your application was updated`
    : `UACMS ${c.role}: application received`;
  const lines = [
    `Hi ${first},`,
    '',
    c.updated
      ? `We received your updated application for ${what}. It replaces your earlier one.`
      : `Thank you for applying ${program ? 'to' : 'for'} ${what}. We received your application.`,
    '',
    'This email is your confirmation. You do not need to do anything else.',
    '',
    `The presidents review every application after the closing date and will reply to this address by ${c.decisionsBy}.`,
    '',
    'Need to change something before the deadline? Submit the form again with the same email address and role. Your new application replaces this one.',
    '',
    c.replyTo ? `Questions? Reply to this email or write to ${c.replyTo}.` : 'Questions? Reply to this email.',
    '',
    'UACMS (University of Alberta Capital Markets Society)',
    c.siteUrl,
  ];
  const text = lines.join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#FDFDFC;font-family:'IBM Plex Sans',Arial,sans-serif;color:#14233F">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
<p style="font-family:Georgia,serif;font-size:22px;font-weight:600;margin:0 0 4px">UACMS</p>
<div style="width:40px;height:3px;background:#C79A3A;margin-bottom:24px"></div>
${lines.slice(0, -2).map((l) => (l === '' ? '' : `<p style="font-size:15px;line-height:1.55;margin:0 0 14px">${esc(l)}</p>`)).join('\n')}
<p style="font-size:13px;color:#5A6475;margin:24px 0 0">UACMS (University of Alberta Capital Markets Society), a student group at the University of Alberta<br><a href="${esc(c.siteUrl)}" style="color:#5A6475">${esc(c.siteUrl.replace(/^https:\/\//, ''))}</a></p>
</div></body></html>`;
  return { subject, text, html };
}

/**
 * Send the confirmation. Returns the status to store with the
 * application: "sent", "not configured", or "failed: <reason>".
 * Never throws.
 */
export async function sendConfirmation(cfg: MailConfig, c: ConfirmationInput, fetchFn: typeof fetch = fetch): Promise<string> {
  const m = confirmationMessage(c);

  if (cfg.binding) {
    try {
      await cfg.binding.send({
        to: c.to,
        from: parseFrom(cfg.from || DEFAULT_FROM),
        subject: m.subject,
        text: m.text,
        html: m.html,
        ...(c.replyTo ? { replyTo: c.replyTo } : {}),
      });
      return 'sent';
    } catch (e) {
      const code = (e as { code?: string })?.code;
      return `failed: ${code ? (CF_REASONS[code] ?? code) : e instanceof Error ? e.message : 'unknown error'}`;
    }
  }

  if (!cfg.apiKey) return 'not configured';
  try {
    const res = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        // Same application + same save time = same email, so a retried request is not sent twice.
        'Idempotency-Key': `ercm-${c.id}-${Date.now().toString(36).slice(0, -4)}`,
      },
      body: JSON.stringify({
        from: cfg.from || DEFAULT_FROM,
        to: [c.to],
        subject: m.subject,
        text: m.text,
        html: m.html,
        ...(c.replyTo ? { reply_to: c.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return 'sent';
    const body = await res.text().catch(() => '');
    let reason = `HTTP ${res.status}`;
    try { const j = JSON.parse(body); if (j?.message) reason += ` ${j.message}`; } catch { /* not JSON */ }
    return `failed: ${reason}`;
  } catch (e) {
    return `failed: ${e instanceof Error && e.name === 'TimeoutError' ? 'timed out' : 'could not connect'}`;
  }
}
