export const extractWhatsappDigits = (value: string | null | undefined): string => {
    if (!value) return ''
    const digitsOnly = value.replace(/\D/g, '')
    if (digitsOnly.length <= 2) {
        return ''
    }
    // Always strip "91" prefix if present, regardless of length
    if (digitsOnly.startsWith('91')) {
        const withoutPrefix = digitsOnly.slice(2)
        return withoutPrefix.slice(0, 10)
    }
    return digitsOnly.slice(0, 10)
}

export const sanitizeWhatsappInputDigits = (value: string): string => {
    if (!value) return ''
    return value.replace(/\D/g, '').slice(0, 10)
}

export const buildWhatsappValue = (digits: string): string | null => {
    const trimmed = digits.trim()
    if (!trimmed) return null
    return `+91${trimmed}`
}

