export const extractWhatsappDigits = (value: string | null | undefined): string => {
    if (!value) return ''
    const digitsOnly = value.replace(/\D/g, '')
    
    // If 2 or fewer digits, return empty
    if (digitsOnly.length <= 2) {
        return ''
    }
    
    // If it starts with '91', remove it and return the remaining digits (up to 10)
    // This ensures we always strip the country code prefix when present
    if (digitsOnly.startsWith('91')) {
        const withoutPrefix = digitsOnly.slice(2)
        return withoutPrefix.slice(0, 10)
    }
    
    // Otherwise, return up to 10 digits from the start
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

