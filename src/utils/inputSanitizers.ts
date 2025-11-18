export const sanitizeAlphabeticInput = (value: string): string => value.replace(/[^A-Za-z\s]/g, '')

