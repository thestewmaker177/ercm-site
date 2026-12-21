// ─────────────────────────────────────────────────────────────
// DECAP CMS CONFIG, built in code (not a hand-written config.yml) so
// it reads the repo name from site.config.mjs and the dropdown
// values from taxonomy.ts. src/pages/admin.astro hands it to Decap.
//
// Field names must match src/content.config.ts. src/lib/cms/drift.ts
// checks that at build time and fails the build if they diverge.
// ─────────────────────────────────────────────────────────────

import { SITE } from '../../../site.config.mjs';
import {
  CALLS, CURRENCIES, EVENT_TYPES, EXCHANGES,
  INDICATOR_STATUS, INDICATOR_ACCESS, MEMBER_STATUS, ROBUSTNESS_VERDICTS, SECTORS,
} from '../taxonomy';
import { rulesForField, shapeOf, unwrap, SCHEMAS, FILE_SCHEMAS } from './schemas';

// Pinned Decap release + its Subresource Integrity hash. The browser
// refuses to run the script if the CDN copy differs by a single byte.
// To upgrade: change both, hash computed from the npm tarball's
// dist/decap-cms.js (see README).
export const DECAP_VERSION = '3.18.0';
export const DECAP_SRI = 'sha384-Vu0vdYOBhK+2KywHCtNZ9sCqpzkwx358AT6pCSg8om/clLoDzpWYF41jrtEk/WMM';

type Field = Record<string, unknown> & { name: string };

// ── Field helpers: keep the collection definitions readable ──
const str = (name: string, label: string, x: object = {}): Field => ({ name, label, widget: 'string', ...x });
const text = (name: string, label: string, x: object = {}): Field => ({ name, label, widget: 'text', ...x });
const md = (name: string, label: string, x: object = {}): Field => ({
  name, label, widget: 'markdown', modes: ['rich_text', 'raw'], ...x,
});
const num = (name: string, label: string, x: object = {}): Field => ({ name, label, widget: 'number', value_type: 'float', ...x });
const int = (name: string, label: string, x: object = {}): Field => ({ name, label, widget: 'number', value_type: 'int', ...x });
const bool = (name: string, label: string, x: object = {}): Field => ({ name, label, widget: 'boolean', default: false, ...x });
const select = (name: string, label: string, options: readonly string[], x: object = {}): Field => ({
  name, label, widget: 'select', options: [...options], ...x,
});
const dateOnly = (name: string, label: string, x: object = {}): Field => ({
  name, label, widget: 'datetime',
  format: 'YYYY-MM-DD', date_format: 'YYYY-MM-DD', time_format: false, picker_utc: true,
  // No pre-filled date: the picker's "today" is UTC, which is already
  // tomorrow on an Edmonton evening and would put a Jan 31 report in Feb.
  default: '', ...x,
});
const dateTime = (name: string, label: string, x: object = {}): Field => ({
  name, label, widget: 'datetime', format: 'YYYY-MM-DDTHH:mm:ssZ', picker_utc: false, ...x,
});
const team = (name: string, label: string, x: object = {}): Field => ({
  name, label, widget: 'relation', collection: 'team',
  search_fields: ['name'], value_field: '{{slug}}', display_fields: ['name'],
  multiple: true, ...x,
});
const opt = { required: false };

const placeholder = bool('placeholder', 'Example content', {
  hint: 'Tick ONLY for illustrative content. The page shows a visible "Placeholder" banner.',
});
const draft = bool('draft', 'Draft', { hint: 'Saved to the repo but not shown on the site.' });

