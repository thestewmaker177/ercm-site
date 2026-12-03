// Build-time guard: every CMS field must exist in the matching content
// schema, and every schema field must be editable in the CMS. If a
// developer changes one side and forgets the other, the build fails
// with a message naming the field, instead of the CMS silently writing
// data the site ignores (or the site requiring data the CMS can't enter).
//
// Length limits need no check here: config.ts copies them from the
// schema into the CMS form automatically (see schemas.ts).

import { SCHEMAS, FILE_LIST_SCHEMAS } from './schemas';
import { DECAP_COLLECTIONS, DECAP_FILE_COLLECTIONS } from './config';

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
  // List fields inside single-file collections (e.g. the market calendar).
  for (const c of DECAP_FILE_COLLECTIONS) {
    for (const f of c.files) {
      for (const list of f.fields) {
        const schema = FILE_LIST_SCHEMAS[`${c.name}/${list.name}`];
        if (!schema) { problems.push(`${c.name}/${list.name}: no schema for list items.`); continue; }
        const cms = new Set(list.fields.map((x: { name: string }) => x.name));
        const site = new Set(Object.keys(schema.shape));
        for (const n of cms) if (!site.has(n)) problems.push(`${c.name}/${list.name}: CMS field "${n}" is not in the schema.`);
        for (const n of site) if (!cms.has(n)) problems.push(`${c.name}/${list.name}: schema field "${n}" is not editable in the CMS.`);
      }
    }
  }
  if (problems.length) {
    throw new Error(`CMS config and content schemas disagree:\n  - ${problems.join('\n  - ')}`);
  }
}
