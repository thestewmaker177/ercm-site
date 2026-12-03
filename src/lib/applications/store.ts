// Analyst Program applications in Cloudflare D1.
// Tables are created on first use (no migration step to run). Resumes
// live in their own table so listing applications never loads PDFs.
// Every application carries a purge_after date; the scheduled job
// deletes it (and its resume) after that date.

import type { ApplicationInput } from './validate';

export interface ApplicationRow {
  id: string;
  cohort: string;
  email: string;
  full_name: string;
  faculty: string;
  year: string;
  why: string;
  pitch: string;
  experience: string | null;
  linkedin: string | null;
  resume_name: string | null;
  resume_size: number | null;
  submitted_at: string;
  updated_at: string;
  purge_after: string;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    cohort TEXT NOT NULL,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    faculty TEXT NOT NULL,
    year TEXT NOT NULL,
    why TEXT NOT NULL,
    pitch TEXT NOT NULL,
    experience TEXT,
    linkedin TEXT,
    resume_name TEXT,
    resume_size INTEGER,
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    purge_after TEXT NOT NULL,
    UNIQUE (cohort, email)
  )`,
  `CREATE TABLE IF NOT EXISTS resumes (application_id TEXT PRIMARY KEY, content BLOB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS submit_log (ip_hash TEXT NOT NULL, at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS submit_log_ip ON submit_log (ip_hash, at)`,
];

let ready: Promise<unknown> | null = null;
export function ensureSchema(db: D1Database) {
  ready ??= db.batch(SCHEMA.map((s) => db.prepare(s))).catch((e) => { ready = null; throw e; });
  return ready;
}

/** Short, unguessable reference applicants can quote. */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(b, (x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');
}

/**
 * Save an application. A second submission from the same email for the
 * same cohort REPLACES the first (and keeps its reference), so applicants
 * can fix a mistake before the deadline.
 */
export async function saveApplication(db: D1Database, cohort: string, a: ApplicationInput, purgeAfter: string): Promise<{ id: string; replaced: boolean }> {
  await ensureSchema(db);
  const now = new Date().toISOString();
  const existing = await db.prepare('SELECT id FROM applications WHERE cohort = ? AND email = ?').bind(cohort, a.email).first<{ id: string }>();
  const id = existing?.id ?? newId();

  const stmts = [
    db.prepare(
      `INSERT INTO applications (id, cohort, email, full_name, faculty, year, why, pitch, experience, linkedin, resume_name, resume_size, submitted_at, updated_at, purge_after)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13, ?14)
       ON CONFLICT (cohort, email) DO UPDATE SET
         full_name = excluded.full_name, faculty = excluded.faculty, year = excluded.year,
         why = excluded.why, pitch = excluded.pitch, experience = excluded.experience, linkedin = excluded.linkedin,
         resume_name = COALESCE(excluded.resume_name, applications.resume_name),
         resume_size = COALESCE(excluded.resume_size, applications.resume_size),
         updated_at = excluded.updated_at, purge_after = excluded.purge_after`,
    ).bind(id, cohort, a.email, a.fullName, a.faculty, a.year, a.why, a.pitch, a.experience ?? null, a.linkedin ?? null,
      a.resume?.name ?? null, a.resume?.bytes.length ?? null, now, purgeAfter),
  ];
  if (a.resume) {
    stmts.push(db.prepare('INSERT INTO resumes (application_id, content) VALUES (?, ?) ON CONFLICT (application_id) DO UPDATE SET content = excluded.content').bind(id, a.resume.bytes));
  }
  await db.batch(stmts);
  return { id, replaced: !!existing };
}

export async function listApplications(db: D1Database, cohort?: string): Promise<ApplicationRow[]> {
  await ensureSchema(db);
  const q = cohort
    ? db.prepare('SELECT * FROM applications WHERE cohort = ? ORDER BY submitted_at DESC').bind(cohort)
    : db.prepare('SELECT * FROM applications ORDER BY submitted_at DESC');
  return (await q.all<ApplicationRow>()).results;
}

export async function cohorts(db: D1Database): Promise<{ cohort: string; n: number }[]> {
  await ensureSchema(db);
  return (await db.prepare('SELECT cohort, COUNT(*) AS n FROM applications GROUP BY cohort ORDER BY MAX(submitted_at) DESC').all<{ cohort: string; n: number }>()).results;
}

export async function getApplication(db: D1Database, id: string): Promise<ApplicationRow | null> {
  await ensureSchema(db);
  return db.prepare('SELECT * FROM applications WHERE id = ?').bind(id).first<ApplicationRow>();
}

export async function getResume(db: D1Database, id: string): Promise<ArrayBuffer | null> {
  await ensureSchema(db);
  const row = await db.prepare('SELECT content FROM resumes WHERE application_id = ?').bind(id).first<{ content: ArrayBuffer | number[] }>();
  if (!row) return null;
  return row.content instanceof ArrayBuffer ? row.content : new Uint8Array(row.content).buffer;
}

export async function deleteApplication(db: D1Database, id: string): Promise<void> {
  await ensureSchema(db);
  await db.batch([
    db.prepare('DELETE FROM resumes WHERE application_id = ?').bind(id),
    db.prepare('DELETE FROM applications WHERE id = ?').bind(id),
  ]);
}

/** Retention: remove applications past their purge date, and old rate-limit entries. */
export async function purgeExpired(db: D1Database, today: string): Promise<number> {
  await ensureSchema(db);
  const expired = (await db.prepare('SELECT id FROM applications WHERE purge_after < ?').bind(today).all<{ id: string }>()).results;
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM resumes WHERE application_id IN (SELECT id FROM applications WHERE purge_after < ?)').bind(today),
    db.prepare('DELETE FROM applications WHERE purge_after < ?').bind(today),
    db.prepare('DELETE FROM submit_log WHERE at < ?').bind(dayAgo),
  ]);
  return expired.length;
}

// ── Rate limit: at most 5 submissions per hour per (hashed) IP ──
export const RATE_LIMIT = 5;

export async function hashIp(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function allowSubmission(db: D1Database, ipHash: string): Promise<boolean> {
  await ensureSchema(db);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const row = await db.prepare('SELECT COUNT(*) AS n FROM submit_log WHERE ip_hash = ? AND at > ?').bind(ipHash, hourAgo).first<{ n: number }>();
  if ((row?.n ?? 0) >= RATE_LIMIT) return false;
  await db.prepare('INSERT INTO submit_log (ip_hash, at) VALUES (?, ?)').bind(ipHash, new Date().toISOString()).run();
  return true;
}