// ── Collections ──────────────────────────────────────────────
export const DECAP_COLLECTIONS = [
  {
    name: 'reports',
    label: 'Reports',
    label_singular: 'Report',
    description: 'Equity research reports. The web address is set from the publication month and ticker on first save, and never changes.',
    folder: 'src/content/reports',
    create: true,
    extension: 'md',
    format: 'frontmatter',
    slug: '{{year}}-{{month}}-{{ticker}}',
    identifier_field: 'title',
    summary: '{{ticker}} · {{call}} · {{date}} · {{title}}',
    sortable_fields: ['date', 'ticker', 'title'],
    fields: [
      str('title', 'Report title'),
      str('company', 'Company name'),
      str('ticker', 'Ticker', { pattern: ['^[A-Z0-9.-]{1,10}$', 'Uppercase, no exchange suffix, e.g. CNQ'] }),
      select('exchange', 'Exchange', EXCHANGES),
      select('sector', 'Sector', SECTORS),
      select('call', 'Call', CALLS),
      select('currency', 'Price currency', CURRENCIES, { default: 'CAD' }),
      num('priceAtPublication', 'Price at publication', { min: 0, step: 0.01, hint: 'Closing price on the publication date.' }),
      num('target', 'Target price', { min: 0, step: 0.01 }),
      int('horizonMonths', 'Horizon (months)', { default: 12, min: 1, max: 60 }),
      dateOnly('date', 'Publication date', { hint: 'Sets the yyyy-mm in the web address when first saved.' }),
      team('authors', 'Author(s)', { min: 1 }),
      text('thesisLine', 'One-sentence thesis', { hint: 'Shown on the tear sheet and archive. Max 300 characters.' }),
      md('thesis', 'Thesis'),
      md('business', 'Business'),
      md('drivers', 'Drivers'),
      md('valuation', 'Valuation'),
      md('risks', 'Risks'),
      md('wrongIf', 'What would prove this wrong'),
      bool('authorHoldsPosition', 'An author holds a position in this company'),
      bool('clubHoldsPosition', 'UACMS holds a position in this company'),
      { name: 'pdf', label: 'PDF version (optional)', widget: 'file', ...opt },
      dateOnly('closedOn', 'Call closed on', { ...opt, hint: 'TRACK RECORD. Leave blank while the call is open. Fill in once, at the horizon end or when the target is reached.' }),
      num('closePrice', 'Price at close', { ...opt, step: 0.01, hint: 'Closing price on the "closed on" date.' }),
      text('closeNote', 'Closing note', { ...opt, hint: 'One or two sentences on how the call played out.' }),
      draft,
      placeholder,
    ],
  },
  {
    name: 'coverage',
    label: 'Coverage',
    label_singular: 'Covered name',
    description: 'Every company UACMS covers. Status (Initiating / Active), call and target come from published reports automatically.',
    folder: 'src/content/coverage',
    create: true,
    extension: 'yml',
    format: 'yml',
    slug: '{{ticker}}',
    identifier_field: 'ticker',
    summary: '{{ticker}} · {{company}}',
    sortable_fields: ['ticker', 'company', 'added'],
    fields: [
      str('ticker', 'Ticker', { pattern: ['^[A-Z0-9.-]{1,10}$', 'Uppercase, no exchange suffix, e.g. CNQ'] }),
      str('company', 'Company name'),
      select('exchange', 'Exchange', EXCHANGES),
      select('sector', 'Sector', SECTORS),
      str('usSymbol', 'US listing symbol', { ...opt, pattern: ['^[A-Z0-9.-]{1,10}$', 'Uppercase, e.g. CNI'], hint: 'Only for Canadian names also listed in the US (CNR is CNI in New York). Used for earnings dates.' }),
      team('analysts', 'Analyst(s)', opt),
      dateOnly('added', 'Added to coverage'),
      dateOnly('nextEarnings', 'Next earnings date (manual)', { ...opt, hint: 'Only needed for names with no US listing (e.g. TOU, ATD). Overrides the automatic date. A past date is ignored.' }),
      str('resultsUrl', 'Quarterly results page', { ...opt, pattern: ['^https://', 'Use the full address, starting with https://'], hint: 'The investor relations page where the company posts its earnings releases. Linked from the calendar after each earnings date.' }),
      bool('dropped', 'Coverage dropped', { hint: 'Tick to keep the name in the table, marked Dropped.' }),
      placeholder,
    ],
  },
  {
    name: 'notes',
    label: 'Weekly notes',
    label_singular: 'Weekly note',
    folder: 'src/content/notes',
    create: true,
    extension: 'md',
    format: 'frontmatter',
    slug: '{{year}}-{{month}}-{{day}}',
    identifier_field: 'title',
    summary: '{{date}} · {{title}}',
    sortable_fields: ['date', 'title'],
    fields: [
      str('title', 'Title'),
      dateOnly('date', 'Date', { hint: 'Sets the web address (yyyy-mm-dd) when first saved.' }),
      text('summary', 'Summary', { hint: 'Two sentences at most. Shown in the notes index.' }),
      team('authors', 'Author(s)', { min: 1 }),
      md('body', 'Note', {
        hint: 'Keep the four headings. Aim for 300 to 600 words.',
        default: '## What moved\n\n\n## What we are watching\n\n\n## Regime check\n\nWhere the dashboard regime reading sits this week, and whether we agree with it.\n\n## Coverage notes\n\nAnything that changed for a name we cover. Leave out if nothing did.\n',
      }),
      draft,
      placeholder,
    ],
  },
  {
    name: 'indicators',
    label: 'Quant Lab indicators',
    label_singular: 'Indicator',
    folder: 'src/content/indicators',
    create: true,
    extension: 'md',
    format: 'frontmatter',
    slug: '{{slug}}',
    identifier_field: 'name',
    summary: '{{name}} · {{status}}',
    fields: [
      str('name', 'Indicator name'),
      text('summary', 'One-line summary', { hint: 'Shown on the card. Max 200 characters.' }),
      select('status', 'Status', INDICATOR_STATUS, { default: 'In development' }),
      md('measures', 'What it measures'),
      md('intuition', 'Intuition'),
      md('logic', 'Logic in plain English', { hint: 'Explain it without code first.' }),
      {
        name: 'parameters', label: 'Parameters', label_singular: 'Parameter', widget: 'list', ...opt,
        fields: [str('name', 'Name'), str('default', 'Default value'), str('description', 'What it does')],
      },
      str('version', 'Version', { ...opt, hint: 'e.g. v1.2. Robustness results below refer to this version.' }),
      select('access', 'Script access on TradingView', INDICATOR_ACCESS, { default: 'Open source' }),
      str('tradingviewUrl', 'TradingView script page URL', opt),
      str('scriptUrl', 'Source code URL', { ...opt, hint: 'e.g. a GitHub link. Leave blank for protected or invite-only scripts.' }),
      { name: 'chartImage', label: 'Chart screenshot', widget: 'image', ...opt, hint: 'TradingView can\u2019t embed community scripts, so upload a screenshot of the indicator on a chart.' },
      str('chartCaption', 'Chart caption', { ...opt, hint: 'Symbol, timeframe and date of the screenshot, e.g. "CNQ daily, Dec 2026".' }),
      select('verdict', 'Robustness verdict', ROBUSTNESS_VERDICTS, { default: 'Not yet tested', hint: 'Per the rules on the methodology page.' }),
      dateOnly('testedOn', 'Robustness test date', opt),
      md('robustness', 'Robustness results', { ...opt, hint: 'Paste the summary from the pipeline report: score, each gate (pass/fail) and the results by asset class. Use ---: under number columns to right-align them.' }),
      dateOnly('date', 'Publication date', opt),
      team('authors', 'Author(s)', { min: 1 }),
      draft,
      placeholder,
    ],
  },
  {
    name: 'events',
    label: 'Events',
    label_singular: 'Event',
    folder: 'src/content/events',
    create: true,
    extension: 'md',
    format: 'frontmatter',
    slug: '{{year}}-{{month}}-{{day}}-{{slug}}',
    identifier_field: 'title',
    summary: '{{date}} · {{title}}',
    sortable_fields: ['date', 'title'],
    fields: [
      str('title', 'Event title'),
      dateTime('date', 'Starts', { hint: 'Your local time (Edmonton).' }),
      dateTime('endDate', 'Ends', opt),
      select('type', 'Type', EVENT_TYPES),
      str('location', 'Location'),
      text('summary', 'Summary', { hint: 'Max 300 characters.' }),
      str('registrationUrl', 'Registration link', opt),
      md('body', 'Details', opt),
      draft,
      placeholder,
    ],
  },
  {
    name: 'partners',
    label: 'Partners',
    label_singular: 'Partner',
    description: 'Organisations UACMS works with. Shown on Connect > Partners and, later, the home page.',
    folder: 'src/content/partners',
    create: true,
    extension: 'yml',
    format: 'yml',
    slug: '{{slug}}',
    identifier_field: 'name',
    summary: '{{name}} · {{type}}',
    sortable_fields: ['name', 'order'],
    fields: [
      str('name', 'Name'),
      select('type', 'Type', ['Sponsor', 'Industry partner', 'Campus partner']),
      str('url', 'Website', opt),
      { name: 'logo', label: 'Logo', widget: 'image', ...opt, hint: 'SVG or PNG on a transparent or white background.' },
      text('description', 'One line on the partnership', opt),
      dateOnly('since', 'Partner since', opt),
      bool('active', 'Active partner', { default: true, hint: 'Untick to keep the record but hide it from the site.' }),
      int('order', 'Sort order', { default: 100, hint: 'Lower numbers appear first.' }),
      placeholder,
    ],
  },
  {
    name: 'placements',
    label: 'Where our analysts go',
    label_singular: 'Placement',
    description: "Where analysts went after the program. Shown only while Site settings > \"Show 'Where our analysts go'\" is on.",
    folder: 'src/content/placements',
    create: true,
    extension: 'yml',
    format: 'yml',
    slug: '{{year}}-{{slug}}',
    identifier_field: 'firm',
    summary: '{{year}} · {{firm}} · {{role}}',
    sortable_fields: ['year', 'firm'],
    fields: [
      str('firm', 'Firm'),
      str('role', 'Role', { hint: 'e.g. Summer Analyst, Investment Banking' }),
      int('year', 'Year', { hint: 'The year the role starts, e.g. 2027.' }),
      str('cohort', 'Program cohort', { ...opt, hint: 'e.g. Winter 2027' }),
      { name: 'logo', label: 'Firm logo', widget: 'image', ...opt, hint: 'Optional. SVG or PNG on a transparent or white background. Without one, the firm name is shown.' },
      str('analystName', 'Analyst name', opt),
      bool('showName', 'Show the name publicly', { hint: 'Only tick with the analyst\'s permission.' }),
      str('link', 'Link', { ...opt, hint: 'Optional: the firm\'s website or a news post.' }),
    ],
  },
  {
    name: 'team',
    label: 'Team',
    label_singular: 'Team member',
    description: 'Current members and alumni. Create a person here before naming them as an author.',
    folder: 'src/content/team',
    create: true,
    extension: 'md',
    format: 'frontmatter',
    slug: '{{slug}}',
    identifier_field: 'name',
    summary: '{{name}} · {{ercmRole}} · {{status}}',
    sortable_fields: ['name', 'order'],
    fields: [
      str('name', 'Name'),
      str('ercmRole', 'Role at UACMS', { hint: 'e.g. President or Analyst. "President" places the person at the top of the program structure on the People page.' }),
      select('sector', 'Sector (analysts only)', SECTORS, { ...opt, hint: 'The one sector this analyst covers. Leave blank for presidents and other members.' }),
      select('status', 'Status', MEMBER_STATUS, { default: 'Current' }),
      str('term', 'Term', { hint: 'e.g. 2026-27' }),
      str('faculty', 'Faculty / program', opt),
      str('currentRole', 'Role held now (alumni)', { ...opt, hint: 'Shown on the Outcomes page, e.g. Analyst, Firm Name.' }),
      str('linkedin', 'LinkedIn URL', opt),
      { name: 'photo', label: 'Photo', widget: 'image', ...opt },
      int('order', 'Sort order', { default: 100, hint: 'Lower numbers appear first.' }),
      md('body', 'Short bio', opt),
      placeholder,
    ],
  },
];

