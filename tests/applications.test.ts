// Unit tests for the Analyst Program: form validation, phase logic and
// reviewer sessions. Run: npm test
import { describe, it, expect } from 'vitest';


import { validateApplication, LIMITS, ANALYST_ROLE, RENAMED_ROLES } from '../src/lib/applications/validate';
import { createSession, readSession, actionToken } from '../src/lib/server/session';
import { programPhase, purgeAfter, isAllowedEmail, roleOptions, roleFromSlug } from '../src/lib/settings';
import { SECTORS as SECTOR_LIST } from '../src/lib/taxonomy';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]); // "%PDF-1.7\n"
const NOW = new Date('2026-12-05T12:00:00Z');
const pdf = (name: string) => new File([PDF], name, { type: 'application/pdf' });

function form(overrides: Record<string, string | File | null> = {}) {
  const base: Record<string, string | File | null> = {
    role: ANALYST_ROLE, email: 'test@ualberta.ca', fullName: 'Test Applicant', faculty: 'Business', major: 'Finance', minor: '',
    year: '2nd year', gradMonth: 'April', gradYear: '2028', position: '',
    rank1: SECTOR_LIST[2], rank2: SECTOR_LIST[0], rank3: SECTOR_LIST[1], rank4: SECTOR_LIST[3],
    rank5: SECTOR_LIST[4], rank6: SECTOR_LIST[5], rank7: SECTOR_LIST[6],
    modellingExperience: '3', marketsExperience: '2', hours: '6',
    coursework: 'FIN 301, ACCTG 311', pitch: 'Example Co. is a hold because its margins puzzle me.',
    why: 'Because I like reading annual reports.', outlook: 'Range-bound, with rates doing the work.', extra: '',
    consent: 'yes', website: '',
    resume: pdf('cv.pdf'), coverLetter: pdf('letter.pdf'),
  };
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...overrides })) if (v !== null) f.append(k, v as any);
  return f;
}
const ROLES = [ANALYST_ROLE, 'Quantitative Research Analyst', 'Economic Research Analyst'];
const opts = { allowedDomains: ['ualberta.ca'], sectors: SECTOR_LIST, roles: ROLES, now: NOW };

