import type { FormEvent, ChangeEvent } from 'react'
import { useState, useRef, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../components/layout/auth-context'
import { validatePasswordLength } from '../../utils/inputSanitizers'
import { motion, AnimatePresence } from 'framer-motion'
import VLogoLoader from '../../components/VLogoLoader'

const SparkleIcon = () => (
  <svg className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" fill="currentColor" viewBox="0 0 24 24">
    <path d="M12 0c-.5 5.5-5 10-10.5 10.5 5.5.5 10 5 10.5 10.5.5-5.5 5-10 10.5-10.5-5.5-.5-10-5-10.5-10.5z" />
  </svg>
)

/* ─── Feature cards data ─── */
const FEATURES = [
  {
    icon: 'fa-house',
    iconBg: 'bg-primary/10',
    iconColor: 'text-primary',
    title: 'Real Estate CRM',
    desc: 'Manage properties, leads, customers & deals',
    points: ['Property Management', 'Lead Tracking', 'Deal Pipeline'],
    pointColor: 'text-primary',
  },
  {
    icon: 'fa-briefcase',
    iconBg: 'bg-[var(--color-info)]/10',
    iconColor: 'text-[var(--color-info)]',
    title: 'Loan Management',
    desc: 'Track loan inquiries, applications & disbursements',
    points: ['Loan Pipeline', 'Document Tracking', 'Payment Schedule'],
    pointColor: 'text-[var(--color-info)]',
  },
  {
    icon: 'fa-users',
    iconBg: 'bg-[var(--color-chart-purple)]/10',
    iconColor: 'text-[var(--color-chart-purple)]',
    title: 'HRMS',
    desc: 'Streamline HR operations & employee management',
    points: ['Employee Directory', 'Attendance Tracking', 'Leave Management'],
    pointColor: 'text-[var(--color-chart-purple)]',
  },
  {
    icon: 'fa-wallet',
    iconBg: 'bg-[var(--color-warning)]/10',
    iconColor: 'text-[var(--color-warning)]',
    title: 'Payroll Management',
    desc: 'Automate payroll processing & salary management',
    points: ['Salary Processing', 'Tax Management', 'Payslip Generation'],
    pointColor: 'text-[var(--color-warning)]',
  },
]

const STATS = [
  { 
    icon: 'fa-building', 
    value: '500+', 
    label: 'Properties Managed', 
    color: 'text-[var(--color-primary)]', 
    bg: 'bg-[var(--color-primary-50)]' 
  },
  { 
    icon: 'fa-users', 
    value: '1,200+', 
    label: 'Active Clients', 
    color: 'text-[var(--color-info)]', 
    bg: 'bg-[var(--color-info-light)]' 
  },
  { 
    icon: 'fa-user-tie', 
    value: '300+', 
    label: 'Employees Managed', 
    color: 'text-[var(--color-chart-purple)]', 
    bg: 'bg-[rgba(168,85,247,0.1)]' 
  },
  { 
    icon: 'fa-indian-rupee-sign', 
    value: '₹50Cr+', 
    label: 'Loans Processed', 
    color: 'text-[var(--color-warning)]', 
    bg: 'bg-[var(--color-warning-light)]' 
  },
]

export default function Login() {
  const { signInWithPassword, isAuthenticated, loading: authLoading } = useAuth()
  const navigate = useNavigate()

  const [email,          setEmail]          = useState('')
  const [password,       setPassword]       = useState('')
  const [error,          setError]          = useState<string | null>(null)
  const [submitting,     setSubmitting]     = useState(false)
  const [showPassword,   setShowPassword]   = useState(false)
  const [emailFocused,   setEmailFocused]   = useState(false)
  const [passwordFocused,setPasswordFocused]= useState(false)
  const [passwordError,  setPasswordError]  = useState<string | null>(null)
  const [rememberMe,     setRememberMe]     = useState(false)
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
    if (passErr) {
      setPasswordError(passErr)
      return
    }

    setSubmitting(true)
    setError(null)

    const { error } = await signInWithPassword({ email, password })
    setSubmitting(false)
    if (error) { 
      setError(error)
      return 
    }
    setTimeout(() => navigate('/', { replace: true }), 100)
  }

  /* ── input ring classes ── */
  const inputCls = (focused: boolean) =>
    `w-full pl-11 pr-4 py-3 bg-neutral-50 border rounded-xl text-sm text-neutral-900 outline-none transition-all duration-200 ${
      focused
        ? 'border-[var(--color-primary)] bg-white shadow-[0_0_0_3px_var(--color-primary-100)]'
        : 'border-neutral-200 hover:border-neutral-300'
    }`

  return (
    <div className="min-h-screen flex overflow-hidden bg-white">

      {/* ══════════════════ LEFT — Login Form ══════════════════ */}
      <div className="w-full lg:w-[420px] xl:w-[460px] shrink-0 flex flex-col justify-between px-8 sm:px-10 py-10 bg-white border-r border-neutral-100 relative z-10">

        {/* Vertically centered form container */}
        <div className="my-auto w-full max-w-sm mx-auto">
          {/* Logo */}
          <div className="flex items-center gap-3 mb-8">
            <VLogoLoader size="lg" animate={true} />
            <div className="flex flex-col justify-center">
              <p className="text-xl font-extrabold text-neutral-900 leading-none tracking-tight">Vishray CRM</p>
              <p className="text-xs text-neutral-400 mt-1">Smart CRM for Growing Businesses</p>
            </div>
          </div>

          {/* Heading */}
          <div className="mb-6">
            <h1 className="text-2xl font-extrabold text-neutral-900 mb-1">Welcome back!</h1>
            <p className="text-sm text-neutral-500">Sign in to access your CRM dashboard</p>
          </div>

          {/* Error */}
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-5 flex items-start gap-2.5 rounded-xl bg-[var(--color-error-light)] border border-[var(--color-error)]/20 px-4 py-3"
              >
                <i className="fas fa-circle-exclamation text-[var(--color-error)] mt-0.5 text-sm shrink-0" />
                <p className="text-xs text-[var(--color-error-dark)] font-medium leading-relaxed">{error}</p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Form */}
          <form onSubmit={onSubmit} className="space-y-4">
            {/* Email */}
            <div className="relative">
              <i className={`fas fa-envelope absolute left-3.5 top-1/2 -translate-y-1/2 text-xs transition-colors ${emailFocused ? 'text-[var(--color-primary)]' : 'text-neutral-400'}`} />
              <input
                id="email"
                type="email"
                required
                autoComplete="username"
                placeholder="Email address"
                value={email}
                onChange={handleEmailChange}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => setEmailFocused(false)}
                className={inputCls(emailFocused)}
              />
            </div>

            {/* Password */}
            <div className="relative">
              <i className={`fas fa-lock absolute left-3.5 top-1/2 -translate-y-1/2 text-xs transition-colors ${passwordFocused ? 'text-[var(--color-primary)]' : 'text-neutral-400'}`} />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                ref={passwordInputRef}
                placeholder="Password"
                value={password}
                onChange={(e) => { 
                  setPassword(e.target.value)
                  setPasswordError(validatePasswordLength(e.target.value)) 
                }}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                className={`${inputCls(passwordFocused)} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors"
              >
                <i className={`fas text-sm ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
              </button>
              {passwordError && (
                <p className="mt-1.5 text-xs text-[var(--color-error)] font-medium ml-1">{passwordError}</p>
              )}
            </div>

            {/* Remember + Forgot */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer group">
                <div
                  onClick={() => setRememberMe(!rememberMe)}
                  className={`w-4 h-4 rounded flex items-center justify-center border transition-all duration-150 ${
                    rememberMe
                      ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                      : 'bg-white border-neutral-300 group-hover:border-[var(--color-primary)]'
                  }`}
                >
                  {rememberMe && <i className="fas fa-check text-[8px] text-white" />}
                </div>
                <input type="checkbox" className="hidden" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />
                <span className="text-xs text-neutral-600 font-medium select-none">Remember me</span>
              </label>
              <Link
                to="/support"
                className="text-xs font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-dark)] transition-colors"
              >
                Forgot password?
              </Link>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting || email.length === 0 || password.length === 0}
              className="w-full py-3 rounded-xl font-bold text-sm text-white bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md shadow-[var(--color-primary-200)] flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <i className="fas fa-circle-notch fa-spin" />
              ) : (
                <>
                  Sign in
                  <i className="fas fa-arrow-right text-xs" />
                </>
              )}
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
        </div>

        {/* Footer */}
        <div className="mt-8 text-center space-y-2">
          <p className="text-[11px] text-neutral-400">© 2025 Vishray CRM. All rights reserved.</p>
          <div className="flex items-center justify-center gap-4 text-[11px]">
            <Link to="/privacy" className="text-[var(--color-primary)] hover:underline font-medium">Privacy Policy</Link>
            <span className="text-neutral-300">·</span>
            <Link to="/terms" className="text-[var(--color-primary)] hover:underline font-medium">Terms of Service</Link>
            <span className="text-neutral-300">·</span>
            <Link to="/support" className="text-[var(--color-primary)] hover:underline font-medium">Support</Link>
          </div>
        </div>
      </div>

      {/* ══════════════════ RIGHT — Showcase Panel ══════════════════ */}
      <div className="hidden lg:flex flex-1 flex-col bg-neutral-50 relative overflow-hidden">

        {/* Subtle bg blobs */}
        <div className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[var(--color-primary-100)] blur-3xl opacity-40" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[var(--color-primary-50)] blur-3xl opacity-60" />

        <div className="relative z-10 flex flex-col h-full px-10 xl:px-16 py-10 justify-between">

          {/* Top spacer (since support box is removed, this ensures clean vertical grid alignment) */}
          <div className="h-8" />

          {/* Hero text */}
          <div className="relative flex items-center justify-between mb-8 min-h-[220px]">
            {/* Left side text */}
            <div className="flex-1 max-w-lg z-10">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] px-3 py-1 text-[11px] font-bold text-[var(--color-primary)] mb-4">
                <SparkleIcon />
                All-in-One Business Management
              </span>
              <h2 className="text-3xl xl:text-4xl font-extrabold text-neutral-900 leading-tight mb-3">
                Manage your entire business<br />
                from <span className="text-[var(--color-primary)] font-extrabold">one powerful platform</span>
              </h2>
              <p className="text-sm text-neutral-500 max-w-md leading-relaxed">
                Streamline your operations, boost productivity, and grow your business with Vishray CRM.
              </p>
            </div>

            {/* Right side Image */}
            <div className="hidden xl:flex absolute right-0 top-0 bottom-0 w-[440px] items-center justify-end pointer-events-none z-0 overflow-hidden">
              <img
                src="/login_showcase_buildings.png"
                alt="Vishray CRM Showcase"
                className="w-full h-full object-cover object-left"
                style={{
                  maskImage: 'linear-gradient(to left, rgba(0,0,0,0.95) 60%, rgba(0,0,0,0) 100%)',
                  WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,0.95) 60%, rgba(0,0,0,0) 100%)'
                }}
              />
            </div>
          </div>

          {/* Feature cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-5 flex flex-col gap-4 hover:shadow-md hover:-translate-y-0.5 transition-all duration-300"
              >
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${f.iconBg} shrink-0`}>
                  <i className={`fas ${f.icon} text-lg ${f.iconColor}`} />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-neutral-800 mb-1">{f.title}</p>
                  <p className="text-xs text-neutral-400 leading-normal min-h-[32px]">{f.desc}</p>
                </div>
                <ul className="space-y-2 mt-auto">
                  {f.points.map(pt => (
                    <li key={pt} className="flex items-center gap-2 text-xs text-neutral-600 font-medium">
                      <i className={`fas fa-circle-check text-xs ${f.pointColor}`} />
                      {pt}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Stats row */}
          <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-4">
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 divide-y xl:divide-y-0 xl:divide-x divide-neutral-100">
              {STATS.map((s, i) => (
                <div
                  key={s.label}
                  className={`flex items-center gap-3.5 px-4 ${i > 0 && i !== 2 ? 'xl:pl-6' : ''} ${i > 1 ? 'pt-4 xl:pt-0' : ''}`}
                >
                  <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${s.bg}`}>
                    <i className={`fas ${s.icon} text-base ${s.color}`} />
                  </span>
                  <div>
                    <p className="text-xl font-black text-neutral-800 leading-none">{s.value}</p>
                    <p className="text-[11px] text-neutral-400 font-semibold mt-1">{s.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

    </div>
  )
}
