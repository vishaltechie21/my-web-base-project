import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { NoticeService } from '@hrms/notices/api/noticeService'
import type { Notice } from '@shared/types/hrms'
import type { CrmUserProfile } from '@shared/types/user'
import { format } from 'date-fns'
import './GlobalBirthdayBanner.css'
import VLogoLoader from '@shared/components/VLogoLoader'

interface GlobalBirthdayBannerProps {
  profile: CrmUserProfile
  organizationId: string | null
  contentRootId?: string
}

export const Balloon = ({ delay = 0, color = '#FF4D4D', className = '' }) => (
  <motion.div
    initial={{ y: '110vh', opacity: 0, x: -20 }}
    animate={{ 
      y: '-20vh', 
      opacity: [0, 1, 1, 0],
      x: [0, 80, -80, 40],
      rotate: [0, 20, -20, 10]
    }}
    transition={{ 
      duration: 15, 
      delay, 
      repeat: Infinity,
      ease: "linear"
    }}
    className={`fixed pointer-events-none z-[9998] ${className}`}
  >
    <svg width="50" height="65" viewBox="0 0 100 120">
      <defs>
        <radialGradient id={`balloon-grad-${delay}`} cx="40%" cy="40%" r="50%">
          <stop offset="0%" stopColor="#FFF" stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="50" rx="40" ry="50" fill={`url(#balloon-grad-${delay})`} />
      <path d="M50 100 Q40 110 50 120 Q60 110 50 100" fill={color} />
      <path d="M50 100 L50 180" stroke={color} strokeWidth="1" fill="none" opacity="0.5" />
    </svg>
  </motion.div>
)

export const Confetti = () => {
  const colors = ['#FF4D4D', '#FFD700', '#4CAF50', '#2196F3', '#9C27B0', '#FF9800']
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-[9998]">
      {[...Array(30)].map((_, i) => (
        <motion.div
          key={i}
          initial={{ 
            top: -20, 
            left: `${Math.random() * 100}%`,
            rotate: 0,
            opacity: 1 
          }}
          animate={{ 
            top: '110%',
            rotate: 720,
            x: [0, 40, -40, 0]
          }}
          transition={{ 
            duration: 5 + Math.random() * 5,
            repeat: Infinity,
            delay: Math.random() * 10,
            ease: "linear"
          }}
          className="absolute w-3 h-3 rounded-sm"
          style={{ backgroundColor: colors[i % colors.length] }}
        />
      ))}
    </div>
  )
}

const CurvyRibbon = ({ delay = 0, color = '#FF4D4D', className = '' }) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.8 }}
    animate={{ 
      opacity: [1, 1, 1],
      y: [0, -10, 0],
      rotate: [0, 5, -5, 0]
    }}
    transition={{ 
      duration: 4, 
      delay, 
      repeat: Infinity,
      ease: "easeInOut"
    }}
    className={`absolute pointer-events-none ${className}`}
  >
    <svg width="40" height="80" viewBox="0 0 40 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M20 0C30 15 10 25 20 40C30 55 10 65 20 80" stroke={color} strokeWidth="6" strokeLinecap="round" />
      <path d="M20 0C30 15 10 25 20 40C30 55 10 65 20 80" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.3" strokeDasharray="2 4" />
    </svg>
  </motion.div>
)

const PartyPopper = ({ delay = 0, className = '' }) => (
  <motion.div
    initial={{ scale: 0, rotate: -45 }}
    animate={{ 
      scale: [0, 1.2, 1],
      rotate: [0, 10, -10, 0]
    }}
    transition={{ 
      duration: 0.8, 
      delay, 
      type: "spring"
    }}
    className={`absolute pointer-events-none ${className}`}
  >
    <div className="relative">
      <i className="fas fa-gift text-3xl text-[#FF4D4D] opacity-80"></i>
      <motion.div
        animate={{ 
          y: [-10, -30],
          x: [-10, 10],
          opacity: [1, 0],
          scale: [0.5, 1.5]
        }}
        transition={{ duration: 1.5, repeat: Infinity, delay: delay + 0.5 }}
        className="absolute top-0 left-1/2"
      >
        <i className="fas fa-star text-yellow-400 text-xs"></i>
      </motion.div>
    </div>
  </motion.div>
)

