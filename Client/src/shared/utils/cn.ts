/**
 * Join class names, dropping anything falsy.
 *
 * Deliberately tiny and dependency-free: the project has neither `clsx` nor
 * `tailwind-merge`, and this is all the shared components need. It does NOT
 * de-duplicate conflicting Tailwind utilities, so when a component takes a
 * `className` from its caller, put that LAST — later classes win in the
 * generated stylesheet only when they are also later in source order, so the
 * override a caller passes has to come after the defaults.
 */
export type ClassValue = string | number | false | null | undefined;

export function cn(...values: ClassValue[]): string {
  let out = '';
  for (const value of values) {
    if (!value && value !== 0) continue;
    const part = String(value).trim();
    if (!part) continue;
    out = out ? `${out} ${part}` : part;
  }
  return out;
}

export default cn;
