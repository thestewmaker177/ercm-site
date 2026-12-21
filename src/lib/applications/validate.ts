// Validates an Analyst Program application. Pure function: no I/O, so
// it is unit-tested directly. The form page re-renders with these
// messages next to each field (works without JavaScript).
//
// The questions live here, once: the form, the reviewer pages and the
// CSV export all read ESSAYS, SCALE, HOURS and FILES from this file.
// Answers are stored as one JSON record, so changing a question later
// needs no database change.

import { isQuant, ranksSectors, asksFor, pitchAbout, pitchQuestion, PROJECTS, extensionOf, type PitchAbout } from './roles';

export const LIMITS = {
  short: 120,        // name, faculty, major, minor, position
  coursework: 1500,
  pitch: 2500,
  why: 2500,
  outlook: 2000,
  backtest: 2000,
  extra: 1500,
  link: 300,
  fileBytes: 1_500_000, // a D1 row holds up to ~2 MB; each file has its own row
} as const;

/** The first option in the form's Role dropdown. */
export const ANALYST_ROLE = 'Equity Research Analyst';

/**
 * Role names used until Dec 21, 2026, and what each is called now. Lets a
 * form page opened before the change still submit, keeps old
 * ?role= links working, and renames saved applications (store.ts).
 */
export const RENAMED_ROLES: Record<string, string> = {
  'Analyst Program': ANALYST_ROLE,
  'Quantitative Analyst': 'Quantitative Research Analyst',
  'Economic Analyst': 'Economic Research Analyst',
};

export const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year or later', 'Graduate student'] as const;
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** 1 to 5 self-rating, used for both experience questions. */
export const SCALE = [
  { value: 1, label: 'None' },
  { value: 2, label: 'Basic' },
  { value: 3, label: 'Moderate' },
  { value: 4, label: 'Strong' },
  { value: 5, label: 'Extensive' },
] as const;

/** Hours per week an applicant can commit. */
export const HOURS = { min: 1, max: 20, start: 5 } as const;

export const FILES = { resume: 'Resume', coverLetter: 'Cover letter' } as const;

/** Project files (quant only) are stored as project1, project2, project3. */
export type ProjectKind = 'project1' | 'project2' | 'project3';
export type FileKind = keyof typeof FILES | ProjectKind;

export interface Answers {
  role: string;                // "Equity Research Analyst" or one of the other openings
  faculty: string;
  major: string;
  minor?: string;
  year: string;
  graduation: string;          // e.g. "April 2028"
  position?: string;           // current position in UACMS
  sectorRanking: string[];     // every sector, ranked, first choice first (equity only; empty otherwise)
  modellingExperience: number; // 1-5
  marketsExperience: number;   // 1-5
  coursework: string;
  pitch?: string;              // not asked for quant
  pitchAbout?: PitchAbout;     // what the pitch question asked about; missing = company
  projectLink?: string;        // quant only, always http(s)
  why: string;
  outlook?: string;            // not asked for quant
  backtest?: string;           // quant only
  hours: number;
  extra?: string;
}

/** Written answers, in form order. asksFor() in roles.ts says which roles get each. */
export const ESSAYS: { key: 'coursework' | 'pitch' | 'why' | 'outlook' | 'backtest' | 'extra'; label: string; hint?: string; bare?: boolean /* no line under the question */; rows: number; required: boolean }[] = [
  { key: 'coursework', label: 'Please list your relevant coursework.', bare: true, rows: 4, required: true },
  { key: 'pitch', label: pitchQuestion('company'), hint: "We're looking at how you think, not whether you pick a winner.", rows: 7, required: true },
  { key: 'why', label: 'Why are you interested, and what will you contribute if admitted to UACMS?', rows: 7, required: true },
  { key: 'outlook', label: 'What is your broad perspective on market performance over the next 12 months?', rows: 6, required: true },
  { key: 'backtest', label: 'How do you backtest your models?', rows: 6, required: true },
  { key: 'extra', label: 'Is there anything else you would like us to know about you?', rows: 4, required: false },
];

export interface UploadedFile { name: string; bytes: Uint8Array }

export interface ApplicationInput {
  email: string;
  fullName: string;
  answers: Answers;
  files: Partial<Record<FileKind, UploadedFile>>;
}

