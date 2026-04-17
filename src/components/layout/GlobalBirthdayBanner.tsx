import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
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
      {visibleBirthdays.map((birthday) => (
        <div className="crm-birthday-banner-wrapper" key={birthday.id}>
          <article
          key={birthday.id}
          className="crm-birthday-banner"
        >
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
            <h2 className="crm-birthday-title">Happy Birthday!</h2>
            <p className="crm-birthday-name">{birthday.celebrant_name || birthday.title}</p>
            <p className="crm-birthday-message">{birthday.content}</p>
            <p className="crm-birthday-date">Posted on {format(new Date(birthday.created_at), 'dd MMM yyyy')}</p>
          </div>

          <div className="crm-birthday-graphics">
            <svg className="crm-birthday-glasses" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M22 30 L32 45 L32 60 M42 30 L32 45" stroke="#D4AF37" strokeWidth="2" fill="none" />
              <polygon points="12,10 32,30 22,30" fill="#F9E596" stroke="#D4AF37" />
              <polygon points="52,10 32,30 42,30" fill="#F9E596" stroke="#D4AF37" />
              <line x1="22" y1="60" x2="42" y2="60" stroke="#D4AF37" strokeWidth="3" />
            </svg>

            <svg className="crm-birthday-cake" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <ellipse cx="50" cy="90" rx="45" ry="10" fill="#E3D5B8" />
              <path d="M15 90 V60 Q50 75 85 60 V90 Z" fill="#FDFAF4" stroke="#D4AF37" strokeWidth="2" />
              <path d="M15 70 Q30 80 50 70 T85 70" fill="none" stroke="#D4AF37" strokeWidth="2" />
              <ellipse cx="50" cy="60" rx="35" ry="8" fill="#E3D5B8" stroke="#D4AF37" strokeWidth="2" />
              <path d="M25 60 V35 Q50 45 75 35 V60 Z" fill="#FDFAF4" stroke="#D4AF37" strokeWidth="2" />
              <path d="M25 45 Q35 55 50 45 T75 45" fill="none" stroke="#D4AF37" strokeWidth="2" />
              <ellipse cx="50" cy="35" rx="25" ry="6" fill="#FDFAF4" stroke="#D4AF37" strokeWidth="2" />
              <rect x="47" y="15" width="6" height="20" fill="#FFFFFF" stroke="#D4AF37" strokeWidth="1" />
              <path d="M50 5 Q53 10 50 15 Q47 10 50 5" fill="#FFB700" />
            </svg>
          </div>
          </article>
        </div>
      ))}
    </div>
  )

  if (!contentRootId || !portalTarget) {
    return bannerContent
  }

  return createPortal(bannerContent, portalTarget)
}