// ── Single-file collections ──────────────────────────────────
export const DECAP_FILE_COLLECTIONS = [
  {
    name: 'calendar',
    label: 'Market calendar',
    description: 'Fixed-date events for the catalysts strip: Fed (FOMC) and Bank of Canada decisions. Past dates drop off automatically. Top up once a year.',
    files: [
      {
        name: 'events',
        label: 'Central bank and fixed-date events',
        file: 'src/data/market-calendar.yml',
        format: 'yml',
        fields: [
          {
            name: 'events', label: 'Events', label_singular: 'Event', widget: 'list',
            summary: '{{fields.date}} · {{fields.label}}',
            fields: [
              dateOnly('date', 'Date'),
              select('kind', 'Type', ['fomc', 'boc', 'other']),
              str('label', 'Label', { hint: 'e.g. FOMC rate decision' }),
              str('time', 'Time', { ...opt, hint: 'e.g. 14:00 ET' }),
            ],
          },
        ],
      },
    ],
  },
];

DECAP_FILE_COLLECTIONS.push({
  name: 'quant',
  label: 'Quant Lab methodology',
  description: 'The methodology page every indicator links to.',
  files: [
    {
      name: 'methodology',
      label: 'Methodology page',
      file: 'src/content/pages/methodology.md',
      format: 'frontmatter',
      fields: [
        str('title', 'Title'),
        text('summary', 'Summary', { hint: 'One or two sentences under the title.' }),
        dateOnly('updated', 'Last updated', { hint: 'Change this whenever the method changes.' }),
        bool('placeholder', 'Draft', { hint: 'While ticked, the page shows a "draft" banner.' }),
        md('body', 'Page'),
      ],
    },
  ],
});

