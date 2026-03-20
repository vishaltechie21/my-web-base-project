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

  // Debounced checkUser
  function handleEmailChange(e: ChangeEvent<HTMLInputElement>) {
    setEmail(e.target.value)
    // reset state when email changes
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
    // Step 1: If we haven't confirmed user exists, check now
    if (userExists !== true) {
      const exists = await checkUser(email)
      setUserExists(exists)
      setSubmitting(false)
      if (exists) {
        // reveal password field and focus it
        setTimeout(() => passwordInputRef.current?.focus(), 0)
      } else {
        setError('User not found. Please check your email or Contact Admin.')
      }
      return
    }
    // Step 2: User exists, attempt sign-in
    const { error } = await signInWithPassword({ email, password })
    setSubmitting(false)
    if (error) {
      setError(error)
      return
    }
    // Small delay to ensure session event is dispatched and processed before navigation
    // Navigate to root which will redirect to role-based dashboard
    setTimeout(() => {
      navigate('/', { replace: true })
    }, 100)
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      {/* Left Side - Login Form */}
      <div className="flex-1 flex flex-col justify-center px-4 sm:px-6 lg:px-20 xl:px-24">
        <div className="mx-auto w-full max-w-md">
          {/* Logo and Header */}
          <div className="mb-10">
            <div className="flex items-center mb-10">
              <img src="/logo.png" alt="Maxpine CRM" className="w-16 h-16 object-contain mr-2" />
              <span className="text-2xl font-bold text-neutral-900 leading-none"> Maxpine CRM</span>
            </div>
            
            
            <h1 className="text-3xl font-bold text-neutral-900 mb-2">Sign in to Maxpine CRM</h1>
            <p className="text-neutral-600 text-lg">to access Maxpine CRM</p>
            
            <div className="mt-4 flex items-center space-x-2">
              <div className="w-12 h-1 bg-primary rounded-full"></div>
              <div className="text-sm text-primary font-medium">Try smart sign-in</div>
            </div>
          </div>

          {/* Error Message */}
          {error && !error.includes('suspended') && (
            <div className="mb-6 p-4 bg-error-light border border-error-light rounded-lg flex items-start space-x-3">
              <svg className="w-5 h-5 text-error flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <p className="text-sm text-error-dark font-medium">{error}</p>
            </div>
          )}

          {/* Special Suspension Message */}
          {error && error.includes('suspended') && (
            <div className="mb-6 p-6 bg-error-light border-2 border-error rounded-xl">
              <div className="flex items-center space-x-3 mb-3">
                <div className="flex-shrink-0">
                  <svg className="w-8 h-8 text-error" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-error-dark">Account Suspended</h3>
                  <p className="text-sm text-error">Your access has been temporarily restricted</p>
                </div>
              </div>
              <div className="bg-white bg-opacity-50 p-4 rounded-lg">
                <p className="text-sm text-error-dark mb-2">
                  <strong>What this means:</strong>
                </p>
                <ul className="text-sm text-error space-y-1 ml-4">
                  <li>• You cannot access the CRM system</li>
                  <li>• All your sessions have been terminated</li>
                  <li>• Contact your administrator for assistance</li>
                </ul>
              </div>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={onSubmit} className="space-y-6">
            {/* Email Field with Floating Label */}
            <div className="relative">
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                className="w-full px-4 py-4 border border-neutral-300 rounded-lg text-neutral-900 placeholder-transparent focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-200 peer"
                placeholder="Email address"
                value={email}
                onChange={handleEmailChange}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => setEmailFocused(false)}
              />
              <label 
                htmlFor="email"
                className={`absolute left-4 transition-all duration-200 pointer-events-none ${
                  email || emailFocused 
                    ? '-top-2.5 text-sm text-primary bg-neutral-50 px-1' 
                    : 'top-4 text-neutral-500'
                }`}
              >
                Email address
              </label>
              
              {/* User Status Indicator */}
              <div className="absolute right-4 top-1/2 transform -translate-y-1/2">
                {userExists === true && (
                  <svg className="w-5 h-5 text-success" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                )}
                {userExists === false && (
                  <svg className="w-5 h-5 text-error" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
            </div>

            {/* Inline email error intentionally omitted; top banner shows errors */}

            {/* Password Field - Show only if user exists */}
            {userExists && (
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Password"
                  value={password}
                  onChange={(e) => {
                    const value = e.target.value
                    setPassword(value)
                    const error = validatePasswordLength(value)
                    setPasswordError(error)
                  }}
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  ref={passwordInputRef}
                  className={`w-full px-4 py-4 pr-12 border rounded-lg text-neutral-900 placeholder-transparent focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-200 ${
                    passwordError ? 'border-error focus:ring-error' : 'border-neutral-300'
                  }`}
                />
                <label 
                  htmlFor="password"
                  className={`absolute left-4 transition-all duration-200 pointer-events-none ${
                    password || passwordFocused 
                      ? '-top-2.5 text-sm text-primary bg-neutral-50 px-1' 
                      : 'top-4 text-neutral-500'
                  }`}
                >
                  Password
                </label>
                {passwordError && (
                  <p className="mt-1 text-xs text-error absolute -bottom-5 left-0" role="alert">
                    {passwordError}
                  </p>
                )}
                
                <button
                  type="button"
                  className="absolute right-4 top-1/2 transform -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.878L21 21" />
                    </svg>
                  ) : (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (userExists === true && password.length === 0)}
              className={`w-full py-4 px-6 rounded-lg font-semibold text-white focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-all duration-200 transform ${
                submitting || (userExists === true && password.length === 0)
                  ? 'bg-neutral-300 cursor-not-allowed'
                  : 'bg-primary hover:bg-primary-dark hover:shadow-lg hover:-translate-y-0.5'
              }`}
            >
              {submitting ? (
                <div className="flex items-center justify-center space-x-2">
                  <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Signing in...</span>
                </div>
              ) : (
                'Next'
              )}
            </button>
          </form>

          {/* Footer Links */}
          <div className="mt-8 text-center">
            <div className="flex flex-wrap justify-center items-center gap-4 text-sm">
              <Link to="/privacy" className="text-neutral-500 hover:text-primary transition-colors">
                Privacy Policy
              </Link>
              <span className="text-neutral-300">•</span>
              <Link to="/terms" className="text-neutral-500 hover:text-primary transition-colors">
                Terms of Service
              </Link>
              <span className="text-neutral-300">•</span>
              <Link to="/support" className="text-neutral-500 hover:text-primary transition-colors">
                Support
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Right Side - Enhanced Illustration */}
      <div className="hidden lg:block relative w-0 flex-1 bg-gradient-to-br from-primary-50 via-primary-100 to-primary-200">
        <div className="absolute inset-0 flex flex-col justify-center items-center p-12">
          {/* Enhanced Social Icons */}
          <div className="absolute top-6 right-6 flex flex-wrap gap-3">
            {/* Twitter/X */}
            <div className="w-10 h-10 bg-gradient-twitter rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.798-1.574 2.165-2.724-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.179 0-5.515 2.966-4.797 6.045-4.091-.205-7.719-2.165-10.148-5.144-1.29 2.213-.669 5.108 1.523 6.574-.806-.026-1.566-.247-2.229-.616-.054 2.281 1.581 4.415 3.949 4.89-.693.188-1.452.232-2.224.084.626 1.956 2.444 3.379 4.6 3.419-2.07 1.623-4.678 2.348-7.29 2.04 2.179 1.397 4.768 2.212 7.548 2.212 9.142 0 14.307-7.721 13.995-14.646.962-.695 1.797-1.562 2.457-2.549z"/>
              </svg>
            </div>
            {/* Instagram */}
            <div className="w-10 h-10 bg-gradient-instagram rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
              </svg>
            </div>
            {/* Facebook */}
            <div className="w-10 h-10 bg-gradient-facebook rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
              </svg>
            </div>
            {/* WhatsApp */}
            <div className="w-10 h-10 bg-gradient-whatsapp rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
              </svg>
            </div>
            {/* YouTube */}
            <div className="w-10 h-10 bg-gradient-youtube rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
              </svg>
            </div>
          </div>

          {/* Enhanced Main Illustration */}
          <div className="text-center mb-8">
            <div className="relative">
              {/* Main Dashboard Card */}
              <div className="w-96 h-72 bg-white rounded-2xl shadow-2xl p-8 mb-6 border border-neutral-100">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex space-x-2">
                    <div className="w-3 h-3 bg-error rounded-full"></div>
                    <div className="w-3 h-3 bg-warning rounded-full"></div>
                    <div className="w-3 h-3 bg-success rounded-full"></div>
                  </div>
                  <div className="text-xs text-neutral-400 font-medium">Maxpine CRM </div>
                </div>
                
                {/* Mock Dashboard Content */}
                <div className="space-y-4">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                      <div className="w-4 h-4 bg-primary rounded-full"></div>
                    </div>
                    <div className="flex-1">
                      <div className="h-2 bg-neutral-200 rounded w-full"></div>
                      <div className="h-1.5 bg-neutral-100 rounded w-3/4 mt-1"></div>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-success-light rounded-full flex items-center justify-center">
                      <div className="w-4 h-4 bg-success rounded-full"></div>
                    </div>
                    <div className="flex-1">
                      <div className="h-2 bg-neutral-200 rounded w-5/6"></div>
                      <div className="h-1.5 bg-neutral-100 rounded w-1/2 mt-1"></div>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-3 mt-6">
                    <div className="h-16 bg-gradient-to-br from-primary-50 to-primary-100 rounded-lg p-3">
                      <div className="w-6 h-6 bg-primary rounded mb-2"></div>
                      <div className="h-1 bg-primary-200 rounded w-full"></div>
                    </div>
                    <div className="h-16 bg-gradient-to-br from-success-light to-success-light rounded-lg p-3">
                      <div className="w-6 h-6 bg-success rounded mb-2"></div>
                      <div className="h-1 bg-success rounded w-full"></div>
                    </div>
                    <div className="h-16 bg-gradient-to-br from-primary-50 to-primary-100 rounded-lg p-3">
                      <div className="w-6 h-6 bg-primary rounded mb-2"></div>
                      <div className="h-1 bg-primary-200 rounded w-full"></div>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Security Badge */}
              <div className="absolute -right-6 -top-6 w-20 h-20 bg-gradient-primary rounded-full flex items-center justify-center shadow-xl">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>

              {/* Floating Elements */}
              <div className="absolute -left-4 top-4 w-12 h-12 bg-gradient-to-r from-warning to-warning-dark rounded-lg rotate-12 opacity-80"></div>
              <div className="absolute -left-2 bottom-8 w-8 h-8 bg-gradient-to-r from-error to-error-dark rounded-full opacity-60"></div>
              <div className="absolute -right-2 bottom-4 w-6 h-6 bg-gradient-to-r from-success to-success-dark rounded-lg rotate-45 opacity-70"></div>
            </div>
            
            <h2 className="text-3xl font-bold text-neutral-900 mb-4">Secure CRM Access</h2>
            <p className="text-neutral-600 mb-6 max-w-lg leading-relaxed">
              Advanced security with multi-factor authentication. Protect your business data and never lose access to your CRM system.
            </p>
            
           
          </div>
        </div>

        {/* Enhanced Copyright */}
        <div className="absolute bottom-8 left-8 right-8 text-center">
          <p className="text-sm text-neutral-500 mb-2">
            © 2025, Maxpine Technologies Pvt. Ltd. All Rights Reserved.
          </p>
        </div>
      </div>
    </div>
  )
}