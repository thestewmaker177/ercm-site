// Confirmation email to an applicant, sent through Resend
// (https://resend.com; free plan: 100 emails a day, 3,000 a month).
//
// Off until the RESEND_API_KEY secret is set, so the form keeps working
// without it. A failed send never loses an application: the result is
// stored with the application and shown to reviewers.
//
// Sent from an @ercm.ca address (the domain verified in Resend). Replies
// go to the club inbox (Site settings > Contact email).

export interface ConfirmationInput {
  to: string;
  name: string;
  reference: string;
  cohort: string;
  decisionsBy: string;   // already formatted, e.g. "Monday, January 4, 2027"
  updated: boolean;      // resubmission that replaced an earlier application
  replyTo?: string;
  siteUrl: string;
}

export interface MailConfig { apiKey?: string; from?: string }

export const DEFAULT_FROM = 'ERCM Applications <applications@ercm.ca>';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function confirmationMessage(c: ConfirmationInput): { subject: string; text: string; html: string } {
  const first = c.name.split(/\s+/)[0] || c.name;
  const subject = c.updated
    ? `ERCM Analyst Program: your application was updated (${c.reference})`
    : `ERCM Analyst Program: application received (${c.reference})`;
  const lines = [
    `Hi ${first},`,
    '',
    c.updated
      ? `We received your updated application for the ERCM Analyst Program, ${c.cohort}. It replaces your earlier one.`
      : `Thank you for applying to the ERCM Analyst Program, ${c.cohort}. We received your application.`,
    '',
    `Your reference: ${c.reference}`,
    '',
    `The directors review every application after the closing date and will reply to this address by ${c.decisionsBy}.`,
    '',
    'Need to change something before the deadline? Submit the form again with the same email address. The new application replaces this one and keeps the same reference.',
    '',
    c.replyTo ? `Questions? Reply to this email or write to ${c.replyTo}.` : 'Questions? Reply to this email.',
    '',
    'ERCM (Equity Research & Capital Markets)',
    c.siteUrl,
  ];
  const text = lines.join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#FAF8F2;font-family:Inter,Arial,sans-serif;color:#14233F">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
<p style="font-family:Georgia,serif;font-size:22px;font-weight:600;margin:0 0 4px">ERCM</p>
<div style="width:40px;height:3px;background:#C79A3A;margin-bottom:24px"></div>
${lines.slice(0, -2).map((l) => (l === '' ? '' : `<p style="font-size:15px;line-height:1.55;margin:0 0 14px">${l.startsWith('Your reference')
    ? `Your reference: <strong style="font-family:Consolas,monospace;font-size:16px">${esc(c.reference)}</strong>`
    : esc(l)}</p>`)).join('\n')}
<p style="font-size:13px;color:#5A6475;margin:24px 0 0">ERCM (Equity Research &amp; Capital Markets), a student group at the University of Alberta<br><a href="${esc(c.siteUrl)}" style="color:#5A6475">${esc(c.siteUrl.replace(/^https:\/\//, ''))}</a></p>
</div></body></html>`;
  return { subject, text, html };
}

/**
 * Send the confirmation. Returns the status to store with the
 * application: "sent", "not configured", or "failed: <reason>".
 * Never throws.
 */
export async function sendConfirmation(cfg: MailConfig, c: ConfirmationInput, fetchFn: typeof fetch = fetch): Promise<string> {
  if (!cfg.apiKey) return 'not configured';
  const m = confirmationMessage(c);
  try {
    const res = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        // Same reference + same save time = same email, so a retried request is not sent twice.
        'Idempotency-Key': `ercm-${c.reference}-${Date.now().toString(36).slice(0, -4)}`,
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
