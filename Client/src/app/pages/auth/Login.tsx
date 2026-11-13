import type { FormEvent, ChangeEvent } from 'react'
import { useState, useRef, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '@core/auth/auth-context'
import { validatePasswordLength } from '@shared/utils/inputSanitizers'
import { AnimatePresence, motion } from 'framer-motion'
import VLogoLoader from '@shared/components/VLogoLoader'

/* ─── Right-panel feature list ─── */
const FEATURES = [
  {
    icon: 'fa-house',
    iconBg: 'bg-[var(--color-primary-50)]',
    iconColor: 'text-[var(--color-primary)]',
    title: 'Real Estate CRM',
    desc: 'Manage properties, leads, deals & customers',
  },
  {
    icon: 'fa-users',
    iconBg: 'bg-[var(--color-chart-purple)]/10',
    iconColor: 'text-[var(--color-chart-purple)]',
    title: 'HRMS',
    desc: 'Streamline employee lifecycle & HR operations',
  },
  {
    icon: 'fa-wallet',
    iconBg: 'bg-[var(--color-warning-light)]',
    iconColor: 'text-[var(--color-warning)]',
    title: 'Payroll Management',
    desc: 'Automate payroll, salary, tax & compliance',
  },
  {
    icon: 'fa-shield-halved',
    iconBg: 'bg-[var(--color-info-light)]',
    iconColor: 'text-[var(--color-info)]',
    title: 'Role Based Access',
    desc: 'Secure your data with role & permission based access',
  },
]

export default function Login() {
  const { signInWithPassword, isAuthenticated, loading: authLoading } = useAuth()
  const navigate = useNavigate()

  const [email,           setEmail]          = useState('')
  const [password,        setPassword]       = useState('')
  const [error,           setError]          = useState<string | null>(null)
  const [submitting,      setSubmitting]     = useState(false)
  const [showPassword,    setShowPassword]   = useState(false)
  const [emailFocused,    setEmailFocused]   = useState(false)
  const [passwordFocused, setPasswordFocused]= useState(false)
  const [passwordError,   setPasswordError]  = useState<string | null>(null)
  const [rememberMe,      setRememberMe]     = useState(false)
  const passwordInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!authLoading && isAuthenticated) navigate('/', { replace: true })
  }, [authLoading, isAuthenticated, navigate])

  function handleEmailChange(e: ChangeEvent<HTMLInputElement>) {
    setEmail(e.target.value.toLowerCase())
    setError(null)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!email || !password) return
    const passErr = validatePasswordLength(password)
    if (passErr) { setPasswordError(passErr); return }
    setSubmitting(true)
    setError(null)
    const { error } = await signInWithPassword({ email, password, rememberMe })
    setSubmitting(false)
    if (error) { setError(error); return }
    setTimeout(() => navigate('/', { replace: true }), 100)
  }

  const ringCls = (focused: boolean) =>
    `w-full rounded-lg border bg-white text-sm text-neutral-900 outline-none transition-all duration-200 ${
      focused
        ? 'border-[var(--color-primary)] shadow-[0_0_0_3px_var(--color-primary-100)]'
        : 'border-neutral-200 hover:border-neutral-300'
    }`

  return (
    <div
      className="min-h-screen flex items-center justify-center overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #e8faf7 0%, #f0fdf9 40%, #e4f5f2 100%)' }}
    >
      {/* Subtle bg dots (decorative) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-8 left-[38%] w-2.5 h-2.5 rounded-full bg-[var(--color-primary)] opacity-70" />
        <div className="absolute top-20 left-[40%] w-2 h-2 rounded-full bg-[var(--color-primary-dark)] opacity-50" />
      </div>

      <div className="relative z-10 w-full max-w-[1080px] mx-auto px-4 py-8 flex items-center gap-10 xl:gap-16">

        {/* ══════════ LEFT — White card ══════════ */}
        <div className="w-full max-w-[420px] mx-auto lg:mx-0 shrink-0 bg-white rounded-3xl shadow-xl shadow-neutral-200/60 border border-neutral-100 px-10 py-10 flex flex-col">

          {/* Logo — centered */}
          <div className="flex flex-col items-center text-center mb-8">
            <VLogoLoader size="md" animate={true} className="mb-3" />
            <p className="text-xl font-bold text-neutral-900 tracking-tight">Vishray CRM</p>
            <p className="text-sm text-neutral-400 mt-1">All-in-One Business Management</p>
          </div>

          {/* Heading */}
          <div className="text-center mb-7">
            <h1 className="text-2xl font-bold text-neutral-900 mb-1">Welcome back!</h1>
            <p className="text-sm text-neutral-500">Sign in to access your CRM dashboard</p>
          </div>

          {/* Error */}
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-4 flex items-start gap-2 rounded-xl bg-[var(--color-error-light)] border border-[var(--color-error)]/20 px-3.5 py-2.5"
              >
                <i className="fas fa-circle-exclamation text-[var(--color-error)] mt-0.5 text-xs shrink-0" />
                <p className="text-xs text-[var(--color-error-dark)] font-medium">{error}</p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Form */}
          <form onSubmit={onSubmit} className="space-y-5">

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-neutral-700 mb-1.5">
                Email address
              </label>
              <div className="relative">
                <i className={`fas fa-envelope absolute left-3.5 top-1/2 -translate-y-1/2 text-[11px] transition-colors ${emailFocused ? 'text-[var(--color-primary)]' : 'text-neutral-400'}`} />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="Enter your email"
                  value={email}
                  onChange={handleEmailChange}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                  className={`${ringCls(emailFocused)} pl-9 pr-4 py-2.5`}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-neutral-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <i className={`fas fa-lock absolute left-3.5 top-1/2 -translate-y-1/2 text-[11px] transition-colors ${passwordFocused ? 'text-[var(--color-primary)]' : 'text-neutral-400'}`} />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  ref={passwordInputRef}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setPasswordError(validatePasswordLength(e.target.value)) }}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  className={`${ringCls(passwordFocused)} pl-9 pr-10 py-2.5`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors cursor-pointer"
                  tabIndex={-1}
                >
                  <i className={`fas text-sm ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
              {passwordError && (
                <p className="mt-1.5 text-xs text-[var(--color-error)] font-medium">{passwordError}</p>
              )}
            </div>

            {/* Remember + Forgot */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer group">
                <div
                  onClick={() => setRememberMe(!rememberMe)}
                  className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                    rememberMe
                      ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                      : 'bg-white border-neutral-300 group-hover:border-[var(--color-primary)]'
                  }`}
                >
                  {rememberMe && <i className="fas fa-check text-[8px] text-white" />}
                </div>
                <input type="checkbox" className="hidden" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />
                <span className="text-sm text-neutral-600 select-none">Remember me</span>
              </label>
              <Link
                to="/support"
                className="text-sm font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-dark)] transition-colors"
              >
                Forgot password?
              </Link>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting || !email || !password}
              className="w-full py-3 rounded-xl font-bold text-sm text-white bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-[var(--color-primary-200)]"
            >
              {submitting
                ? <i className="fas fa-circle-notch fa-spin" />
                : <><span>Sign in</span><i className="fas fa-arrow-right text-xs" /></>
              }
            </button>
          </form>

          {/* Security badge */}
          <div className="mt-6 flex items-center gap-3 rounded-xl bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-[var(--color-primary-100)] flex items-center justify-center shrink-0">
              <i className="fas fa-shield-halved text-[var(--color-primary)] text-sm" />
            </span>
            <div>
              <p className="text-xs font-bold text-neutral-800">Your data is secure with us</p>
              <p className="text-[11px] text-neutral-400 mt-0.5">We use enterprise-grade security to protect your data</p>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-8 text-center space-y-1.5">
            <p className="text-[11px] text-neutral-400">© 2025 Vishray CRM. All rights reserved.</p>
            <div className="flex items-center justify-center gap-3 text-[11px]">
              <Link to="/privacy" className="text-[var(--color-primary)] hover:underline font-medium">Privacy Policy</Link>
              <span className="text-neutral-300">|</span>
              <Link to="/terms" className="text-[var(--color-primary)] hover:underline font-medium">Terms of Service</Link>
              <span className="text-neutral-300">|</span>
              <Link to="/support" className="text-[var(--color-primary)] hover:underline font-medium">Support</Link>
            </div>
          </div>
        </div>

        {/* ══════════ RIGHT — Showcase ══════════ */}
        <div className="hidden lg:flex flex-1 flex-col gap-7">

          {/* Building image */}
          <div className="w-full rounded-3xl overflow-hidden" style={{ maxHeight: 300 }}>
            <img
              src="/login_showcase_buildings.png"
              alt="Vishray CRM Platform"
              className="w-full h-full object-cover object-center"
              style={{ height: 300 }}
            />
          </div>

          {/* Headline */}
          <div>
            <h2 className="text-[2rem] font-extrabold text-neutral-900 leading-tight mb-2">
              Manage your entire business<br />
              from <span className="text-[var(--color-primary)]">one powerful platform</span>
            </h2>
            <p className="text-sm text-neutral-500 leading-relaxed max-w-md">
              Vishray CRM helps real estate businesses, manage HR,<br />payroll, and operations – all in one place.
            </p>
          </div>

          {/* Feature list */}
          <div className="flex flex-col gap-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex items-center gap-4">
                <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${f.iconBg}`}>
                  <i className={`fas ${f.icon} text-base ${f.iconColor}`} />
                </span>
                <div>
                  <p className="text-sm font-bold text-neutral-800">{f.title}</p>
                  <p className="text-xs text-neutral-500 mt-0.5">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  )
}
