// Unit tests for the Analyst Program: form validation, phase logic and
// reviewer sessions. Run: npm test
import { describe, it, expect } from 'vitest';


import { validateApplication, LIMITS } from '../src/lib/applications/validate';
import { createSession, readSession, actionToken } from '../src/lib/server/session';
import { programPhase, purgeAfter, isAllowedEmail } from '../src/lib/settings';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]); // "%PDF-1.7\n"

function form(overrides: Record<string, string | File | null> = {}) {
  const base: Record<string, string | File | null> = {
    fullName: 'Test Applicant', email: 'test@ualberta.ca', faculty: 'Science', year: '2nd year',
    why: 'Because I like reading annual reports.', pitch: 'Example Co., because its margins puzzle me.',
    experience: '', linkedin: '', commitment: 'yes', consent: 'yes', website: '',
    resume: new File([PDF], 'cv.pdf', { type: 'application/pdf' }),
  };
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...overrides })) if (v !== null) f.append(k, v as any);
  return f;
}
const opts = { allowedDomains: ['ualberta.ca'], requireResume: true };

describe('validateApplication', () => {
  it('accepts a complete application', async () => {
    const r = await validateApplication(form(), opts);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.value.resume?.bytes.length).toBe(PDF.length); expect(r.value.experience).toBeUndefined(); }
  });

  it('rejects non-university email domains, including look-alikes', async () => {
    for (const email of ['a@gmail.com', 'a@ualberta.ca.evil.com', 'a@notualberta.ca']) {
      const r = await validateApplication(form({ email }), opts);
      expect(r.ok, email).toBe(false);
      if (!r.ok) expect(r.errors.email).toMatch(/ualberta\.ca/);
    }
  });

  it('accepts subject-case emails and normalises them', async () => {
    const r = await validateApplication(form({ email: 'Test@UAlberta.ca' }), opts);
    expect(r.ok && r.value.email).toBe('test@ualberta.ca');
  });

  it('rejects files that are not PDFs even if named .pdf', async () => {
    const r = await validateApplication(form({ resume: new File([new Uint8Array([0x4d, 0x5a, 0, 0, 0])], 'cv.pdf') }), opts);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.resume).toMatch(/PDF/);
  });

  it('rejects oversized resumes and over-long answers', async () => {
    const big = new Uint8Array(LIMITS.resumeBytes + 1); big.set(PDF);
    const r = await validateApplication(form({ resume: new File([big], 'cv.pdf'), why: 'x'.repeat(LIMITS.why + 1) }), opts);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.errors.resume).toBeDefined(); expect(r.errors.why).toMatch(/2500/); }
  });

  it('requires consent, commitment and a resume', async () => {
    const r = await validateApplication(form({ consent: null, commitment: null, resume: null }), opts);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.errors.consent).toBeDefined(); expect(r.errors.commitment).toBeDefined(); expect(r.errors.resume).toBeDefined(); }
  });

  it('rejects anything with the hidden honeypot filled in', async () => {
    const r = await validateApplication(form({ website: 'http://spam.example' }), opts);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.form).toBeDefined();
  });

  it('only accepts real LinkedIn links', async () => {
    expect((await validateApplication(form({ linkedin: 'javascript:alert(1)' }), opts)).ok).toBe(false);
    expect((await validateApplication(form({ linkedin: 'https://www.linkedin.com/in/someone' }), opts)).ok).toBe(true);
  });

  it('returns the typed values so the form can be refilled after an error', async () => {
    const r = await validateApplication(form({ year: 'nonsense' }), opts);
    expect(!r.ok && r.values.fullName).toBe('Test Applicant');
  });
});

describe('programPhase', () => {
  const p = {
    cohort: 'Test', placeholder: false,
    opens: new Date('2027-01-05T15:00:00Z'), closes: new Date('2027-01-20T06:00:00Z'),
    decisionsBy: new Date('2027-01-25T00:00:00Z'), programStart: new Date('2027-02-01'), programEnd: new Date('2027-04-01'),
    hoursPerWeek: '4', intro: 'x', podSize: 'x', pods: 'x', curriculum: [], criteria: [], faq: [],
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
