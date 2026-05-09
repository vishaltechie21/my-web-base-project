import { useState, useEffect } from 'react'

interface OtpVerificationModalProps {
    isOpen: boolean
    onClose: () => void
    onVerify: (otpCode: string) => Promise<void>
    onResend: () => Promise<void>
    phoneNumber?: string
    loading?: boolean
    action?: string
}

export default function OtpVerificationModal({
    isOpen,
    onClose,
    onVerify,
    onResend,
    phoneNumber: _phoneNumber,
    loading = false,
    action
}: OtpVerificationModalProps) {
    const [otp, setOtp] = useState(['', '', '', '', '', ''])
    const [timer, setTimer] = useState(60)
    const [canResend, setCanResend] = useState(false)

    useEffect(() => {
        let interval: ReturnType<typeof setInterval> | undefined
        if (isOpen && timer > 0) {
            interval = setInterval(() => {
                setTimer((prev) => prev - 1)
            }, 1000)
        } else if (timer === 0) {
            setCanResend(true)
        }
        return () => {
            if (interval) clearInterval(interval)
        }
    }, [isOpen, timer])

    const handleChange = (element: HTMLInputElement, index: number) => {
        if (isNaN(Number(element.value))) return false

        setOtp([...otp.map((d, idx) => (idx === index ? element.value : d))])

        // Focus next input
        if (element.nextSibling && element.value !== '') {
            ; (element.nextSibling as HTMLInputElement).focus()
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
        if (e.key === 'Backspace') {
            if (otp[index] === '' && index > 0) {
                const prevSibling = (e.currentTarget.previousSibling as HTMLInputElement)
                if (prevSibling) {
                    prevSibling.focus()
                }
            }
        }
    }

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        const data = e.clipboardData.getData('text').slice(0, 6)
        if (!/^\d+$/.test(data)) return

        const newOtp = [...otp]
        data.split('').forEach((char, index) => {
            if (index < 6) newOtp[index] = char
        })
        setOtp(newOtp)

        // Focus last input or first empty
        const lastIdx = Math.min(data.length, 5)
        const inputs = e.currentTarget.parentElement?.getElementsByTagName('input')
        if (inputs && inputs[lastIdx]) {
            inputs[lastIdx].focus()
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        const otpCode = otp.join('')
        if (otpCode.length === 6) {
            await onVerify(otpCode)
        }
    }

    const handleResendClick = async () => {
        if (canResend) {
            setTimer(60)
            setCanResend(false)
            setOtp(['', '', '', '', '', ''])
            await onResend()
        }
    }

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                onClick={onClose}
            />
            <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md p-8 border border-neutral-200">
                <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                        <i className="fas fa-shield-alt text-2xl text-primary" />
                    </div>
                    <h2 className="text-2xl font-bold text-neutral-900">
                        Verify {action === 'sold' ? 'Unit Sale' : action === 'registry' ? 'Registry' : 'Strong Hold'}
                    </h2>
                    <p className="text-neutral-500 mt-2">
                        An OTP has been sent via SMS to <strong>registered phone number</strong>
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-8">
                    <div className="flex justify-center gap-2">
                        {otp.map((data, index) => (
                            <input
                                key={index}
                                type="text"
                                maxLength={1}
                                value={data}
                                onChange={(e) => handleChange(e.target, index)}
                                onKeyDown={(e) => handleKeyDown(e, index)}
                                onPaste={index === 0 ? handlePaste : undefined}
                                className="w-12 h-14 text-center text-2xl font-bold border-2 border-neutral-200 rounded-lg focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all outline-none"
                            />
                        ))}
                    </div>

                    <div className="text-center">
                        {canResend ? (
                            <button
                                type="button"
                                onClick={handleResendClick}
                                className="text-primary font-semibold hover:underline"
                            >
                                Resend OTP
                            </button>
                        ) : (
                            <p className="text-neutral-400">
                                Resend OTP in <span className="font-mono text-neutral-900">{timer}s</span>
                            </p>
                        )}
                    </div>

                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="flex-1 px-4 py-3 text-neutral-700 bg-neutral-100 rounded-lg font-semibold hover:bg-neutral-200 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading || otp.some(d => d === '')}
                            className="flex-1 px-4 py-3 text-white bg-primary rounded-lg font-semibold hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                            {loading ? (
                                <>
                                    <i className="fas fa-spinner fa-spin" />
                                    Verifying...
                                </>
                            ) : (
                                'Verify & Save'
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
