import { useEffect, useState, useCallback } from 'react'
import { UserService } from '@shared/api/userService'
import type { CrmUserProfile } from '@shared/types/user'
import { mapToCrmUserProfile } from '@shared/types/user'
import { supabase } from '@core/supabase/client'
import { readStoredSessionRaw, withTimeout } from '@core/http/api'

import { AUTH_DETACHED_KEY, clearActiveTabSession, getStoredSession, USER_SESSION_KEY } from '@core/auth/sessionPersistence'

const PROFILE_TIMEOUT_MS = 10000
const ORG_TOKEN_TIMEOUT_MS = 8000

function isTabIsolated(): boolean {
  try {
    return (
      Boolean(sessionStorage.getItem(USER_SESSION_KEY)) ||
      sessionStorage.getItem(AUTH_DETACHED_KEY) === '1'
    )
  } catch {
    return false
  }
}

function clearBrokenSession() {
  try {
    clearActiveTabSession(getStoredSession()?.storageType ?? (isTabIsolated() ? 'session' : 'local'))
  } catch {
    // ignore
  }
}

function getInitialCachedProfile(): CrmUserProfile | null {
  try {
    const savedSession = readStoredSessionRaw()
    if (savedSession) {
      const parsed = JSON.parse(savedSession)
      if (parsed?.user_id) {
        return mapToCrmUserProfile({
          id: parsed.user_id,
          name: parsed.name,
          email: parsed.email,
          role: parsed.role,
          status: parsed.status,
          organization_id: parsed.organization_id || (parsed.role === 'organization' ? parsed.user_id : null),
          organization_token: parsed.organization_token,
          permissions: parsed.permissions,
          features: parsed.features,
          profile_image: parsed.profile_image,
          designation: parsed.designation,
          phone: parsed.phone,
        })
      }
    }
  } catch {
    // ignore
  }
  return null
}

// Shared module-level state across all useProfile consumers
let sharedProfile: CrmUserProfile | null = getInitialCachedProfile()
let sharedLoading = !sharedProfile
let sharedError: string | null = null
let inFlightFetch: Promise<CrmUserProfile | null> | null = null
let lastFetchedAt = 0
const PROFILE_TTL_MS = 60000

const subscribers = new Set<() => void>()

/**
 * Many screens reload when the profile object changes, so a refresh that brings
 * back the same details keeps the object they already have.
 */
function keepIfSame(next: CrmUserProfile | null): CrmUserProfile | null {
  return JSON.stringify(next) === JSON.stringify(sharedProfile) ? sharedProfile : next
}

function notifySubscribers() {
  subscribers.forEach((callback) => {
    try {
      callback()
    } catch (e) {
      console.error('Error notifying profile subscriber:', e)
    }
  })
}

export function invalidateProfileCache(): void {
  sharedProfile = keepIfSame(getInitialCachedProfile())
  lastFetchedAt = 0
  inFlightFetch = null
  UserService.clearCurrentUserProfileCache()
  notifySubscribers()
}

async function fetchSharedProfile(forceFresh = false): Promise<CrmUserProfile | null> {
  const isFresh = !forceFresh && sharedProfile && (Date.now() - lastFetchedAt < PROFILE_TTL_MS)
  if (isFresh) {
    return sharedProfile
  }

  if (inFlightFetch) {
    return inFlightFetch
  }

  inFlightFetch = (async () => {
    if (!sharedProfile) {
      sharedLoading = true
    }
    sharedError = null

    try {
      const savedSession = readStoredSessionRaw()
      let userId: string | null = null

      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession)
          userId = parsed.user_id
        } catch (e) {
          console.error('Error parsing session:', e)
          clearBrokenSession()
        }
      }

      if (!userId) {
        sharedProfile = null
        sharedLoading = false
        notifySubscribers()
        return null
      }

      // 10s timeout so a stalled request can never keep the spinner forever
      const user = await withTimeout(
        UserService.getCurrentUserProfile(forceFresh),
        PROFILE_TIMEOUT_MS,
        'Profile request',
      )
      if (!user) {
        sharedProfile = null
        sharedLoading = false
        notifySubscribers()
        return null
      }

      const profile: CrmUserProfile | null = mapToCrmUserProfile(user)

      if (profile && !profile.organization_token && profile.organization_id) {
        try {
          const { data: orgData, error: orgError } = await withTimeout(
            Promise.resolve(
              supabase
                .from('users')
                .select('organization_token')
                .eq('id', profile.organization_id)
                .single(),
            ),
            ORG_TOKEN_TIMEOUT_MS,
            'Organization token request',
          )
          if (!orgError && orgData?.organization_token) {
            profile.organization_token_inherited = orgData.organization_token
          }
        } catch (orgErr) {
          // Non-critical: never block the app because of this
          console.error('Error fetching org token inherited:', orgErr)
        }
      }

      sharedProfile = keepIfSame(profile)
      lastFetchedAt = Date.now()
      sharedError = null
      return sharedProfile
    } catch (e) {
      console.error('Profile loading error:', e)
      sharedError = e instanceof Error ? e.message : 'Failed to load profile'
      return null
    } finally {
      sharedLoading = false
      inFlightFetch = null
      notifySubscribers()
    }
  })()

  return inFlightFetch
}

// Global listeners for session changes
if (typeof window !== 'undefined') {
  window.addEventListener('sessionUpdated', () => {
    invalidateProfileCache()
    fetchSharedProfile(true)
  })

  window.addEventListener('storage', (e: StorageEvent) => {
    if (e.key === 'user_session' && !isTabIsolated()) {
      invalidateProfileCache()
      fetchSharedProfile(true)
    }
  })
}

export function useProfile() {
  const [data, setData] = useState<CrmUserProfile | null>(sharedProfile)
  const [loading, setLoading] = useState<boolean>(sharedProfile ? false : sharedLoading)
  const [error, setError] = useState<string | null>(sharedError)

  const syncState = useCallback(() => {
    setData(sharedProfile)
    setLoading(sharedLoading)
    setError(sharedError)
  }, [])

  useEffect(() => {
    subscribers.add(syncState)

    // Trigger single deduplicated fetch if not yet fetched or stale
    fetchSharedProfile()

    return () => {
      subscribers.delete(syncState)
    }
  }, [syncState])

  return { data, loading, error, refetch: () => fetchSharedProfile(true) }
}