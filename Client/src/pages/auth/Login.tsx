import type { FormEvent, ChangeEvent } from 'react'
import { useState, useRef, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../components/layout/auth-context'
import { UserService } from '../../services/userService'
import { validatePasswordLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/inputSanitizers'
import { motion, AnimatePresence } from 'framer-motion'

export default function Login() {
  const { signInWithPassword, isAuthenticated, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [userExists, setUserExists] = useState<boolean | null>(null)
  const [emailFocused, setEmailFocused] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [rememberMe, setRememberMe] = useState(false)
  const passwordInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate('/', { replace: true })
    }
  }, [authLoading, isAuthenticated, navigate])

  function handleEmailChange(e: ChangeEvent<HTMLInputElement>) {
    setEmail(e.target.value.toLowerCase())
    setUserExists(null)
    setPassword('')
    setError(null)
  }

  async function checkUser(email: string): Promise<boolean> {
    if (!email) return false
    try {
      const result = await UserService.checkEmailAvailability(email);
      return !result.available;
    } catch {
      return false
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    
    if (userExists !== true) {
      const exists = await checkUser(email)
      setUserExists(exists)
      setSubmitting(false)
      if (exists) {
        setTimeout(() => passwordInputRef.current?.focus(), 0)
      } else {
        setError('User not found. Please check your email or contact support.')
      }
      return
    }

    const { error } = await signInWithPassword({ email, password })
    setSubmitting(false)
    if (error) {
      setError(error)
      return
    }
    
    setTimeout(() => {
      navigate('/', { replace: true })
    }, 100)
  }

  return (
    <div className="min-h-screen bg-white flex overflow-hidden font-outfit">
      {/* Left Side: Login Form */}
      <div className="w-full lg:w-[45%] flex flex-col justify-center px-8 sm:px-12 lg:px-20 xl:px-28 relative z-10 bg-white">
        
        {/* Mobile Header */}
        <div className="lg:hidden absolute top-8 left-8 flex items-center gap-2">
          <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-200">
            <i className="fas fa-rocket text-white"></i>
          </div>
          <span className="text-xl font-bold text-neutral-900 tracking-tight">Vishray CRM</span>
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-md w-full mx-auto"
        >
          {/* Logo */}
          <div className="hidden lg:flex items-center gap-3 mb-12">
            <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center shadow-xl shadow-emerald-100 transform -rotate-6">
              <i className="fas fa-rocket text-white text-xl"></i>
            </div>
            <div className="flex flex-col">
              <span className="text-2xl font-bold text-neutral-900 leading-none tracking-tight">Vishray CRM</span>
              <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-[0.2em] mt-1 whitespace-nowrap">Enterprise Edition</span>
            </div>
          </div>

          <div className="mb-10">
            <h1 className="text-4xl font-bold text-neutral-900 mb-3 tracking-tight">Sign in to Vishray CRM</h1>
            <p className="text-neutral-500 text-lg">Enter your details to access your workspace.</p>
          </div>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-8 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3"
              >
                <i className="fas fa-circle-exclamation text-red-500 mt-1"></i>
                <p className="text-sm text-red-600 font-medium leading-relaxed">{error}</p>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={onSubmit} className="space-y-6">
            <div className="space-y-5">
              {/* Email Input */}
              <div className="relative group">
                <div className={`absolute inset-y-0 left-4 flex items-center transition-colors duration-200 ${emailFocused ? 'text-emerald-500' : 'text-neutral-400'}`}>
                  <i className="fas fa-envelope"></i>
                </div>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="username"
                  className={`w-full pl-12 pr-4 py-4 bg-neutral-50 border-2 rounded-2xl text-neutral-900 transition-all duration-300 outline-none ${
                    emailFocused ? 'border-emerald-500 bg-white shadow-lg shadow-emerald-50' : 'border-transparent'
                  }`}
                  placeholder="Email address"
                  value={email}
                  onChange={handleEmailChange}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
                {userExists === true && (
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-500">
                    <i className="fas fa-check-circle"></i>
                  </div>
                )}
              </div>

              {/* Password Input (Animated Appearance) */}
              <AnimatePresence>
                {userExists && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="relative group"
                  >
                    <div className={`absolute inset-y-0 left-4 flex items-center transition-colors duration-200 ${passwordFocused ? 'text-emerald-500' : 'text-neutral-400'}`}>
                      <i className="fas fa-lock"></i>
                    </div>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      ref={passwordInputRef}
                      className={`w-full pl-12 pr-12 py-4 bg-neutral-50 border-2 rounded-2xl text-neutral-900 transition-all duration-300 outline-none ${
                        passwordFocused ? 'border-emerald-500 bg-white shadow-lg shadow-emerald-50' : 'border-transparent'
                      }`}
                      placeholder="Password"
                      value={password}
                      onChange={(e) => {
                        const val = e.target.value
                        setPassword(val)
                        setPasswordError(validatePasswordLength(val))
                      }}
                      onFocus={() => setPasswordFocused(true)}
                      onBlur={() => setPasswordFocused(false)}
                    />
                    <button
                      type="button"
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                    </button>
                    {passwordError && (
                      <p className="mt-2 text-xs text-red-500 font-medium ml-4">{passwordError}</p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between px-1">
              <label className="flex items-center gap-2 cursor-pointer group">
                <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all duration-200 ${rememberMe ? 'bg-emerald-500 border-emerald-500' : 'bg-neutral-50 border-neutral-200 group-hover:border-emerald-300'}`}>
                  {rememberMe && <i className="fas fa-check text-[10px] text-white"></i>}
                </div>
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={rememberMe} 
                  onChange={(e) => setRememberMe(e.target.checked)} 
                />
                <span className="text-sm text-neutral-600 font-medium select-none">Remember me</span>
              </label>
              <Link to="/support" className="text-sm text-emerald-600 font-semibold hover:text-emerald-700 transition-colors">
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting || (userExists === true && password.length === 0)}
              className="w-full relative group overflow-hidden py-4 rounded-2xl font-bold text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-emerald-100 hover:shadow-emerald-200"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-500 to-emerald-600 transition-transform duration-300 group-hover:scale-105" />
              <div className="relative flex items-center justify-center gap-2">
                {submitting ? (
                  <i className="fas fa-circle-notch fa-spin text-lg"></i>
                ) : (
                  <>
                    <span>{userExists ? 'Sign In' : 'Continue'}</span>
                    <i className="fas fa-arrow-right text-sm group-hover:translate-x-1 transition-transform"></i>
                  </>
                )}
              </div>
            </button>
          </form>

          {/* Footer Links */}
          <div className="mt-12 flex flex-col items-center gap-6">
            <div className="flex items-center gap-6 text-sm">
              <Link to="/privacy" className="text-neutral-400 hover:text-neutral-900 transition-colors font-medium">Privacy Policy</Link>
              <div className="w-1.5 h-1.5 rounded-full bg-neutral-200"></div>
              <Link to="/terms" className="text-neutral-400 hover:text-neutral-900 transition-colors font-medium">Terms of Service</Link>
              <div className="w-1.5 h-1.5 rounded-full bg-neutral-200"></div>
              <Link to="/support" className="text-neutral-400 hover:text-neutral-900 transition-colors font-medium">Support</Link>
            </div>
            <p className="text-[12px] text-neutral-300 font-medium">© 2025 Vishray Technology Product. All rights reserved.</p>
          </div>
        </motion.div>
      </div>

      {/* Right Side: Animated Dashboard Mockup */}
      <div className="hidden lg:flex flex-1 relative bg-[#f8fafc] overflow-hidden">
        {/* Background Gradients & Shapes */}
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-50/50 via-white to-emerald-100/30"></div>
        <div className="absolute top-[-10%] right-[-10%] w-[600px] h-[600px] bg-emerald-200/20 rounded-full blur-[100px] animate-pulse"></div>
        <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-emerald-100/30 rounded-full blur-[80px]"></div>

        {/* Social Icons (Top Right) */}
        <div className="absolute top-8 right-8 flex items-center gap-4 z-20">
          {[
            { icon: 'fa-brands fa-linkedin-in', color: 'bg-white text-emerald-600 hover:bg-emerald-600 hover:text-white' },
            { icon: 'fa-brands fa-x-twitter', color: 'bg-white text-emerald-600 hover:bg-emerald-600 hover:text-white' },
            { icon: 'fa-brands fa-github', color: 'bg-white text-emerald-600 hover:bg-emerald-600 hover:text-white' }
          ].map((social, idx) => (
            <motion.a
              key={idx}
              href="#"
              whileHover={{ y: -3 }}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300 shadow-lg shadow-emerald-100/50 ${social.color}`}
            >
              <i className={social.icon}></i>
            </motion.a>
          ))}
        </div>

        {/* Floating Mockup Elements */}
        <div className="relative w-full h-full flex items-center justify-center p-12">
          <div className="relative w-full max-w-2xl h-[500px]">
            
            {/* Main Dashboard Card */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="absolute inset-0 bg-white/40 backdrop-blur-2xl border border-white/50 rounded-[32px] shadow-2xl overflow-hidden shadow-emerald-200/20 z-10"
            >
              {/* Header mockup */}
              <div className="h-16 border-b border-white/40 px-6 flex items-center justify-between bg-white/30">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-400"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-400"></div>
                  </div>
                  <div className="h-4 w-32 bg-emerald-100/50 rounded-full"></div>
                </div>
                <div className="flex gap-4">
                  <div className="w-8 h-8 rounded-lg bg-white/50"></div>
                  <div className="w-20 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20"></div>
                </div>
              </div>

              {/* Dashboard Content Mockup */}
              <div className="p-8 space-y-8">
                <div className="grid grid-cols-3 gap-6">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-24 bg-white/60 rounded-2xl border border-white/60 p-4 space-y-3">
                      <div className="w-1/2 h-3 bg-neutral-200/50 rounded-full"></div>
                      <div className="w-3/4 h-5 bg-emerald-500/20 rounded-full"></div>
                    </div>
                  ))}
                </div>
                <div className="space-y-6">
                  <div className="h-40 bg-white/60 rounded-[24px] border border-white/60 p-6 flex flex-col justify-end gap-3">
                    <div className="flex gap-2 items-end h-24">
                      {[40, 70, 45, 90, 65, 80, 50, 100, 75, 85].map((h, i) => (
                        <motion.div 
                          key={i}
                          initial={{ height: 0 }}
                          animate={{ height: `${h}%` }}
                          transition={{ duration: 1, delay: 0.5 + (i * 0.1) }}
                          className="flex-1 bg-gradient-to-t from-emerald-500/40 to-emerald-400/10 rounded-t-lg"
                        />
                      ))}
                    </div>
                    <div className="w-full h-2 bg-neutral-100/50 rounded-full"></div>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Floating Activity Card */}
            <motion.div 
              animate={{ y: [0, -15, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -right-8 top-20 w-64 bg-white/80 backdrop-blur-xl border border-white rounded-2xl shadow-xl shadow-emerald-200/30 p-5 z-20"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white">
                  <i className="fas fa-chart-line"></i>
                </div>
                <div>
                  <div className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">Revenue Growth</div>
                  <div className="text-lg font-bold text-neutral-900">+24.5%</div>
                </div>
              </div>
              <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: '75%' }}
                  transition={{ duration: 1.5, delay: 1 }}
                  className="h-full bg-emerald-500"
                />
              </div>
            </motion.div>

            {/* Floating User Card */}
            <motion.div 
              animate={{ y: [0, 15, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
              className="absolute -left-12 bottom-16 w-56 bg-white/80 backdrop-blur-xl border border-white rounded-2xl shadow-xl shadow-emerald-200/20 p-4 z-20"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-full border-2 border-white flex items-center justify-center text-white text-xs font-bold">
                  JS
                </div>
                <div className="flex-1">
                  <div className="h-2.5 w-20 bg-neutral-900 rounded-full mb-2"></div>
                  <div className="h-2 w-28 bg-neutral-200 rounded-full"></div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500">
                  <i className="fas fa-plus"></i>
                </div>
              </div>
            </motion.div>

            {/* Floating Shield Icon */}
            <motion.div 
              animate={{ 
                rotate: [0, 10, -10, 0],
                y: [0, -10, 0]
              }}
              transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
              className="absolute -right-4 -bottom-4 w-20 h-20 bg-emerald-500 rounded-[24px] flex items-center justify-center shadow-2xl shadow-emerald-500/40 z-30 transform rotate-12"
            >
              <i className="fas fa-shield-halved text-white text-3xl"></i>
            </motion.div>

            {/* Decorative Dots */}
            {[...Array(6)].map((_, i) => (
              <motion.div
                key={i}
                animate={{ opacity: [0.2, 0.5, 0.2], scale: [1, 1.2, 1] }}
                transition={{ duration: 3 + i, repeat: Infinity }}
                className="absolute w-2 h-2 bg-emerald-400 rounded-full shadow-lg shadow-emerald-400"
                style={{
                  top: `${Math.random() * 100}%`,
                  left: `${Math.random() * 100}%`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
