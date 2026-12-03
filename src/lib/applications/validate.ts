// Validates an Analyst Program application. Pure function: no I/O, so
// it is unit-tested directly. The form page re-renders with these
// messages next to each field (works without JavaScript).

export const LIMITS = {
  fullName: 120,
  faculty: 120,
  why: 2500,
  pitch: 2000,
  experience: 2000,
  linkedin: 200,
  resumeBytes: 1_500_000, // a D1 row holds up to ~2 MB
} as const;

export const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year or later', 'Graduate student'] as const;

export interface ApplicationInput {
  fullName: string;
  email: string;
  faculty: string;
  year: string;
  why: string;
  pitch: string;
  experience?: string;
  linkedin?: string;
  resume?: { name: string; bytes: Uint8Array };
}

export type Errors = Partial<Record<keyof ApplicationInput | 'consent' | 'commitment' | 'form', string>>;

export interface Validated { ok: true; value: ApplicationInput }
export interface Invalid { ok: false; errors: Errors; values: Record<string, string> }

const clean = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '');

export async function validateApplication(
  form: FormData,
  opts: { allowedDomains: string[]; requireResume: boolean },
): Promise<Validated | Invalid> {
  const values = {
    fullName: clean(form.get('fullName')),
    email: clean(form.get('email')).toLowerCase(),
    faculty: clean(form.get('faculty')),
    year: clean(form.get('year')),
    why: clean(form.get('why')),
    pitch: clean(form.get('pitch')),
    experience: clean(form.get('experience')),
    linkedin: clean(form.get('linkedin')),
  };
  const errors: Errors = {};

  // Bots fill every field, including this one, which people never see.
  if (clean(form.get('website'))) errors.form = 'Your submission could not be accepted.';

  if (!values.fullName) errors.fullName = 'Enter your name.';
  else if (values.fullName.length > LIMITS.fullName) errors.fullName = `Keep it under ${LIMITS.fullName} characters.`;

  const domain = values.email.split('@')[1] ?? '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = 'Enter a valid email address.';
  else if (!opts.allowedDomains.some((d) => domain === d.toLowerCase())) {
    errors.email = `Use your ${opts.allowedDomains.map((d) => `@${d}`).join(' or ')} email address.`;
  }

  if (!values.faculty) errors.faculty = 'Enter your faculty or program.';
  else if (values.faculty.length > LIMITS.faculty) errors.faculty = `Keep it under ${LIMITS.faculty} characters.`;

  if (!(YEARS as readonly string[]).includes(values.year)) errors.year = 'Choose your year of study.';

  if (!values.why) errors.why = 'Tell us why you want to join.';
  else if (values.why.length > LIMITS.why) errors.why = `Keep it under ${LIMITS.why} characters (you have ${values.why.length}).`;

  if (!values.pitch) errors.pitch = 'Name a company and tell us why.';
  else if (values.pitch.length > LIMITS.pitch) errors.pitch = `Keep it under ${LIMITS.pitch} characters (you have ${values.pitch.length}).`;

  if (values.experience.length > LIMITS.experience) errors.experience = `Keep it under ${LIMITS.experience} characters.`;

  if (values.linkedin && !/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/.+/i.test(values.linkedin)) {
    errors.linkedin = 'Use a full LinkedIn profile link starting with https://';
  } else if (values.linkedin.length > LIMITS.linkedin) errors.linkedin = 'That link is too long.';

  if (form.get('commitment') !== 'yes') errors.commitment = 'Please confirm you can commit the time.';
  if (form.get('consent') !== 'yes') errors.consent = 'Please confirm you have read how your application is handled.';

  let resume: ApplicationInput['resume'];
  const file = form.get('resume');
  if (file && typeof file !== 'string' && file.size > 0) {
    if (file.size > LIMITS.resumeBytes) errors.resume = 'Your resume must be a PDF under 1.5 MB.';
    else {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const isPdf = bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
      if (!isPdf) errors.resume = 'Your resume must be a PDF file.';
      else resume = { name: (file.name || 'resume.pdf').replace(/[^\w.\- ]+/g, '_').slice(0, 100), bytes };
    }
  } else if (opts.requireResume) {
    errors.resume = 'Attach your resume as a PDF.';
  }

  if (Object.keys(errors).length) return { ok: false, errors, values };
  return {
    ok: true,
    value: {
      ...values,
      experience: values.experience || undefined,
      linkedin: values.linkedin || undefined,
      resume,
    },
  };
}