describe('validateApplication', () => {
  it('accepts a complete application and shapes the answers', async () => {
    const r = await validateApplication(form(), opts);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.answers).toMatchObject({
      graduation: 'April 2028', sectorRanking: [SECTOR_LIST[2], SECTOR_LIST[0], SECTOR_LIST[1], SECTOR_LIST[3], SECTOR_LIST[4], SECTOR_LIST[5], SECTOR_LIST[6]],
      modellingExperience: 3, marketsExperience: 2, hours: 6,
    });
    expect(r.value.answers.minor).toBeUndefined();
    expect(r.value.answers.extra).toBeUndefined();
    expect(Object.keys(r.value.files).sort()).toEqual(['coverLetter', 'resume']);
  });

  it('requires a university email', async () => {
    const r = await validateApplication(form({ email: 'me@gmail.com' }), opts);
    expect(!r.ok && r.errors.email).toMatch(/@ualberta\.ca/);
  });

  it('requires both files, as real PDFs under the size limit', async () => {
    const noCover = await validateApplication(form({ coverLetter: null }), opts);
    expect(!noCover.ok && noCover.errors.coverLetter).toMatch(/cover letter/i);
    const fake = await validateApplication(form({ resume: new File(['PK\x03\x04 not a pdf'], 'cv.pdf', { type: 'application/pdf' }) }), opts);
    expect(!fake.ok && fake.errors.resume).toMatch(/PDF/);
    const big = new Uint8Array(LIMITS.fileBytes + 1); big.set(PDF);
    const tooBig = await validateApplication(form({ resume: new File([big], 'cv.pdf') }), opts);
    expect(!tooBig.ok && tooBig.errors.resume).toMatch(/1\.5 MB/);
  });

  it('needs every sector ranked exactly once', async () => {
    const dup = await validateApplication(form({ rank2: SECTOR_LIST[2] }), opts);
    expect(!dup.ok && dup.errors.rank).toMatch(/once/);
    const missing = await validateApplication(form({ rank3: '' }), opts);
    expect(!missing.ok && missing.errors.rank).toMatch(/every/);
    const unknown = await validateApplication(form({ rank1: 'Crypto' }), opts);
    expect(!unknown.ok && unknown.errors.rank).toBeTruthy();
  });

  it('keeps the scales and hours in range', async () => {
    const r = await validateApplication(form({ modellingExperience: '6', marketsExperience: '', hours: '40' }), opts);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['hours', 'marketsExperience', 'modellingExperience']);
  });

  it('checks graduation month and year', async () => {
    const r = await validateApplication(form({ gradMonth: 'Smarch', gradYear: '2019' }), opts);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['gradMonth', 'gradYear']);
  });

  it('requires the four main answers, not the last one', async () => {
    const r = await validateApplication(form({ coursework: '', pitch: '', why: '', outlook: '' }), opts);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['coursework', 'outlook', 'pitch', 'why']);
    const long = await validateApplication(form({ why: 'x'.repeat(LIMITS.why + 1) }), opts);
    expect(!long.ok && long.errors.why).toMatch(/under/);
  });

  it('rejects the honeypot and a missing consent', async () => {
    const bot = await validateApplication(form({ website: 'spam.example' }), opts);
    expect(!bot.ok && bot.errors.form).toBeTruthy();
    const noConsent = await validateApplication(form({ consent: null }), opts);
    expect(!noConsent.ok && noConsent.errors.consent).toBeTruthy();
  });

  it('needs a role from the list', async () => {
    const none = await validateApplication(form({ role: '' }), opts);
    expect(!none.ok && none.errors.role).toMatch(/role/);
    const bogus = await validateApplication(form({ role: 'Chief Vibes Officer' }), opts);
    expect(!bogus.ok && bogus.errors.role).toBeTruthy();
  });

  it('stores the role and the sector ranking', async () => {
    const r = await validateApplication(form(), opts);
    expect(r.ok && r.value.answers.role).toBe(ANALYST_ROLE);
    expect(r.ok && r.value.answers.sectorRanking).toHaveLength(SECTOR_LIST.length);
  });

  const noRanks = Object.fromEntries(SECTOR_LIST.map((_, i) => [`rank${i + 1}`, null]));
  const QUANT = 'Quantitative Research Analyst';
  it('needs the pitch for equity and economic, and the ranking for equity only', async () => {
    for (const role of [ANALYST_ROLE, 'Economic Research Analyst']) {
      const full = await validateApplication(form({ role }), opts);
      expect(full.ok && full.value.answers.sectorRanking).toHaveLength(role === ANALYST_ROLE ? SECTOR_LIST.length : 0);
      expect(full.ok && full.value.answers.pitchAbout).toBe(role === ANALYST_ROLE ? 'company' : 'sector12m');
      const blank = await validateApplication(form({ role, ...noRanks, pitch: '' }), opts);
      expect(!blank.ok && Object.keys(blank.errors).sort()).toEqual(role === ANALYST_ROLE ? ['pitch', 'rank'] : ['pitch']);
      const extra = form({ role, projectLink: 'nonsense' }); extra.append('projects', new File(['x'], 'a.exe'));
      expect((await validateApplication(extra, opts)).ok).toBe(true); // not asked, so ignored
    }
  });

  it('takes projects instead of the ranking and pitch for quant', async () => {
    const f = form({ role: QUANT, backtest: 'Walk-forward, with costs.', ...noRanks, pitch: null, projectLink: 'github.com/someone' });
    f.append('projects', new File(['print(1)'], 'back test (v2).py')); f.append('projects', new File(['{}'], 'n.ipynb'));
    const r = await validateApplication(f, opts);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.answers.sectorRanking).toEqual([]);
    expect(r.value.answers.projectLink).toBe('https://github.com/someone');
    expect(r.value.files.project1?.name).toBe('back test _v2_.py');
    expect(Object.keys(r.value.files).sort()).toEqual(['coverLetter', 'project1', 'project2', 'resume']);
    expect((await validateApplication(form({ role: QUANT, backtest: 'Walk-forward, with costs.', ...noRanks, pitch: null }), opts)).ok).toBe(true); // all optional
  });

  it('asks quant about backtesting instead of the outlook', async () => {
    const r = await validateApplication(form({ role: QUANT, ...noRanks, pitch: null, outlook: null, backtest: 'Walk-forward.' }), opts);
    expect(r.ok && r.value.answers.backtest).toBe('Walk-forward.');
    const blank = await validateApplication(form({ role: QUANT, ...noRanks, pitch: null, outlook: null }), opts);
    expect(!blank.ok && Object.keys(blank.errors)).toEqual(['backtest']);
    const econ = await validateApplication(form({ role: 'Economic Research Analyst', outlook: '' }), opts);
    expect(!econ.ok && Object.keys(econ.errors)).toEqual(['outlook']);
  });

  it('checks project files and links', async () => {
    const withFiles = async (...files: File[]) => {
      const f = form({ role: QUANT, backtest: 'Walk-forward, with costs.' }); files.forEach((x) => f.append('projects', x));
      const r = await validateApplication(f, opts); return r.ok ? undefined : r.errors.projects;
    };
    expect(await withFiles(new File(['x'], 'a.exe'))).toMatch(/accepted/);
    expect(await withFiles(new File([new Uint8Array(1_500_001)], 'a.zip'))).toMatch(/1\.5 MB/);
    expect(await withFiles(...[1, 2, 3, 4].map((n) => new File(['x'], `${n}.py`)))).toMatch(/up to 3/);
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'my github', 'nodots', 'https://a:b@x.com']) {
      const r = await validateApplication(form({ role: QUANT, backtest: 'Walk-forward, with costs.', projectLink: bad }), opts);
      expect(!r.ok && r.errors.projectLink, bad).toBeTruthy();
    }
  });

  it('accepts the old role names and links as the new roles', async () => {
    expect(roleOptions()).toEqual(ROLES);
    for (const [from, to] of Object.entries(RENAMED_ROLES)) {
      const r = await validateApplication(form({ role: from, backtest: 'x' }), opts);
      expect(r.ok && r.value.answers.role).toBe(to);
    }
    expect(roleFromSlug('economic-analyst', ROLES)).toBe('Economic Research Analyst');
    expect(roleFromSlug('quantitative-research-analyst', ROLES)).toBe('Quantitative Research Analyst');
    expect(roleFromSlug(null, ROLES)).toBeUndefined();
  });

  it('returns typed values so the form can re-render', async () => {
    const r = await validateApplication(form({ year: 'nonsense' }), opts);
    expect(!r.ok && r.values.fullName).toBe('Test Applicant');
    expect(!r.ok && r.values.rank1).toBe(SECTOR_LIST[2]);
  });
});