type FieldName =
  | 'role' | 'email' | 'fullName' | 'faculty' | 'major' | 'minor' | 'year' | 'gradMonth' | 'gradYear' | 'position'
  | 'rank' | 'modellingExperience' | 'marketsExperience' | 'hours'
  | (typeof ESSAYS)[number]['key'] | keyof typeof FILES | 'projects' | 'projectLink' | 'consent' | 'form';
export type Errors = Partial<Record<FieldName, string>>;

export interface Validated { ok: true; value: ApplicationInput }
export interface Invalid { ok: false; errors: Errors; values: Record<string, string> }

const clean = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '');

/** Graduation years offered on the form: this year through seven years out. */
export function gradYears(now = new Date()): number[] {
  const y = now.getUTCFullYear();
  return Array.from({ length: 8 }, (_, i) => y + i);
}

const intIn = (s: string, min: number, max: number) => {
  const n = Number(s);
  return /^\d+$/.test(s) && n >= min && n <= max ? n : undefined;
};

async function readPdf(file: FormDataEntryValue | null, label: string): Promise<UploadedFile | string> {
  if (!file || typeof file === 'string' || file.size === 0) return `Attach your ${label.toLowerCase()} as a PDF.`;
  if (file.size > LIMITS.fileBytes) return `Your ${label.toLowerCase()} must be a PDF under 1.5 MB.`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPdf = bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  if (!isPdf) return `Your ${label.toLowerCase()} must be a PDF file.`;
  return { name: (file.name || `${label.toLowerCase().replace(/\s+/g, '-')}.pdf`).replace(/[^\w.\- ]+/g, '_').slice(0, 100), bytes };
}

/** Project files: up to 3, by extension and size. Nothing attached is fine. */
async function readProjects(entries: FormDataEntryValue[]): Promise<UploadedFile[] | string> {
  const files = entries.filter((f): f is File => typeof f !== 'string' && f.size > 0);
  if (files.length > PROJECTS.max) return `Attach up to ${PROJECTS.max} project files.`;
  for (const f of files) {
    if (!(PROJECTS.extensions as readonly string[]).includes(extensionOf(f.name))) return `"${f.name}" is not an accepted file type. Use ${PROJECTS.names}.`;
    if (f.size > PROJECTS.bytes) return `"${f.name}" is over 1.5 MB. Attach a smaller file or share a link instead.`;
  }
  return Promise.all(files.map(async (f) => {
    const ext = extensionOf(f.name);
    const base = f.name.slice(0, -(ext.length + 1)).replace(/[^\w.\- ]+/g, '_').slice(0, 90) || 'project';
    return { name: `${base}.${ext}`, bytes: new Uint8Array(await f.arrayBuffer()) };
  }));
}

/** A web address, with https:// added if it was left off. Undefined if it isn't one. */
function webLink(s: string): string | undefined {
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !u.username && !/\s/.test(s) ? u.href : undefined;
  } catch { return undefined; }
}

