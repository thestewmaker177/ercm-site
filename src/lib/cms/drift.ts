// Build-time guard: every CMS field must exist in the matching content
// schema, and every schema field must be editable in the CMS. If a
// developer changes one side and forgets the other, the build fails
// with a message naming the field, instead of the CMS silently writing
// data the site ignores (or the site requiring data the CMS can't enter).

import {
  reportSchema, teamSchema, coverageSchema, indicatorSchema, noteSchema, eventSchema,
} from '../../content.config';
import { DECAP_COLLECTIONS } from './config';

const SCHEMAS: Record<string, { shape: Record<string, unknown> }> = {
  reports: reportSchema,
  team: teamSchema,
  coverage: coverageSchema,
  indicators: indicatorSchema,
  notes: noteSchema,
  events: eventSchema,
};

// `body` is the markdown body of the file, not a frontmatter field.
const IGNORE = new Set(['body']);

export function assertCmsMatchesSchemas(): void {
  const problems: string[] = [];
  for (const c of DECAP_COLLECTIONS) {
    const schema = SCHEMAS[c.name];
    if (!schema) {
      problems.push(`CMS collection "${c.name}" has no content schema.`);
      continue;
    }
    const cms = new Set(c.fields.map((f) => f.name).filter((n) => !IGNORE.has(n)));
    const site = new Set(Object.keys(schema.shape));
    for (const n of cms) if (!site.has(n)) problems.push(`${c.name}: CMS field "${n}" is not in the schema.`);
    for (const n of site) if (!cms.has(n)) problems.push(`${c.name}: schema field "${n}" is not editable in the CMS.`);
  }
  for (const name of Object.keys(SCHEMAS)) {
    if (!DECAP_COLLECTIONS.some((c) => c.name === name)) problems.push(`Schema "${name}" has no CMS collection.`);
  }
  if (problems.length) {
    throw new Error(`CMS config and content schemas disagree:\n  - ${problems.join('\n  - ')}`);
  }
}