describe('confirmation email', () => {
  const c = { to: 'test@ualberta.ca', name: 'Test Applicant', id: 'ABC123XYZ', cohort: 'Winter 2027', role: ANALYST_ROLE, decisionsBy: 'Monday, January 4, 2027', updated: false, replyTo: 'uacms@ualberta.ca', siteUrl: 'https://uacms.ca' };
  it('is off until the key is set', async () => {
    const { sendConfirmation } = await import('../src/lib/applications/email');
    let called = false;
    const status = await sendConfirmation({}, c, (async () => { called = true; return new Response('{}'); }) as any);
    expect(status).toBe('not configured');
    expect(called).toBe(false);
  });
  it('sends through Resend with a reply-to and records the result', async () => {
    const { sendConfirmation } = await import('../src/lib/applications/email');
    let body: any, headers: any;
    const ok = await sendConfirmation({ apiKey: 're_test' }, c, (async (_u: string, init: RequestInit) => { body = JSON.parse(String(init.body)); headers = init.headers; return new Response('{"id":"1"}'); }) as any);
    expect(ok).toBe('sent');
    expect(body).toMatchObject({ to: ['test@ualberta.ca'], reply_to: 'uacms@ualberta.ca', from: 'UACMS Applications <applications@uacms.ca>' });
    expect(body.text).not.toContain('ABC123XYZ');
    expect(body.text).toContain('This email is your confirmation');
    expect(headers.Authorization).toBe('Bearer re_test');
    const failed = await sendConfirmation({ apiKey: 're_test' }, c, (async () => new Response('{"message":"domain not verified"}', { status: 403 })) as any);
    expect(failed).toBe('failed: HTTP 403 domain not verified');
  });
  it('sends through the Cloudflare binding first, with name and reply-to', async () => {
    const { sendConfirmation } = await import('../src/lib/applications/email');
    let sent: any;
    const binding = { send: async (m: any) => { sent = m; return { messageId: 'x' }; } };
    let resendCalled = false;
    const status = await sendConfirmation({ binding, apiKey: 're_test' }, c, (async () => { resendCalled = true; return new Response('{}'); }) as any);
    expect(status).toBe('sent');
    expect(resendCalled).toBe(false);
    expect(sent).toMatchObject({ to: 'test@ualberta.ca', from: { name: 'UACMS Applications', email: 'applications@uacms.ca' }, replyTo: 'uacms@ualberta.ca' });
    expect(sent.text).not.toContain('ABC123XYZ');
  });
  it('explains Cloudflare plan and setup errors in plain words', async () => {
    const { sendConfirmation } = await import('../src/lib/applications/email');
    const fail = (code: string) => ({ send: async () => { throw Object.assign(new Error('x'), { code }); } });
    expect(await sendConfirmation({ binding: fail('E_RECIPIENT_PLAN_RESTRICTED') }, c)).toMatch(/Workers Paid/);
    expect(await sendConfirmation({ binding: fail('E_SENDER_DOMAIN_NOT_AVAILABLE') }, c)).toMatch(/not onboarded/);
    expect(await sendConfirmation({ binding: fail('E_SOMETHING_NEW') }, c)).toBe('failed: E_SOMETHING_NEW');
  });
  it('names the role the applicant chose', async () => {
    const { confirmationMessage } = await import('../src/lib/applications/email');
    const program = confirmationMessage(c);
    expect(program.subject).toBe('UACMS Equity Research Analyst: application received');
    expect(program.text).toContain('applying for the Equity Research Analyst role at UACMS, Winter 2027');
    const econ = confirmationMessage({ ...c, role: 'Economic Research Analyst' });
    expect(econ.subject).toBe('UACMS Economic Research Analyst: application received');
    expect(econ.text).toContain('applying for the Economic Research Analyst role at UACMS, Winter 2027');
  });
  it('escapes names in the HTML version', async () => {
    const { confirmationMessage } = await import('../src/lib/applications/email');
    const m = confirmationMessage({ ...c, name: '<b>Eve</b> Example' });
    expect(m.html).not.toContain('<b>Eve</b>');
    expect(m.subject).not.toContain('ABC123XYZ');
    expect(m.html).not.toContain('ABC123XYZ');
  });
});

