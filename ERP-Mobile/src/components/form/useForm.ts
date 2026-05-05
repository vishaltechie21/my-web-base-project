import { useState, useMemo } from "react";
import { validators, ValidatorName } from "./validators";

/* ================= TYPES ================= */

type FieldSchema = {
  initialValue?: string;
  rules?: ValidatorName[];
};

export type FormSchema = Record<string, FieldSchema>;

type Errors = Record<string, string | undefined>;
type Values = Record<string, string>;

/* ================= HOOK ================= */

export function useForm(schema: FormSchema) {
  /* ---------- INITIAL VALUES ---------- */

  const initialValues: Values = {};
  const initialErrors: Errors = {};

  Object.keys(schema).forEach((field) => {
    initialValues[field] = schema[field].initialValue ?? "";
    initialErrors[field] = undefined;
  });

  const [values, setValues] = useState<Values>(initialValues);
  const [errors, setErrors] = useState<Errors>(initialErrors);

  /* ================= FIELD VALIDATION ================= */

  const validateField = (field: string, value: string) => {
    const rules = schema[field]?.rules || [];

    for (let rule of rules) {
      const result = validators[rule](value);

      if (result?.error) {
        setErrors((prev) => ({
          ...prev,
          [field]: result.error,
        }));
        return false;
      }
    }

    setErrors((prev) => ({
      ...prev,
      [field]: undefined,
    }));

    return true;
  };

  /* ================= HANDLE CHANGE ================= */

  const handleChange = (field: string, value: string) => {
    setValues((prev) => ({
      ...prev,
      [field]: value,
    }));

    validateField(field, value);
  };

  /* ================= VALIDATE ALL (ON SUBMIT) ================= */

  const validateAll = () => {
    let valid = true;

    Object.keys(schema).forEach((field) => {
      const value = values[field];
      const isFieldValid = validateField(field, value);
      if (!isFieldValid) valid = false;
    });

    return valid;
  };

  /* ================= FORM VALID STATE ================= */

  const isValid = useMemo(() => {
    return Object.values(errors).every((e) => e === undefined);
  }, [errors]);

  /* ================= RESET FORM ================= */

  const resetForm = () => {
    setValues(initialValues);
    setErrors(initialErrors);
  };

  /* ================= RETURN ================= */

  return {
    values,
    errors,
    handleChange,
    validateAll,
    resetForm,
    isValid,
    setValues, // optional (API prefill etc.)
  };
}
