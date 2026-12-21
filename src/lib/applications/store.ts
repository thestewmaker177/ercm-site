// Analyst Program applications in Cloudflare D1.
// Tables are created on first use (no migration step to run).
//
//   applications_v3    one row per applicant per role per cohort (the same
//                      person can apply for several roles); the answers
//                      are one JSON record, so changing a question needs
//                      no database change. Rows from applications_v2 (one
//                      per applicant per cohort, before the role dropdown)
//                      are moved here automatically as Equity Research Analyst.
//                      Rows saved under the old role names are renamed.
//   application_files  resume, cover letter and project files, one row each, so listing
//                      applications never loads PDFs and no row passes
//                      D1's ~2 MB limit
//
// Every application carries a purge_after date; the scheduled job deletes
// it (and its files) after that date. The tables used by the first form
// (applications, resumes) are still purged by date if they exist.

import { ANALYST_ROLE, RENAMED_ROLES, type ApplicationInput, type Answers, type FileKind } from './validate';

export interface ApplicationRow {
  id: string;
  cohort: string;
  email: string;
  full_name: string;
  role?: string;              // applications_v3 only; answersOf() always has it
  answers: string;            // JSON, see answersOf()
  submitted_at: string;
  updated_at: string;
  purge_after: string;
  confirmation: string | null; // "sent", "failed: ...", "not configured", or null (pending)
  file_kinds?: string | null; // comma list, from listApplications only
}

export interface FileMeta { kind: FileKind; name: string; size: number }

