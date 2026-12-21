// What changes on the form with the chosen role. Used by the server
// (validation, reviewer pages) and by the form's script in the browser.
// These titles must match Site settings > Analyst Program > Other
// openings; a role with any other title gets the Equity version.

export const QUANT_ROLE = 'Quantitative Research Analyst';
export const ECON_ROLE = 'Economic Research Analyst';

/** Only Equity Research Analyst applicants rank the seven sectors. */
export const ranksSectors = (role: string) => role !== QUANT_ROLE && role !== ECON_ROLE;

/** Quant applicants share projects instead of a pitch, and are asked about backtesting instead of the market outlook. */
export const isQuant = (role: string) => role === QUANT_ROLE;

/** Is this written question asked for this role? */
export const asksFor = (role: string, key: string) =>
  key === 'backtest' ? isQuant(role) : key === 'pitch' || key === 'outlook' ? !isQuant(role) : true;

// Saved with each answer, so reviewers see the question that person was
// asked. 'sector' is the economic wording used for a few hours on Dec 21, 2026.
const PITCH = {
  company: 'Tell us about a company you have been watching. Why do you think it is a buy, hold, sell or short?',
  sector: 'Tell us about a sector you have been watching. Why do you think it is a buy, hold, sell or short?',
  sector12m: 'Tell us about a sector you have been watching. How do you think it will perform over the next 12 months?',
} as const;
export type PitchAbout = keyof typeof PITCH;
export const pitchAbout = (role: string): PitchAbout => (role === ECON_ROLE ? 'sector12m' : 'company');
export const pitchQuestion = (about: PitchAbout) => PITCH[about];

/** Project files (quant). */
export const PROJECTS = {
  max: 3,
  bytes: 1_500_000, // same per-file limit as the resume (a D1 row holds ~2 MB)
  extensions: ['pdf', 'docx', 'xlsx', 'csv', 'py', 'r', 'ipynb', 'zip'],
  names: 'PDF, Word, Excel, CSV, Python, R, Jupyter or ZIP',
} as const;
export const extensionOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