DECAP_FILE_COLLECTIONS.push({
  name: 'settings',
  label: 'Site settings',
  description: 'Analyst Program details and dates, contact details and the About text.',
  files: [
    {
      name: 'program',
      label: 'Analyst Program',
      file: 'src/data/program.yml',
      format: 'yml',
      fields: [
        str('cohort', 'Cohort name', { hint: 'e.g. Winter 2027' }),
        bool('placeholder', 'Details not final yet', { hint: 'While ticked, the page shows a "to be confirmed" banner and applications stay CLOSED regardless of the dates.' }),
        dateTime('opens', 'Applications open', { hint: 'Edmonton time.' }),
        dateTime('closes', 'Applications close', { hint: 'Edmonton time. Must be after the opening.' }),
        dateOnly('decisionsBy', 'Decisions by'),
        dateOnly('programStart', 'Program starts'),
        dateOnly('programEnd', 'Program ends'),
        str('hoursPerWeek', 'Time commitment', { hint: 'e.g. about 4 hours' }),
        text('intro', 'One-paragraph introduction'),
        text('recruitingNote', 'Recruiting schedule note', { ...opt, hint: 'Shown on the program and apply pages, e.g. when applications open each year.' }),
        str('programSize', 'Program size', { hint: 'Total analysts, e.g. 8 to 10 analysts. The seven sectors are set in the site code and shared with Coverage.' }),
        str('analystsPerSector', 'Analysts per sector', { hint: 'e.g. 1 or 2 analysts' }),
        text('structureIntro', 'How the program is structured'),
        { name: 'curriculum', label: 'Curriculum', label_singular: 'Stage', widget: 'list', summary: '{{fields.when}} · {{fields.title}}',
          fields: [str('when', 'When', { hint: 'e.g. Weeks 1-2' }), str('title', 'Title'), text('description', 'Description')] },
        { name: 'criteria', label: 'Selection criteria', label_singular: 'Criterion', widget: 'list', field: str('criterion', 'Criterion') },
        { name: 'faq', label: 'FAQ', label_singular: 'Question', widget: 'list', summary: '{{fields.question}}',
          fields: [str('question', 'Question'), text('answer', 'Answer')] },
        { name: 'otherRoles', label: 'Other openings', label_singular: 'Role', widget: 'list', required: false, summary: '{{fields.title}}',
          hint: 'Roles recruited through the same application form. Each one appears in the "Role" dropdown on the form and under "Other openings" on the program page. Applicants who choose one of these skip the sector ranking.',
          fields: [str('title', 'Role title', { hint: 'e.g. Quantitative Research Analyst. The Quantitative and Economic titles also set which questions the form asks, so ask before renaming them.' }), int('openings', 'Number of openings', { default: 1 }), text('description', 'Description'), text('lookingFor', 'What we look for (optional)', opt)] } as Field,
        { name: 'allowedEmailDomains', label: 'Allowed email domains', widget: 'list', field: str('domain', 'Domain'), hint: 'Applicants must use an email at one of these, e.g. ualberta.ca.' },
        int('retentionDays', 'Keep applications for (days after decisions)', { default: 180, hint: 'Applications are deleted automatically after this.' }),
      ],
    },
    {
      name: 'site',
      label: 'Website status, contact, About and ticker tape',
      file: 'src/data/site.yml',
      format: 'yml',
      fields: [
        bool('maintenance', 'Close the website (under construction)', { hint: 'While ticked, every public page shows an "under construction" notice instead of its content, about 2 minutes after you publish. This admin page and the application reviewer pages keep working. Untick and publish to reopen.' }),
        bool('showResearch', 'Show published research', { hint: 'Off: the research pages, the home page and the menus say "Our research reports are coming soon." and no report page can be opened. On: every published report shows as normal. Live about 2 minutes after you publish.' }),
        bool('showPlacements', "Show 'Where our analysts go'", { hint: 'Off: the section, its page (Our Team > Outcomes) and its menu link are hidden. On: shows the entries in the "Where our analysts go" collection. Live about 2 minutes after you publish.' }),
        text('maintenanceMessage', 'Under construction message (optional)', { ...opt, hint: 'Shown on the notice. Leave blank for: "The UACMS website is being updated and will be back soon."' }),
        { name: 'contacts', label: 'Contact people', label_singular: 'Person', widget: 'list', required: false, summary: '{{fields.name}} · {{fields.email}}',
          hint: 'Shown on the Contact page, the Sponsor panel and the privacy page, in this order. The first person is the reply-to address on applicant confirmation emails.',
          fields: [str('name', 'Name'), str('role', 'Role (optional)', { ...opt, hint: 'e.g. President' }), str('email', 'Email')] } as Field,
        str('instagram', 'Instagram URL', opt),
        str('linkedin', 'LinkedIn URL', opt),
        str('aboutHeadline', 'About: headline'),
        text('aboutBody', 'About: text', { hint: 'Leave a blank line between paragraphs.' }),
        bool('aboutPlaceholder', 'About text is a draft', { hint: 'While ticked, the About page shows a "draft" banner.' }),
        { name: 'tickerTape', label: 'Home page ticker tape', label_singular: 'Symbol', widget: 'list', summary: '{{fields.symbol}}',
          hint: 'Scrolls in this order. Symbols use TradingView format: TSX:CNQ, NYSE:JPM, NASDAQ:NVDA. If a symbol shows a red "!" on the site, TradingView does not license it for embedding; remove it.',
          fields: [
            str('symbol', 'Symbol', { pattern: ['^[A-Z_]+:[A-Z0-9._!]+$', 'Use EXCHANGE:SYMBOL in capitals, e.g. TSX:CNQ'] }),
            str('title', 'Display name (optional)', { ...opt, hint: 'Leave blank to show the ticker. Use for indices and FX, e.g. S&P/TSX.' }),
          ] } as Field,
      ],
    },
  ],
});