describe('programPhase', () => {
  const p = {
    cohort: 'Test', placeholder: false,
    opens: new Date('2027-01-05T15:00:00Z'), closes: new Date('2027-01-20T06:00:00Z'),
    decisionsBy: new Date('2027-01-25T00:00:00Z'), programStart: new Date('2027-02-01'), programEnd: new Date('2027-04-01'),
    hoursPerWeek: '4', intro: 'x', programSize: 'x', analystsPerSector: 'x', structureIntro: 'x', curriculum: [], criteria: [], faq: [],
    allowedEmailDomains: ['ualberta.ca'], retentionDays: 180,
  } as any;
  it('walks through each phase', () => {
    expect(programPhase(p, new Date('2027-01-05T14:59:00Z'))).toBe('upcoming');
    expect(programPhase(p, new Date('2027-01-05T15:00:00Z'))).toBe('open');
    expect(programPhase(p, new Date('2027-01-20T06:00:00Z'))).toBe('open');   // inclusive close
    expect(programPhase(p, new Date('2027-01-20T06:01:00Z'))).toBe('review');
    expect(programPhase(p, new Date('2027-01-25T23:00:00Z'))).toBe('review'); // still decision day in Edmonton
    expect(programPhase(p, new Date('2027-01-26T07:00:00Z'))).toBe('decided');
  });
  it('stays closed while details are placeholders, whatever the dates', () => {
    expect(programPhase({ ...p, placeholder: true }, new Date('2027-01-10T00:00:00Z'))).toBe('tba');
  });
  it('computes the purge date from decisions + retention', () => {
    expect(purgeAfter(p)).toBe('2027-07-24');
  });
  it('checks email domains exactly', () => {
    expect(isAllowedEmail('x@ualberta.ca', p)).toBe(true);
    expect(isAllowedEmail('x@mail.ualberta.ca', p)).toBe(false);
  });
});

