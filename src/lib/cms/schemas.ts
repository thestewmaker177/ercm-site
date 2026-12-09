// Maps each CMS collection (and each single-file collection) to the
// schema the site validates it with, and reads validation rules out of
// a schema so the CMS form can enforce them.
import { z } from 'astro/zod';
import {
  reportSchema, teamSchema, coverageSchema, indicatorSchema, noteSchema, eventSchema,
  calendarEventSchema, partnerSchema, pageSchema, placementSchema,
} from '../../content.config';
import { programSchema, siteSettingsSchema } from '../settings';

type AnyZod = { def: Record<string, any>; shape?: Record<string, AnyZod>; minLength?: number | null; maxLength?: number | null; minValue?: number | null; maxValue?: number | null };

/** Folder collections: one schema per entry file. */
export const SCHEMAS: Record<string, AnyZod> = {
  reports: reportSchema as any,
  team: teamSchema as any,
  coverage: coverageSchema as any,
  indicators: indicatorSchema as any,
  notes: noteSchema as any,
  events: eventSchema as any,
  partners: partnerSchema as any,
  placements: placementSchema as any,
};

/** Single-file collections: `${collection}/${file}` -> schema of the whole file. */
export const FILE_SCHEMAS: Record<string, AnyZod> = {
  'calendar/events': z.object({ events: z.array(calendarEventSchema) }) as any,
  'settings/program': programSchema as any,
  'settings/site': siteSettingsSchema as any,
  'quant/methodology': pageSchema as any,
};

/** Strip optional/default/preprocess/refine wrappers to reach the real type. */
export function unwrap(t: AnyZod): AnyZod {
  for (let i = 0; i < 12; i++) {
    const d = t.def;
    if (d.type === 'optional' || d.type === 'default' || d.type === 'nullable' || d.type === 'prefault') t = d.innerType;
    else if (d.type === 'pipe') t = d.in.def.type === 'transform' ? d.out : d.in;
    else break;
  }
  return t;
}

/** The object shape of a schema (after unwrapping), or undefined. */
export function shapeOf(t: AnyZod): Record<string, AnyZod> | undefined {
  const u = unwrap(t);
  return u.def.type === 'object' ? (u.def.shape as Record<string, AnyZod>) : undefined;
}

export interface Rules { pattern?: [string, string]; min?: number; max?: number }

/** The form-level rules implied by one schema field. */
export function rulesForField(raw: AnyZod | undefined): Rules {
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
    const real = (v?: number | null) => typeof v === 'number' && Math.abs(v) < Number.MAX_SAFE_INTEGER;
    const r: Rules = {};
    if (real(t.minValue)) r.min = t.minValue!;
    if (real(t.maxValue)) r.max = t.maxValue!;
    return r;
  }
  return {};
}

/** Back-compat helper for folder collections. */
export function rulesFor(collection: string, field: string): Rules {
  return rulesForField(shapeOf(SCHEMAS[collection])?.[field]);
}
