import { useContext } from 'react';
import { FormErrorsContext } from './form-errors';

/** The form's message for one control, where the control is not in a `FormField`. */
export function FieldError({ id }: { id: string }) {
  const message = useContext(FormErrorsContext)[id];
  if (!message) return null;
  return (
    <p className="mt-0.5 text-[11px] font-medium text-error" role="alert">
      {message}
    </p>
  );
}

export default FieldError;