export default function GlobalBirthdayBanner({
  profile,
  organizationId,
  contentRootId
}: GlobalBirthdayBannerProps) {
  const [birthdays, setBirthdays] = useState<Notice[]>([])
  const [loading, setLoading] = useState(true)
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set())
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!organizationId) {
      setBirthdays([])
      setLoading(false)
      return
    }

    const loadBirthdays = async () => {
      try {
        const noticeService = new NoticeService(profile)
        const birthdayItems = await noticeService.getActiveNotices(organizationId, 'birthday')
        setBirthdays(birthdayItems)
      } catch (error) {
        console.error('Error loading birthdays:', error)
      } finally {
        setLoading(false)
      }
    }

    loadBirthdays()
  }, [profile, organizationId])

  const visibleBirthdays = useMemo(
    () => birthdays.filter((birthday) => !dismissedIds.has(birthday.id)),
    [birthdays, dismissedIds]
  )

  useEffect(() => {
    if (!contentRootId || loading || visibleBirthdays.length === 0) {
      setPortalTarget(null)
      return
    }

    const root = document.getElementById(contentRootId)
    if (!root) {
      setPortalTarget(null)
      return
    }

    const anchor = document.createElement('div')
    anchor.setAttribute('data-birthday-anchor', 'true')

    const placeAnchor = () => {
      const heading = root.querySelector('h1')
      if (!heading) {
        if (!anchor.parentElement) {
          root.prepend(anchor)
        }
        return
      }

      const headerBlock =
        heading.closest('.justify-between') ||
        heading.closest('.mb-8') ||
        heading.closest('.mb-4') ||
        (Array.from(root.children).find((child) => child.contains(heading)) as HTMLElement | undefined) ||
        null

      if (headerBlock?.parentElement) {
        if (headerBlock.nextSibling !== anchor) {
          headerBlock.parentElement.insertBefore(anchor, headerBlock.nextSibling)
        }
        return
      }

      if (!anchor.parentElement) {
        root.prepend(anchor)
      }
    }

    placeAnchor()
    setPortalTarget(anchor)

    const observer = new MutationObserver(() => {
      placeAnchor()
    })

    observer.observe(root, { childList: true, subtree: true })

    return () => {
      observer.disconnect()
      if (anchor.parentElement) {
        anchor.parentElement.removeChild(anchor)
      }
    }
  }, [contentRootId, loading, visibleBirthdays.length])

  if (loading || visibleBirthdays.length === 0) {
    return null
  }

  const celebrationBackground = createPortal(
    <>
      <Confetti />
      <div className="fixed inset-0 pointer-events-none z-[9997]">
        <Balloon delay={0} color="#FF4D4D" className="left-[10%]" />
        <Balloon delay={3} color="#FFD700" className="left-[30%]" />
        <Balloon delay={1} color="#4CAF50" className="right-[10%]" />
        <Balloon delay={4} color="#2196F3" className="right-[30%]" />
      </div>
    </>,
    document.body
  )

  const bannerContent = (
    <div className="crm-birthday-banner-stack">
        <AnimatePresence>
          {visibleBirthdays.map((birthday) => (
            <motion.div 
              className="crm-birthday-banner-wrapper" 
              key={birthday.id}
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <article className="crm-birthday-banner">
                {/* Red Ribbon Ornament */}
                <div className="crm-birthday-ribbon-red crm-birthday-ribbon-tl" />
                <div className="crm-birthday-ribbon-red crm-birthday-ribbon-tr" />

                <button
                  type="button"
                  onClick={() => setDismissedIds((prev) => new Set(prev).add(birthday.id))}
                  className="crm-birthday-close"
                  aria-label="Dismiss"
                >
                  &times;
                </button>

                <CurvyRibbon delay={0.5} color="#FF4D4D" className="left-[12%] top-2" />
                <CurvyRibbon delay={1.5} color="#FF4D4D" className="right-[12%] bottom-2" />
                <CurvyRibbon delay={2.5} color="#FF4D4D" className="left-[45%] top-4" />
                
                {/* Filling empty spaces */}
                <CurvyRibbon delay={3.5} color="#FF4D4D" className="left-[32%] bottom-4" />
                <CurvyRibbon delay={4.5} color="#FF4D4D" className="right-[35%] top-2" />
                
                <motion.div
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 2 }}
                  className="absolute left-[38%] top-1/2 -translate-y-1/2 pointer-events-none"
                >
                  <i className="fas fa-balloon text-2xl text-[#2196F3] opacity-40"></i>
                </motion.div>

                <motion.div
                  initial={{ y: -20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 2.5 }}
                  className="absolute right-[30%] top-1/2 -translate-y-1/2 pointer-events-none"
                >
                  <i className="fas fa-balloon text-2xl text-[#4CAF50] opacity-40"></i>
                </motion.div>

                <PartyPopper delay={3} className="left-[35%] bottom-6" />
                <PartyPopper delay={4} className="right-[28%] top-6" />

                <div className="crm-birthday-profile-section">
                  <div className="crm-birthday-logo-inline">
                    <VLogoLoader size="xs" animate={false} />
                  </div>
                  <div className="crm-birthday-celebrant-photo">
                    <img 
                      src={birthday.image_url || "/logo.png"} 
                      alt="Celebrant" 
                      className="crm-birthday-photo-img"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/logo.png';
                      }}
                    />
                  </div>
                </div>

                <div className="crm-birthday-text">
                  <h2 className="crm-birthday-title">Happy Birthday!</h2>
                  <p className="crm-birthday-name">{birthday.celebrant_name || birthday.title}</p>
                  <p className="crm-birthday-message">Wishing you many blessings!</p>
                  {birthday.expires_at && (
                    <p className="crm-birthday-expiry">
                      Celebrate until: {format(new Date(birthday.expires_at), 'dd MMM yyyy')}
                    </p>
                  )}
                </div>

                <div className="crm-birthday-graphics">
                   <svg className="crm-birthday-cake-vibrant" viewBox="0 0 100 120" width="100">
                    <ellipse cx="50" cy="110" rx="45" ry="8" fill="#E3D5B8" />
                    <path d="M15 105 V80 Q50 95 85 80 V105 Z" fill="#2196F3" />
                    <ellipse cx="50" cy="80" rx="35" ry="8" fill="#42A5F5" />
                    <path d="M25 80 V55 Q50 65 75 55 V80 Z" fill="#F44336" />
                    <ellipse cx="50" cy="55" rx="25" ry="6" fill="#EF5350" />
                    <path d="M35 55 V35 Q50 45 65 30 V55 Z" fill="#FFC107" />
                    <ellipse cx="50" cy="35" rx="15" ry="4" fill="#FFD54F" />
                    <rect x="48" y="20" width="4" height="15" fill="#FFF" />
                    <motion.circle 
                      cx="50" cy="12" r="5" fill="#FF5722" 
                      animate={{ scale: [1, 1.4, 1], opacity: [0.8, 1, 0.8] }}
                      transition={{ duration: 0.6, repeat: Infinity }}
                    />
                  </svg>
                </div>
              </article>
            </motion.div>
          ))}
        </AnimatePresence>
        {celebrationBackground}
    </div>
  )

  if (!contentRootId || !portalTarget) {
    return bannerContent
  }

  return createPortal(bannerContent, portalTarget)
}