// ── Schema-derived validation ────────────────────────────────
// Every length limit in src/content.config.ts becomes a rule on the
// matching form field, so the CMS refuses to save anything the build
// would reject. One invalid file otherwise blocks EVERY later publish.
function applyRules(fields: Field[], schema: unknown) {
  const shape = shapeOf(schema as any);
  if (!shape) return;
  for (const f of fields) {
    const raw = shape[f.name];
    if (!raw) continue;
    const r = rulesForField(raw as any);
    if (r.pattern && !f.pattern) f.pattern = r.pattern;
    if (r.min !== undefined && f.min === undefined) f.min = r.min;
    if (r.max !== undefined && f.max === undefined) f.max = r.max;
    const inner = unwrap(raw as any);
    if (Array.isArray(f.fields) && inner.def.type === 'array') applyRules(f.fields as Field[], inner.def.element);
    else if (Array.isArray(f.fields) && inner.def.type === 'object') applyRules(f.fields as Field[], inner);
  }
}
for (const c of DECAP_COLLECTIONS) applyRules(c.fields as Field[], SCHEMAS[c.name]);
for (const c of DECAP_FILE_COLLECTIONS) for (const f of c.files) applyRules(f.fields as Field[], FILE_SCHEMAS[`${c.name}/${f.name}`]);

// ── Full config handed to Decap ──────────────────────────────
export const CMS_CONFIG = {
  load_config_file: false,
  backend: {
    name: 'github',
    repo: `${SITE.repo.owner}/${SITE.repo.name}`,
    branch: SITE.repo.branch,
    // base_url is set in the browser to the current origin (admin.astro),
    // so login works on workers.dev now and on the custom domain later.
    auth_endpoint: 'oauth',
    auth_scope: 'public_repo',
    commit_messages: {
      create: 'content({{collection}}): create {{slug}}',
      update: 'content({{collection}}): update {{slug}}',
      delete: 'content({{collection}}): delete {{slug}}',
      uploadMedia: 'media: upload {{path}}',
      deleteMedia: 'media: delete {{path}}',
    },
  },
  site_url: SITE.url,
  display_url: SITE.url,
  publish_mode: 'simple',
  media_folder: 'public/uploads',
  public_folder: '/uploads',
  slug: { encoding: 'ascii', clean_accents: true, sanitize_replacement: '-' },
  collections: [...DECAP_COLLECTIONS, ...DECAP_FILE_COLLECTIONS],
};