describe('reviewer sessions', () => {
  const secret = 'test-secret';
  it('round-trips for an allowlisted login', async () => {
    const c = await createSession('thestewmaker177', secret);
    expect(await readSession(c, secret)).toBe('thestewmaker177');
  });
  it('rejects tampered, expired, wrong-key and non-reviewer sessions', async () => {
    const c = await createSession('thestewmaker177', secret);
    const [p, s] = c.split('.');
    const forged = btoa('someone-else|9999999999999').replace(/=+$/, '');
    expect(await readSession(`${forged}.${s}`, secret)).toBeNull();
    expect(await readSession(c, 'other-secret')).toBeNull();
    expect(await readSession(c, secret, Date.now() + 9 * 3_600_000)).toBeNull();
    expect(await readSession(await createSession('not-a-reviewer', secret), secret)).toBeNull();
    expect(await readSession(`${p}`, secret)).toBeNull();
  });
  it('binds delete tokens to the session and the action', async () => {
    const c1 = await createSession('thestewmaker177', secret);
    const c2 = await createSession('thestewmaker177', secret, Date.now() + 1000);
    expect(await actionToken(c1, 'delete:A', secret)).not.toBe(await actionToken(c2, 'delete:A', secret));
    expect(await actionToken(c1, 'delete:A', secret)).not.toBe(await actionToken(c1, 'delete:B', secret));
  });
});

describe('canonical address', () => {
  it('sends workers.dev to uacms.ca, keeping the path and query', async () => {
    const { canonicalRedirect } = await import('../src/lib/canonical');
    expect(canonicalRedirect(new URL('https://ercm-site.ngoosen.workers.dev/admin?x=1'))).toBe('https://uacms.ca/admin?x=1');
    expect(canonicalRedirect(new URL('https://ercm-site.ngoosen.workers.dev/oauth/admin'))).toBe('https://uacms.ca/oauth/admin');
  });
  it('leaves the real domain and local development alone', async () => {
    const { canonicalRedirect } = await import('../src/lib/canonical');
    expect(canonicalRedirect(new URL('https://uacms.ca/admin'))).toBeNull();
    expect(canonicalRedirect(new URL('http://127.0.0.1:8787/admin'))).toBeNull();
    expect(canonicalRedirect(new URL('http://localhost:4321/'))).toBeNull();
  });
  it('leaves preview builds of other branches reachable', async () => {
    const { canonicalRedirect } = await import('../src/lib/canonical');
    expect(canonicalRedirect(new URL('https://rebrand-g2-ercm-site.ngoosen.workers.dev/'))).toBeNull();
    expect(canonicalRedirect(new URL('https://3f2a91bc-ercm-site.ngoosen.workers.dev/research'))).toBeNull();
  });
});

describe('domain move', () => {
  it('sends ercm.ca and www addresses to uacms.ca, keeping the path and query', async () => {
    const { canonicalRedirect } = await import('../src/lib/canonical');
    expect(canonicalRedirect(new URL('https://ercm.ca/research?q=cnq'))).toBe('https://uacms.ca/research?q=cnq');
    expect(canonicalRedirect(new URL('https://www.ercm.ca/admin'))).toBe('https://uacms.ca/admin');
    expect(canonicalRedirect(new URL('https://www.uacms.ca/program'))).toBe('https://uacms.ca/program');
  });
});

describe('under construction switch', () => {
  it('is off unless set', async () => {
    const { siteSettingsSchema } = await import('../src/lib/settings');
    const s = siteSettingsSchema.parse({ aboutHeadline: 'x', aboutBody: 'y' });
    expect(s.maintenance).toBe(false);
    expect(s.maintenanceMessage).toBeUndefined();
  });
});

describe('research and placements switches', () => {
  it('are off unless set', async () => {
    const { siteSettingsSchema } = await import('../src/lib/settings');
    const s = siteSettingsSchema.parse({ aboutHeadline: 'x', aboutBody: 'y' });
    expect(s.showResearch).toBe(false);
    expect(s.showPlacements).toBe(false);
  });
  it('keep switched-off pages out of every menu', async () => {
    const { SECTIONS } = await import('../src/lib/nav');
    const { FEATURES } = await import('../src/lib/settings');
    const hrefs = SECTIONS.flatMap((s) => s.pages.map((p) => p.href));
    expect(hrefs.includes('/research/track-record')).toBe(FEATURES.research);
    expect(hrefs.includes('/about/outcomes')).toBe(FEATURES.placements);
  });
});