export async function validateApplication(
  form: FormData,
  opts: { allowedDomains: string[]; sectors: readonly string[]; roles: readonly string[]; now?: Date },
): Promise<Validated | Invalid> {
  const g = (k: string) => clean(form.get(k));
  const values: Record<string, string> = {};
  for (const k of ['role', 'email', 'fullName', 'faculty', 'major', 'minor', 'year', 'gradMonth', 'gradYear', 'position', 'modellingExperience', 'marketsExperience', 'hours', 'projectLink', ...ESSAYS.map((e) => e.key)]) {
    values[k] = g(k);
  }
  values.email = values.email.toLowerCase();
  values.role = RENAMED_ROLES[values.role] ?? values.role;
  opts.sectors.forEach((_, i) => (values[`rank${i + 1}`] = g(`rank${i + 1}`)));
  const errors: Errors = {};

  // Bots fill every field, including this one, which people never see.
  if (g('website')) errors.form = 'Your submission could not be accepted.';

  if (!opts.roles.includes(values.role)) errors.role = 'Choose the role you are applying for.';

  const quant = isQuant(values.role);

  const domain = values.email.split('@')[1] ?? '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = 'Enter a valid email address.';
  else if (!opts.allowedDomains.some((d) => domain === d.toLowerCase())) {
    errors.email = `Use your ${opts.allowedDomains.map((d) => `@${d}`).join(' or ')} email address.`;
  }

  const short = (k: 'fullName' | 'faculty' | 'major' | 'minor' | 'position', missing?: string) => {
    if (!values[k]) { if (missing) errors[k] = missing; }
    else if (values[k].length > LIMITS.short) errors[k] = `Keep it under ${LIMITS.short} characters.`;
  };
  short('fullName', 'Enter your full name.');
  short('faculty', 'Enter your faculty.');
  short('major', 'Enter your major.');
  short('minor');
  short('position');

  if (!(YEARS as readonly string[]).includes(values.year)) errors.year = 'Choose your current year.';

  const years = gradYears(opts.now);
  if (!(MONTHS as readonly string[]).includes(values.gradMonth)) errors.gradMonth = 'Choose your expected graduation month.';
  if (!intIn(values.gradYear, years[0], years.at(-1)!)) errors.gradYear = 'Choose your expected graduation year.';

  // Sector ranking (equity only): every sector exactly once.
  const ranks = ranksSectors(values.role);
  const ranking = !ranks ? [] : opts.sectors.map((_, i) => values[`rank${i + 1}`]);
  if (!ranks) { /* not asked */ }
  else if (ranking.some((r) => !r)) errors.rank = 'Rank every sector.';
  else if (ranking.some((r) => !opts.sectors.includes(r)) || new Set(ranking).size !== opts.sectors.length) {
    errors.rank = 'Use each sector once.';
  }

  const modelling = intIn(values.modellingExperience, 1, 5);
  if (!modelling) errors.modellingExperience = 'Choose a level from 1 to 5.';
  const markets = intIn(values.marketsExperience, 1, 5);
  if (!markets) errors.marketsExperience = 'Choose a level from 1 to 5.';
  const hours = intIn(values.hours, HOURS.min, HOURS.max);
  if (!hours) errors.hours = `Choose between ${HOURS.min} and ${HOURS.max} hours.`;

  for (const e of ESSAYS) {
    const v = values[e.key];
    const max = LIMITS[e.key];
    if (!v) { if (e.required && asksFor(values.role, e.key)) errors[e.key] = 'Please answer this question.'; }
    else if (v.length > max) errors[e.key] = `Keep it under ${max.toLocaleString()} characters (you have ${v.length.toLocaleString()}).`;
  }

  if (form.get('consent') !== 'yes') errors.consent = 'Please confirm you have read how your application is handled.';

  const files: ApplicationInput['files'] = {};
  for (const kind of Object.keys(FILES) as (keyof typeof FILES)[]) {
    const r = await readPdf(form.get(kind), FILES[kind]);
    if (typeof r === 'string') errors[kind] = r;
    else files[kind] = r;
  }

  let projectLink: string | undefined;
  if (quant) {
    const projects = await readProjects(form.getAll('projects'));
    if (typeof projects === 'string') errors.projects = projects;
    else projects.forEach((f, i) => { files[`project${i + 1}` as ProjectKind] = f; });
    if (values.projectLink) {
      projectLink = webLink(values.projectLink);
      if (!projectLink) errors.projectLink = 'Enter a full web address, e.g. https://github.com/yourname.';
      else if (projectLink.length > LIMITS.link) errors.projectLink = `Keep it under ${LIMITS.link} characters.`;
    }
  }

  if (Object.keys(errors).length) return { ok: false, errors, values };
  return {
    ok: true,
    value: {
      email: values.email,
      fullName: values.fullName,
      answers: {
        role: values.role,
        faculty: values.faculty,
        major: values.major,
        minor: values.minor || undefined,
        year: values.year,
        graduation: `${values.gradMonth} ${values.gradYear}`,
        position: values.position || undefined,
        sectorRanking: ranking,
        modellingExperience: modelling!,
        marketsExperience: markets!,
        coursework: values.coursework,
        pitch: values.pitch || undefined,
        pitchAbout: values.pitch ? pitchAbout(values.role) : undefined,
        projectLink,
        why: values.why,
        outlook: values.outlook || undefined,
        backtest: quant ? values.backtest : undefined,
        hours: hours!,
        extra: values.extra || undefined,
      },
      files,
    },
  };
}
