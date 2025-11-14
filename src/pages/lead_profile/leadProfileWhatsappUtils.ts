export const extractWhatsappDigits = (value: string | null | undefined): string => {
    if (!value) return ''
    const digitsOnly = value.replace(/\D/g, '')
    if (digitsOnly.length <= 2) {
        return ''
    }
    if (digitsOnly.startsWith('91') && digitsOnly.length > 10) {
        return digitsOnly.slice(2, 12)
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

