import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { NoticeService } from '../../services/noticeService'
import type { Notice } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import { format } from 'date-fns'
import './GlobalBirthdayBanner.css'

interface GlobalBirthdayBannerProps {
  profile: CrmUserProfile
  organizationId: string | null
  contentRootId?: string
}

const Balloon = ({ delay = 0, color = '#D4AF37', className = '' }) => (
  <motion.div
    initial={{ y: 200, opacity: 0, x: -20 }}
    animate={{ 
      y: -600, 
      opacity: [0, 1, 1, 0],
      x: [0, 40, -40, 20],
      rotate: [0, 10, -10, 5]
    }}
    transition={{ 
      duration: 15, 
      delay, 
      repeat: Infinity,
      ease: "linear"
    }}
    className={`absolute pointer-events-none z-1 ${className}`}
  >
    <svg width="40" height="50" viewBox="0 0 100 120">
      <defs>
        <radialGradient id={`balloon-grad-${delay}`} cx="40%" cy="40%" r="50%">
          <stop offset="0%" stopColor="#FFF" stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="50" rx="40" ry="50" fill={`url(#balloon-grad-${delay})`} />
      <path d="M50 100 Q40 110 50 120 Q60 110 50 100" fill={color} />
      <path d="M50 100 L50 150" stroke={color} strokeWidth="1" fill="none" />
    </svg>
  </motion.div>
)

const Confetti = () => {
  const colors = ['#D4AF37', '#B8860B', '#F9E596', '#E3D5B8']
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {[...Array(20)].map((_, i) => (
        <motion.div
          key={i}
          initial={{ 
            top: -20, 
            left: `${Math.random() * 100}%`,
            rotate: 0,
            opacity: 1 
          }}
          animate={{ 
            top: '120%',
            rotate: 720,
            x: [0, 20, -20, 0]
          }}
          transition={{ 
            duration: 3 + Math.random() * 4,
            repeat: Infinity,
            delay: Math.random() * 5,
            ease: "linear"
          }}
          className="absolute w-2 h-2 rounded-full"
          style={{ backgroundColor: colors[i % colors.length] }}
        />
      ))}
    </div>
  )
}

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

  useEffect(() => {
    if (!contentRootId) {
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

      const headerSection = heading.closest('.mb-8') as HTMLElement | null
      const headerBlock =
        headerSection ||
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
  }, [contentRootId])

  const visibleBirthdays = useMemo(
    () => birthdays.filter((birthday) => !dismissedIds.has(birthday.id)),
    [birthdays, dismissedIds]
  )

  if (loading || visibleBirthdays.length === 0) {
    return null
  }

  const bannerContent = (
    <div className="crm-birthday-banner-stack">
      <AnimatePresence>
        {visibleBirthdays.map((birthday) => (
          <motion.div 
            className="crm-birthday-banner-wrapper" 
            key={birthday.id}
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <article className="crm-birthday-banner">
              <Confetti />
              
              <div className="crm-birthday-decorations">
                <Balloon delay={0} color="#D4AF37" className="left-10" />
                <Balloon delay={2} color="#B8860B" className="left-[20%]" />
                <Balloon delay={4} color="#F9E596" className="right-[15%]" />
                <Balloon delay={1} color="#E3D5B8" className="right-5" />
              </div>

              <button
                type="button"
                onClick={() => setDismissedIds((prev) => new Set(prev).add(birthday.id))}
                className="crm-birthday-close"
                aria-label="Dismiss birthday banner"
                title="Dismiss"
              >
                &times;
              </button>

              <div className="crm-birthday-corner crm-birthday-corner-tl" />
              <div className="crm-birthday-corner crm-birthday-corner-tr" />
              <div className="crm-birthday-corner crm-birthday-corner-bl" />
              <div className="crm-birthday-corner crm-birthday-corner-br" />

              <div className="crm-birthday-logo">
                <img src="/logo.png" alt="Maxpine Group logo" className="crm-birthday-logo-image w-12 h-12 object-cover" />
              </div>

              <div className="crm-birthday-text">
                <motion.h2 
                  className="crm-birthday-title"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                >
                  Happy Birthday!
                </motion.h2>
                <motion.p 
                  className="crm-birthday-name"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                >
                  {birthday.celebrant_name || birthday.title}
                </motion.p>
                <p className="crm-birthday-message">{birthday.content}</p>
                <p className="crm-birthday-date">Posted on {format(new Date(birthday.created_at), 'dd MMM yyyy')}</p>
              </div>

              <div className="crm-birthday-graphics">
                <motion.div
                  initial={{ rotate: -15, scale: 0.8, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  transition={{ delay: 0.7, type: "spring" }}
                  className="flex items-end gap-2"
                >
                  <svg className="crm-birthday-popper" viewBox="0 0 64 64" width="50">
                    <path d="M10 50 L25 35 L40 50 Z" fill="#D4AF37" />
                    <motion.g
                      animate={{ 
                        scale: [1, 1.2, 1],
                        opacity: [0, 1, 0],
                        y: [0, -40, -60],
                        x: [0, 20, 30]
                      }}
                      transition={{ duration: 2, repeat: Infinity }}
                    >
                      <circle cx="50" cy="10" r="2" fill="#D4AF37" />
                      <rect x="40" y="20" width="4" height="2" fill="#B8860B" />
                      <circle cx="30" cy="5" r="3" fill="#F9E596" />
                    </motion.g>
                  </svg>

                  <svg className="crm-birthday-cake" viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                    <defs>
                      <linearGradient id="gold-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#D4AF37" />
                        <stop offset="50%" stopColor="#F9E596" />
                        <stop offset="100%" stopColor="#B8860B" />
                      </linearGradient>
                    </defs>
                    <ellipse cx="50" cy="100" rx="45" ry="10" fill="#E3D5B8" />
                    {/* Bottom Tier */}
                    <path d="M15 100 V75 Q50 90 85 75 V100 Z" fill="#FFF" stroke="url(#gold-grad)" strokeWidth="2" />
                    <ellipse cx="50" cy="75" rx="35" ry="8" fill="#FFF" stroke="url(#gold-grad)" strokeWidth="2" />
                    {/* Top Tier */}
                    <path d="M25 75 V50 Q50 60 75 50 V75 Z" fill="#FFF" stroke="url(#gold-grad)" strokeWidth="2" />
                    <ellipse cx="50" cy="50" rx="25" ry="6" fill="#FFF" stroke="url(#gold-grad)" strokeWidth="2" />
                    {/* Candle */}
                    <rect x="47" y="30" width="6" height="20" fill="#FFF" stroke="#D4AF37" />
                    <motion.path 
                      d="M50 15 Q55 25 50 30 Q45 25 50 15" 
                      fill="#FFB700"
                      animate={{ scale: [1, 1.2, 1], opacity: [0.8, 1, 0.8] }}
                      transition={{ duration: 1, repeat: Infinity }}
                    />
                  </svg>
                </motion.div>
              </div>
            </article>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )

  if (!contentRootId || !portalTarget) {
    return bannerContent
  }

  return createPortal(bannerContent, portalTarget)
}
