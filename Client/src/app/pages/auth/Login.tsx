import type { FormEvent, ChangeEvent } from 'react'
import { useState, useRef, useEffect } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useAuth } from '@core/auth/auth-context'
import { startClientIpLookup } from '@core/auth/clientIp'
import { validatePasswordLength } from '@shared/utils/inputSanitizers'
import { AnimatePresence, motion } from 'framer-motion'
import VLogoLoader from '@shared/components/VLogoLoader'

/** The two doors on the hospital sign-in page. One account, one password check:
 *  what opens afterwards depends on the login's role, not on this choice. */
const HOSPITAL_DOORS = {
  doctor: {
    label: 'Doctor',
    icon: 'fa-user-doctor',
    hint: "See today's patients, write prescriptions and set your hours.",
  },
  staff: {
    label: 'Staff',
    icon: 'fa-id-badge',
    hint: 'Reception, nursing, laboratory, pharmacy and billing.',
  },
} as const

type HospitalDoor = keyof typeof HOSPITAL_DOORS

export default function Login({ variant = 'default' }: { variant?: 'default' | 'hospital' }) {
  const isHospital = variant === 'hospital'
  const [door, setDoor] = useState<HospitalDoor>('doctor')
  const { signInWithPassword, isAuthenticated, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isNewTabLogin = searchParams.get('new') === '1'
  const rawRedirect = searchParams.get('redirect')
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [rememberMe, setRememberMe] = useState(true)
  const passwordInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!authLoading && isAuthenticated && !isNewTabLogin) navigate('/', { replace: true })
  }, [authLoading, isAuthenticated, isNewTabLogin, navigate])

  useEffect(startClientIpLookup, [])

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
    const { error } = await signInWithPassword({
      email,
      password,
      rememberMe,
      isolateTab: isNewTabLogin,
    })
    setSubmitting(false)
    if (error) {
      setError(error)
      return
    }
    setTimeout(() => navigate(safeRedirect, { replace: true }), 100)
  }

  const currentYear = new Date().getFullYear()

  return (
    <div
      className="flex min-h-screen w-full flex-col items-center justify-center px-4 py-10"
      style={{
        background:
          'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--color-primary) 8%, transparent), transparent 48%), #f8fafc',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="w-full max-w-[400px]"
      >
        {/* Brand */}
        <div className="mb-7 flex flex-col items-center text-center">
          <VLogoLoader size="md" animate={true} className="mb-3" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Vishray</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isHospital ? 'Hospital sign in' : 'Sign in to continue to your workspace'}
          </p>
        </div>

        {isHospital && (
          <div className="mb-4">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
              {(Object.keys(HOSPITAL_DOORS) as HospitalDoor[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={door === key}
                  onClick={() => setDoor(key)}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-colors ${
                    door === key
                      ? 'bg-white text-[var(--color-primary-700)] shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <i className={`fas ${HOSPITAL_DOORS[key].icon} text-xs`} aria-hidden="true" />
                  <span>{HOSPITAL_DOORS[key].label}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-center text-xs text-slate-500">{HOSPITAL_DOORS[door].hint}</p>
          </div>
        )}

        {/* Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm sm:p-8">
          {isNewTabLogin && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
              <i className="fas fa-circle-info mt-0.5 shrink-0 text-sky-600" aria-hidden="true" />
              <span>This sign-in applies only to this tab. Your other open tabs will stay signed in.</span>
            </div>
          )}
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-5 overflow-hidden"
              >
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[var(--color-error)]/20 bg-[var(--color-error-light)] px-3 py-2.5"
                >
                  <i className="fas fa-circle-exclamation mt-0.5 shrink-0 text-xs text-[var(--color-error)]" />
                  <p className="text-xs font-medium text-[var(--color-error-dark)]">{error}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoFocus
                autoComplete="username"
                placeholder="name@company.com"
                value={email}
                onChange={handleEmailChange}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-100)]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-slate-700">
                  Password
                </label>
                <Link
                  to="/support"
                  className="text-xs font-medium text-[var(--color-primary-700)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  ref={passwordInputRef}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setPasswordError(validatePasswordLength(e.target.value))
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-100)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-500 transition-colors hover:text-slate-600"
                >
                  <i className={`fas text-xs ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
              {passwordError && (
                <p className="mt-1.5 text-xs font-medium text-[var(--color-error)]">
                  {passwordError}
                </p>
              )}
            </div>

            <label className="inline-flex cursor-pointer select-none items-center gap-2 pt-0.5">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[var(--color-primary)] focus:ring-[var(--color-primary-200)]"
              />
              <span className="text-sm text-slate-600">Remember me</span>
            </label>

            <button
              type="submit"
              disabled={submitting || !email || !password}
              className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--color-primary-700)] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary-800)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-300)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <i className="fas fa-circle-notch fa-spin text-xs" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>{isHospital ? `Sign in as ${HOSPITAL_DOORS[door].label}` : 'Sign in'}</span>
              )}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            {isHospital ? (
              <Link to="/login" className="hover:text-slate-700 hover:underline">
                Not hospital staff? Main sign in
              </Link>
            ) : (
              <>
                Accounts &middot; CRM &middot; HRMS &middot;{' '}
                <Link to="/hospital/login" className="hover:text-slate-700 hover:underline">
                  Hospital doctor and staff sign in
                </Link>
              </>
            )}
          </p>
        </div>

        {/* Footer */}
        <div className="mt-6 flex items-center justify-center gap-3 text-xs text-slate-500">
          <span>&copy; {currentYear} Vishray</span>
          <span className="text-slate-300">&middot;</span>
          <Link to="/privacy" className="hover:text-slate-800 hover:underline">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-slate-800 hover:underline">
            Terms
          </Link>
          <Link to="/support" className="hover:text-slate-800 hover:underline">
            Support
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
