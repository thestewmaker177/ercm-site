// Maps each CMS collection to its content schema, and reads validation
// rules out of a schema so the CMS can enforce them in the form.
import {
  reportSchema, teamSchema, coverageSchema, indicatorSchema, noteSchema, eventSchema, calendarEventSchema,
} from '../../content.config';

type AnyZod = { def: Record<string, any>; minLength?: number | null; maxLength?: number | null; minValue?: number | null; maxValue?: number | null };

export const SCHEMAS: Record<string, { shape: Record<string, AnyZod> }> = {
  reports: reportSchema as any,
  team: teamSchema as any,
  coverage: coverageSchema as any,
  indicators: indicatorSchema as any,
  notes: noteSchema as any,
  events: eventSchema as any,
};

/** Schemas for list items inside single-file CMS collections. */
export const FILE_LIST_SCHEMAS: Record<string, { shape: Record<string, AnyZod> }> = {
  'calendar/events': calendarEventSchema as any,
};

/** Strip optional/default/preprocess wrappers to reach the real type. */
export function unwrap(t: AnyZod): AnyZod {
  for (let i = 0; i < 10; i++) {
    const d = t.def;
    if (d.type === 'optional' || d.type === 'default' || d.type === 'nullable' || d.type === 'prefault') t = d.innerType;
    else if (d.type === 'pipe') t = d.in.def.type === 'transform' ? d.out : d.in;
    else break;
  }
  return t;
}

export interface Rules {
  pattern?: [string, string];
  min?: number;
  max?: number;
}

/** The form-level rules implied by one schema field. */
export function rulesFor(collection: string, field: string): Rules {
  const raw = SCHEMAS[collection]?.shape[field];
  if (!raw) return {};
  const t = unwrap(raw);
  if (t.def.type === 'string') {
    const min = t.minLength ?? 0;
    const max = t.maxLength ?? null;
    if (min <= 1 && max === null) return {}; // "required" already covers min 1
    const msg =
      max !== null && min > 1 ? `Between ${min} and ${max} characters`
      : max !== null ? `At most ${max} characters`
      : `At least ${min} characters`;
    return { pattern: [`^[\\s\\S]{${min},${max ?? ''}}$`, msg] };
  }
  if (t.def.type === 'number') {
    const r: Rules = {};
    // .int() implies +/- MAX_SAFE_INTEGER bounds; those aren't real limits.
    const real = (v?: number | null) => typeof v === 'number' && Math.abs(v) < Number.MAX_SAFE_INTEGER;
    if (real(t.minValue)) r.min = t.minValue!;
    if (real(t.maxValue)) r.max = t.maxValue!;
    return r;
  }
  return {};
}
