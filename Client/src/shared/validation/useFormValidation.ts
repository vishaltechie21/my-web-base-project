import { useState } from 'react';
import { toast } from 'react-toastify';
import type { z } from 'zod';

export type FieldErrors = Record<string, string>;

/** The first message for each field. */
export function errorsOf(schema: z.ZodTypeAny, values: unknown): FieldErrors {
  const result = schema.safeParse(values);
  const errors: FieldErrors = {};
  if (result.success) return errors;
  for (const problem of result.error.issues) errors[problem.path.join('.')] ??= problem.message;
  return errors;
}

/**
 * Validation for one form. Key the schema by each field's `htmlFor` id and hand
 * `errors` to `<Form errors>`; every `FormField` then shows its own message.
 *
 * Nothing is reported until the first submit. After that the messages follow
 * what is typed, so a corrected field clears at once.
 */
export function useFormValidation(
  schema: z.ZodTypeAny,
  values: Record<string, unknown>,
  /** False while a form that stays mounted is closed, so it reopens clean. */
  isOpen = true
) {
  const [attempted, setAttempted] = useState(false);
  if (attempted && !isOpen) setAttempted(false);
  const errors = attempted ? errorsOf(schema, values) : {};

  /** True when the form may be saved. */
  const validate = (): boolean => {
    setAttempted(true);
    const first = Object.values(errorsOf(schema, values))[0];
    if (first) toast.error(first, { toastId: 'form-invalid' });
    return !first;
  };

  return { errors, validate, reset: () => setAttempted(false) };
}
