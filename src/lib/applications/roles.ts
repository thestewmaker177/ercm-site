// What changes on the form with the chosen role. Used by the server
// (validation, reviewer pages) and by the form's script in the browser.
// These titles must match Site settings > Analyst Program > Other
// openings; a role with any other title gets the Equity version.

export const QUANT_ROLE = 'Quantitative Research Analyst';
export const ECON_ROLE = 'Economic Research Analyst';

/** Quant applicants skip the sector ranking and share projects instead of a pitch. */
export const isQuant = (role: string) => role === QUANT_ROLE;

export type PitchAbout = 'company' | 'sector';
export const pitchAbout = (role: string): PitchAbout => (role === ECON_ROLE ? 'sector' : 'company');
export const pitchQuestion = (about: PitchAbout) =>
  `Tell us about a ${about} you have been watching. Why do you think it is a buy, hold, sell or short?`;

/** Project files (quant). */
export const PROJECTS = {
  max: 3,
  bytes: 1_500_000, // same per-file limit as the resume (a D1 row holds ~2 MB)
  extensions: ['pdf', 'docx', 'xlsx', 'csv', 'py', 'r', 'ipynb', 'zip'],
  names: 'PDF, Word, Excel, CSV, Python, R, Jupyter or ZIP',
} as const;
export const extensionOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
