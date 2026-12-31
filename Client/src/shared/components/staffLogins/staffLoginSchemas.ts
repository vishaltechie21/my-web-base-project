import { z } from 'zod';
import { validatePasswordLength } from '@shared/utils/inputSanitizers';
import * as r from '@shared/validation/rules';

const password = z.string().superRefine((value, ctx) => {
  const message = validatePasswordLength(value);
  if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
});

export const staffLoginSchema = (isNew: boolean) =>
  z.object({
    'staff-role': r.chosen('Choose a role'),
    'staff-name': r.required('Name', 120),
    'staff-phone': r.optionalMobile,
    ...(isNew ? { 'staff-email': r.email, 'staff-password': password } : {}),
  });

export const resetPasswordSchema = z.object({ 'staff-new-password': password });
