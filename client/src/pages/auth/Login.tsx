import type { FormEvent, ChangeEvent } from 'react'
import { useState, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../components/layout/auth-context'
import { supabase } from '../../../../supabase/lib/supabase'
import { validatePasswordLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/inputSanitizers'

export default function Login() {
  const { signInWithPassword } = useAuth()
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
  const passwordInputRef = useRef<HTMLInputElement | null>(null)

  function handleEmailChange(e: ChangeEvent<HTMLInputElement>) {
    setEmail(e.target.value)
    setUserExists(null)
    setPassword('')
    setError(null)
  }

  async function checkUser(email: string): Promise<boolean> {
    if (!email) return false
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id')
        .eq('email', email)
        .single()
      return !!data && !error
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
        setError('User not found. Please check your email or Contact Admin.')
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
    <div className="min-h-screen bg-white flex overflow-hidden font-sans">
      {/* Left Side - Login Form */}
      <div className="flex-1 flex flex-col justify-between p-8 sm:p-12 lg:p-16 xl:p-24 bg-white relative">
        <div className="w-full max-w-md mx-auto flex flex-col h-full justify-center">
          {/* Logo */}
          <div className="mb-12">
            <div className="flex items-center">
              <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3 shadow-lg shadow-primary/20">
                <i className="fas fa-gem text-white text-xl"></i>
              </div>
              <span className="text-xl font-bold text-neutral-900 tracking-tight">Maxpine CRM</span>
            </div>
          </div>

          <div className="mb-10">
            <h1 className="text-4xl font-bold text-neutral-900 mb-3 tracking-tight">Welcome Back.</h1>
            <p className="text-neutral-500 text-lg leading-relaxed">
              Please enter your details to access your dashboard.
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-8 p-4 bg-error-light border border-error/10 rounded-xl flex items-start animate-in fade-in slide-in-from-top-4 duration-300">
              <i className="fas fa-exclamation-circle text-error mt-1 mr-3"></i>
              <p className="text-sm text-error-dark font-medium leading-tight">{error}</p>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-6">
            {/* Email Field */}
            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-bold text-neutral-800 uppercase tracking-widest">
                Email Address
              </label>
              <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-primary transition-colors">
                  <i className="fas fa-envelope"></i>
                </div>
                <input
                  id="email"
                  type="email"
                  required
                  className="w-full pl-12 pr-12 py-4 bg-neutral-50 border border-neutral-100 rounded-xl text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary focus:bg-white transition-all duration-300"
                  placeholder="name@company.com"
                  value={email}
                  onChange={handleEmailChange}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
                {userExists === true && (
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 text-success animate-in zoom-in duration-300">
                    <i className="fas fa-check-circle"></i>
                  </div>
                )}
              </div>
            </div>

            {/* Password Field */}
            {userExists && (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-500">
                <div className="flex justify-between items-end">
                  <label htmlFor="password" className="block text-sm font-bold text-neutral-800 uppercase tracking-widest">
                    Password
                  </label>
                  <Link to="/forgot-password" size-sm className="text-xs font-bold text-primary hover:text-primary-dark uppercase tracking-widest transition-colors">
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative group">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-primary transition-colors">
                    <i className="fas fa-lock"></i>
                  </div>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => {
                      const value = e.target.value
                      setPassword(value)
                      setPasswordError(validatePasswordLength(value))
                    }}
                    onFocus={() => setPasswordFocused(true)}
                    onBlur={() => setPasswordFocused(false)}
                    ref={passwordInputRef}
                    className={`w-full pl-12 pr-12 py-4 bg-neutral-50 border rounded-xl text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-all duration-300 ${
                      passwordError ? 'border-error focus:ring-error/10 focus:border-error' : 'border-neutral-100 focus:ring-primary/10 focus:border-primary focus:bg-white'
                    }`}
                  />
                  <button
                    type="button"
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
                {passwordError && (
                  <p className="text-xs text-error font-medium mt-1 pl-1">
                    {passwordError}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center space-x-3 pt-2">
              <input 
                id="remember" 
                type="checkbox" 
                className="w-5 h-5 rounded-md border-neutral-200 text-primary focus:ring-primary/20 cursor-pointer"
              />
              <label htmlFor="remember" className="text-sm font-medium text-neutral-500 cursor-pointer select-none">
                Keep me logged in
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || (userExists === true && password.length === 0)}
              className="w-full py-4 px-6 bg-primary text-white rounded-xl font-bold text-lg shadow-xl shadow-primary/20 hover:bg-primary-dark hover:shadow-primary/30 active:scale-[0.98] transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
            >
              {submitting ? (
                <>
                  <i className="fas fa-circle-notch fa-spin"></i>
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>{userExists === true ? 'Sign In' : 'Next'}</span>
              )}
            </button>
          </form>

          <div className="mt-12 text-center">
            <p className="text-neutral-500 font-medium">
              Don't have an account?{' '}
              <button className="text-primary font-bold hover:text-primary-dark transition-colors">
                Request access
              </button>
            </p>
          </div>
        </div>

        {/* Desktop Footer Only */}
        <div className="hidden lg:flex justify-between items-center w-full max-w-2xl mx-auto border-t border-neutral-50 pt-8 mt-12 opacity-50">
           <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-[0.2em]">
             © 2024 EMERALD PRECISION. SECURE ENTERPRISE INTELLIGENCE.
           </span>
           <div className="flex gap-4">
             <Link to="/privacy" className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest hover:text-primary transition-colors">Privacy Policy</Link>
             <Link to="/terms" className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest hover:text-primary transition-colors">Terms of Service</Link>
             <Link to="/security" className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest hover:text-primary transition-colors">Security Architecture</Link>
           </div>
        </div>
      </div>

      {/* Right Side - Premium Illustration */}
      <div className="hidden lg:flex flex-1 relative bg-[#F4F9F6] items-center justify-center overflow-hidden">
        {/* Abstract Background Shapes */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] -mr-48 -mt-48"></div>
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-primary/10 rounded-full blur-[100px] -ml-24 -mb-24"></div>
        
        <div className="relative z-10 w-full max-w-lg px-8 flex flex-col items-center">
          {/* Mockup Card */}
          <div className="relative w-full aspect-[4/3] bg-white rounded-3xl shadow-[0_40px_100px_rgba(0,0,0,0.08)] border border-neutral-50 p-10 mb-16 transform -rotate-3 hover:rotate-0 transition-transform duration-700">
            {/* Header / Mock Browser Controls */}
            <div className="flex items-center gap-2 mb-8">
               <div className="w-3 h-3 rounded-full bg-neutral-100"></div>
               <div className="w-3 h-3 rounded-full bg-neutral-100"></div>
               <div className="w-3 h-3 rounded-full bg-neutral-100"></div>
               <div className="w-24 h-2 bg-neutral-100 rounded-full ml-4"></div>
            </div>

            {/* Content Mockup */}
            <div className="space-y-6">
              <div className="flex items-center gap-4 p-5 bg-primary/5 rounded-2xl border border-primary/10">
                <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center text-white">
                  <i className="fas fa-check"></i>
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold text-neutral-800 uppercase tracking-widest">Identity Verified</div>
                  <div className="text-[10px] text-primary font-bold uppercase mt-1">Active</div>
                </div>
              </div>

              <div className="flex items-center gap-4 p-5 bg-neutral-50 rounded-2xl border border-neutral-100 grayscale">
                <div className="w-10 h-10 bg-neutral-200 rounded-full flex items-center justify-center text-neutral-400">
                  <i className="fas fa-database"></i>
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Encrypting Data</div>
                  <div className="text-[10px] text-neutral-400 font-bold uppercase mt-1">Pending</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-8">
                 <div className="h-24 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col justify-end p-4">
                    <div className="w-8 h-2 bg-neutral-200 rounded-full mb-2"></div>
                    <div className="w-12 h-4 bg-primary/20 rounded-lg"></div>
                 </div>
                 <div className="h-24 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col justify-end p-4">
                    <div className="w-8 h-2 bg-neutral-200 rounded-full mb-2"></div>
                    <div className="w-12 h-4 bg-primary/20 rounded-lg"></div>
                 </div>
              </div>
            </div>

            {/* Floating Protection Icon */}
            <div className="absolute -top-6 -left-6 w-20 h-20 bg-success rounded-3xl shadow-2xl shadow-success/30 flex items-center justify-center transform rotate-12">
               <i className="fas fa-shield-alt text-white text-3xl"></i>
            </div>
          </div>

          <div className="text-left w-full space-y-6">
            <h2 className="text-6xl font-bold text-neutral-900 tracking-tight leading-[1.1]">
              Secure.<br />
              Intelligent.<br />
              <span className="text-primary italic">Efficient.</span>
            </h2>
            <p className="text-xl text-neutral-600 leading-relaxed max-w-sm">
              The enterprise-grade intelligence platform built for high-velocity logic and operational clarity.
            </p>

            <div className="flex items-center gap-6 pt-4 border-t border-neutral-200">
               <div className="flex -space-x-3">
                 <img src="https://ui-avatars.com/api/?name=John+Doe&background=random" className="w-10 h-10 rounded-full border-2 border-white" alt="User" />
                 <img src="https://ui-avatars.com/api/?name=Jane+Smith&background=random" className="w-10 h-10 rounded-full border-2 border-white" alt="User" />
                 <img src="https://ui-avatars.com/api/?name=Alex+Lee&background=random" className="w-10 h-10 rounded-full border-2 border-white" alt="User" />
                 <div className="w-10 h-10 rounded-full bg-primary/10 border-2 border-white flex items-center justify-center text-[10px] font-bold text-primary">+2k</div>
               </div>
               <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest italic">Trusted by leading enterprises</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}