export function answersOf(row: ApplicationRow): Answers {
  const x = JSON.parse(row.answers) as Answers & { groupRanking?: string[] };
  // Applications saved before the Dec 2026 switch to sectors stored the
  // ranking as groupRanking.
  x.sectorRanking ??= x.groupRanking ?? [];
  delete x.groupRanking;
  // Applications saved before the role dropdown were all for the analyst role.
  x.role ??= ANALYST_ROLE;
  x.role = RENAMED_ROLES[x.role] ?? x.role;
  return x;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS applications_v2 (
    id TEXT PRIMARY KEY,
    cohort TEXT NOT NULL,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    answers TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    purge_after TEXT NOT NULL,
    confirmation TEXT,
    UNIQUE (cohort, email)
  )`,
  `CREATE TABLE IF NOT EXISTS applications_v3 (
    id TEXT PRIMARY KEY,
    cohort TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL,
    full_name TEXT NOT NULL,
    answers TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    purge_after TEXT NOT NULL,
    confirmation TEXT,
    UNIQUE (cohort, email, role)
  )`,
  // Move any applications_v2 rows across (same IDs, so their files stay
  // linked). Same batch, so a row is never lost between the two tables.
  `INSERT OR IGNORE INTO applications_v3 (id, cohort, email, role, full_name, answers, submitted_at, updated_at, purge_after, confirmation)
   SELECT id, cohort, email, COALESCE(json_extract(answers, '$.role'), 'Analyst Program'), full_name, answers, submitted_at, updated_at, purge_after, confirmation
   FROM applications_v2`,
  `DELETE FROM applications_v2`,
  // Rename roles on saved applications, so resubmitting under the new name
  // still replaces the earlier application instead of adding a second one.
  ...Object.entries(RENAMED_ROLES).map(([from, to]) =>
    `UPDATE OR IGNORE applications_v3 SET role = '${to}', answers = json_set(answers, '$.role', '${to}') WHERE role = '${from}'`),
  `CREATE TABLE IF NOT EXISTS application_files (
    application_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    content BLOB NOT NULL,
    PRIMARY KEY (application_id, kind)
  )`,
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
 * same role and cohort REPLACES the first (and keeps its reference), so applicants
 * can fix a mistake before the deadline.
 */
export async function saveApplication(db: D1Database, cohort: string, a: ApplicationInput, purgeAfter: string): Promise<{ id: string; replaced: boolean }> {
  await ensureSchema(db);
  const now = new Date().toISOString();
  const role = a.answers.role;
  const existing = await db.prepare('SELECT id FROM applications_v3 WHERE cohort = ? AND email = ? AND role = ?').bind(cohort, a.email, role).first<{ id: string }>();
  const id = existing?.id ?? newId();

  const stmts = [
    db.prepare(
      `INSERT INTO applications_v3 (id, cohort, email, role, full_name, answers, submitted_at, updated_at, purge_after, confirmation)
       VALUES (?1, ?2, ?3, ?8, ?4, ?5, ?6, ?6, ?7, NULL)
       ON CONFLICT (cohort, email, role) DO UPDATE SET
         full_name = excluded.full_name, answers = excluded.answers,
         updated_at = excluded.updated_at, purge_after = excluded.purge_after, confirmation = NULL`,
    ).bind(id, cohort, a.email, a.fullName, JSON.stringify(a.answers), now, purgeAfter, role),
  ];
  // A resubmission replaces the whole set of project files, not just some.
  stmts.push(db.prepare("DELETE FROM application_files WHERE application_id = ? AND kind LIKE 'project%'").bind(id));
  for (const [kind, f] of Object.entries(a.files)) {
    stmts.push(db.prepare(
      `INSERT INTO application_files (application_id, kind, name, size, content) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (application_id, kind) DO UPDATE SET name = excluded.name, size = excluded.size, content = excluded.content`,
    ).bind(id, kind, f.name, f.bytes.length, f.bytes));
  }
  await db.batch(stmts);
  return { id, replaced: !!existing };
}

/** Record what happened to the confirmation email. */
export async function setConfirmation(db: D1Database, id: string, status: string): Promise<void> {
  await db.prepare('UPDATE applications_v3 SET confirmation = ? WHERE id = ?').bind(status.slice(0, 200), id).run();
}

export async function listApplications(db: D1Database, cohort?: string): Promise<ApplicationRow[]> {
  await ensureSchema(db);
  const sql = `SELECT a.*, (SELECT group_concat(kind) FROM application_files f WHERE f.application_id = a.id) AS file_kinds
               FROM applications_v3 a ${cohort ? 'WHERE a.cohort = ?' : ''} ORDER BY a.submitted_at DESC`;
  const q = cohort ? db.prepare(sql).bind(cohort) : db.prepare(sql);
  return (await q.all<ApplicationRow>()).results;
}

export async function cohorts(db: D1Database): Promise<{ cohort: string; n: number }[]> {
  await ensureSchema(db);
  return (await db.prepare('SELECT cohort, COUNT(*) AS n FROM applications_v3 GROUP BY cohort ORDER BY MAX(submitted_at) DESC').all<{ cohort: string; n: number }>()).results;
}

export async function getApplication(db: D1Database, id: string): Promise<ApplicationRow | null> {
  await ensureSchema(db);
  return db.prepare('SELECT * FROM applications_v3 WHERE id = ?').bind(id).first<ApplicationRow>();
}

export async function listFiles(db: D1Database, id: string): Promise<FileMeta[]> {
  await ensureSchema(db);
  return (await db.prepare('SELECT kind, name, size FROM application_files WHERE application_id = ? ORDER BY CASE kind WHEN \'resume\' THEN \'0\' WHEN \'coverLetter\' THEN \'1\' ELSE kind END').bind(id).all<FileMeta>()).results;
}

export async function getFile(db: D1Database, id: string, kind: FileKind): Promise<{ name: string; content: ArrayBuffer } | null> {
  await ensureSchema(db);
  const row = await db.prepare('SELECT name, content FROM application_files WHERE application_id = ? AND kind = ?').bind(id, kind).first<{ name: string; content: ArrayBuffer | number[] }>();
  if (!row) return null;
  return { name: row.name, content: row.content instanceof ArrayBuffer ? row.content : new Uint8Array(row.content).buffer };
}

export async function deleteApplication(db: D1Database, id: string): Promise<void> {
  await ensureSchema(db);
  await db.batch([
    db.prepare('DELETE FROM application_files WHERE application_id = ?').bind(id),
    db.prepare('DELETE FROM applications_v3 WHERE id = ?').bind(id),
  ]);
}

/** Retention: remove applications past their purge date, and old rate-limit entries. */
export async function purgeExpired(db: D1Database, today: string): Promise<number> {
  await ensureSchema(db);
  const expired = (await db.prepare('SELECT id FROM applications_v3 WHERE purge_after < ?').bind(today).all<{ id: string }>()).results;
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM application_files WHERE application_id IN (SELECT id FROM applications_v3 WHERE purge_after < ?)').bind(today),
    db.prepare('DELETE FROM applications_v3 WHERE purge_after < ?').bind(today),
    db.prepare('DELETE FROM submit_log WHERE at < ?').bind(dayAgo),
  ]);
  // Tables from the first version of the form, if this database has them.
  const legacy = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('applications', 'resumes')").all<{ name: string }>();
  if (legacy.results.length === 2) {
    await db.batch([
      db.prepare('DELETE FROM resumes WHERE application_id IN (SELECT id FROM applications WHERE purge_after < ?)').bind(today),
      db.prepare('DELETE FROM applications WHERE purge_after < ?').bind(today),
    ]);
  }
  return expired.length;
}

// ── Rate limit: at most 60 submissions per hour per (hashed) IP ──
export const RATE_LIMIT = 60;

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
