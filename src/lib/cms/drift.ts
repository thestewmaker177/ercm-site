// Build-time guard: every CMS field must exist in the matching schema,
// and every schema field must be editable in the CMS, at every level
// (fields inside lists and objects too). If a developer changes one
// side and forgets the other, the build fails naming the field.
//
// Length limits need no check here: config.ts copies them from the
// schema into the CMS form automatically (see schemas.ts).

import { SCHEMAS, FILE_SCHEMAS, shapeOf, unwrap } from './schemas';
import { DECAP_COLLECTIONS, DECAP_FILE_COLLECTIONS } from './config';

type CmsField = { name: string; widget?: string; fields?: CmsField[]; field?: CmsField };

// `body` is the markdown body of the file, not a frontmatter field.
const IGNORE = new Set(['body']);

function compare(cmsFields: CmsField[], schema: unknown, path: string, problems: string[]) {
  const shape = shapeOf(schema as any);
  if (!shape) { problems.push(`${path}: schema is not an object.`); return; }
  const cmsNames = new Set(cmsFields.map((f) => f.name).filter((n) => !IGNORE.has(n)));
  for (const n of cmsNames) if (!(n in shape)) problems.push(`${path}: CMS field "${n}" is not in the schema.`);
  for (const n of Object.keys(shape)) if (!cmsNames.has(n)) problems.push(`${path}: schema field "${n}" is not editable in the CMS.`);

  for (const f of cmsFields) {
    const s = shape[f.name];
    if (!s) continue;
    const inner = unwrap(s as any);
    // A list of objects, or an object: recurse into its fields.
    if (f.fields && inner.def.type === 'array') compare(f.fields, inner.def.element, `${path}.${f.name}[]`, problems);
    else if (f.fields && inner.def.type === 'object') compare(f.fields, inner, `${path}.${f.name}`, problems);
  }
}

export function assertCmsMatchesSchemas(): void {
  const problems: string[] = [];
  for (const c of DECAP_COLLECTIONS) {
    if (!SCHEMAS[c.name]) { problems.push(`CMS collection "${c.name}" has no content schema.`); continue; }
    compare(c.fields as CmsField[], SCHEMAS[c.name], c.name, problems);
  }
  for (const name of Object.keys(SCHEMAS)) {
    if (!DECAP_COLLECTIONS.some((c) => c.name === name)) problems.push(`Schema "${name}" has no CMS collection.`);
  }
  for (const c of DECAP_FILE_COLLECTIONS) {
    for (const f of c.files) {
      const key = `${c.name}/${f.name}`;
      if (!FILE_SCHEMAS[key]) { problems.push(`CMS file "${key}" has no schema.`); continue; }
      compare(f.fields as CmsField[], FILE_SCHEMAS[key], key, problems);
    }
  }
  if (problems.length) {
    throw new Error(`CMS config and content schemas disagree:\n  - ${problems.join('\n  - ')}`);
  }
}
