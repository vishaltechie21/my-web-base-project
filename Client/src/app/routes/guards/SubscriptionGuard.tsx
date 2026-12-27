import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import type { OrgSubscription } from '@shared/types/subscription'
import { daysRemaining } from '@shared/utils/subscriptionUtils'
import { useAuth } from '@core/auth/auth-context'
import { clearActiveTabSession, getStoredSession } from '@core/auth/sessionPersistence'
import { useProfile } from '@shared/hooks/useProfile'

export default function SubscriptionGuard({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile()
  const { signOut } = useAuth()
  const [subscription, setSubscription] = useState<OrgSubscription | null>(null)
  const [dismissedReminder, setDismissedReminder] = useState(false)

  useEffect(() => {
    let isMounted = true
    async function loadSubscription(): Promise<void> {
      if (profile?.role !== 'organization') {
        setSubscription(null)
        return
      }
      try {
        const details = await SubscriptionService.getMySubscription()
        if (isMounted) {
          setSubscription(details.subscription)
        }
      } catch {
        if (isMounted) {
          setSubscription(null)
        }
      }
    }
    void loadSubscription()
    return () => {
      isMounted = false
    }
  }, [profile?.id, profile?.role])

  useEffect(() => {
    if (!subscription) return
    const reminderKey = `subscription-reminder-dismissed:${subscription.id}:${subscription.end_date}`
    setDismissedReminder(localStorage.getItem(reminderKey) === '1')
  }, [subscription])

  useEffect(() => {
    if (subscription?.status !== 'frozen') return
    const timer = window.setTimeout(() => {
      void signOut().catch(() => {
        clearActiveTabSession(getStoredSession()?.storageType ?? null)
        window.dispatchEvent(new CustomEvent('sessionUpdated'))
      })
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [signOut, subscription?.status])

  const banner = useMemo(() => {
    if (!subscription) return null
    if (subscription.status === 'grace') {
      const graceDaysLeft = Math.max(0, daysRemaining(subscription.grace_end_date))
      return {
        tone: 'warning' as const,
        title: 'Subscription expired',
        text: `Grace access is active. ${graceDaysLeft} days remain before account freeze.`,
        dismissible: false,
      }
    }
    if (subscription.status === 'active') {
      const daysLeft = daysRemaining(subscription.end_date)
      if (daysLeft <= 7 && !dismissedReminder) {
        return {
          tone: 'info' as const,
          title: 'Subscription renewal reminder',
          text: `${Math.max(0, daysLeft)} days remain on your subscription.`,
          dismissible: true,
        }
      }
    }
    return null
  }, [dismissedReminder, subscription])

  function dismissReminder(): void {
    if (!subscription) return
    const reminderKey = `subscription-reminder-dismissed:${subscription.id}:${subscription.end_date}`
    localStorage.setItem(reminderKey, '1')
    setDismissedReminder(true)
  }

  if (subscription?.status === 'frozen') {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-neutral-950/80 p-6 text-white">
        <div className="w-full max-w-md rounded-lg bg-white p-6 text-center text-neutral-900 shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-error/10 text-error">
            <i className="fas fa-lock text-xl" />
          </div>
          <h1 className="mt-4 text-2xl font-bold">Account Frozen</h1>
          <p className="mt-2 text-sm text-neutral-500">Your subscription grace period has ended. You are being signed out.</p>
        </div>
      </div>
    )
  }

  return (
    <>
      {banner && (
        <div className={`sticky top-0 z-[120] flex items-center justify-between gap-4 border-b px-5 py-3 text-sm shadow-sm ${banner.tone === 'warning' ? 'border-warning/30 bg-warning/10 text-warning' : 'border-primary/20 bg-primary/10 text-primary-700'}`}>
          <div>
            <span className="font-bold capitalize">{banner.title}</span>
            <span className="ml-2">{banner.text}</span>
          </div>
          {banner.dismissible && (
            <button type="button" onClick={dismissReminder} className="rounded-md p-1 opacity-70 hover:bg-white/60 hover:opacity-100" aria-label="Dismiss renewal reminder">
              <i className="fas fa-times" />
            </button>
          )}
        </div>
      )}
      {children}
    </>
  )
}
