export const normalizePhone = (phone?: string | null): string => {
  if (!phone) return '';
  return String(phone).replace(/\D/g, '');
};

export const buildPhoneVariants = (phone?: string | null): string[] => {
  const digits = normalizePhone(phone);
  if (!digits) return [];

  const base = digits.length > 10 ? digits.slice(-10) : digits;
  const variants = new Set<string>();
  variants.add(base);
  variants.add(`0${base}`);
  variants.add(`91${base}`);

  return Array.from(variants);
};


