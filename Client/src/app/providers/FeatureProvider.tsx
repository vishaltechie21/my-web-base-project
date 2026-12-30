import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import type { CRMFeature } from '@shared/types/user'
import { hasFeatureSync, getUserFeatures, checkFeatureMatching, validateFeatures } from '@shared/utils/features'
import { FeatureContext } from '@shared/hooks/FeatureContext'
import { useAuthorization } from '@core/auth/authorization-context'
import { isEnforcedAuthMode } from '@core/auth/authorizationService'

export function FeatureProvider({ children }: { children: ReactNode }) {
  const { data: user, loading } = useProfile()
  const { bundle, isLoading: authLoading } = useAuthorization()
  const [features, setFeatures] = useState<CRMFeature[]>(() => {
    if (user?.features && Array.isArray(user.features) && user.features.length > 0) {
      return validateFeatures(user.features as string[])
    }
    return []
  })
  const [featuresLoading, setFeaturesLoading] = useState(() => !user)

  const hasLoaded = useRef(features.length > 0)

  const useServerBundle = bundle !== null && isEnforcedAuthMode(bundle.auth_mode)

  const loadFeatures = useCallback(async () => {
    if (!user) {
      hasLoaded.current = false
      setFeatures([])
      setFeaturesLoading(false)
      return
    }

    if (useServerBundle && bundle) {
      setFeatures(bundle.features)
      setFeaturesLoading(false)
      return
    }

    if (!hasLoaded.current) {
      setFeaturesLoading(true)
    }
    try {
      const userFeatures = await getUserFeatures(user)
      setFeatures(userFeatures)
      hasLoaded.current = true
    } catch (error) {
      console.error('Error loading features:', error)
      setFeatures([])
    } finally {
      setFeaturesLoading(false)
    }
  }, [user, useServerBundle, bundle])

  useEffect(() => {
    void loadFeatures()
  }, [loadFeatures])

  const checkFeature = useCallback((feature: CRMFeature): boolean => {
    if (user?.role === 'administrator') return true
    if (user?.features && Array.isArray(user.features) && user.features.length > 0) {
      const fromProfile = checkFeatureMatching(
        validateFeatures(user.features as string[]),
        feature
      )
      if (fromProfile) return true
    }
    if (useServerBundle && bundle) {
      return checkFeatureMatching(bundle.features, feature)
    }
    return hasFeatureSync(user, feature, features)
  }, [user, features, useServerBundle, bundle])

  const isLoading = loading || authLoading || featuresLoading
  const value = useMemo(
    () => ({ user, features, hasFeature: checkFeature, isLoading }),
    [user, features, checkFeature, isLoading]
  )

  return (
    <FeatureContext.Provider value={value}>
      {children}
    </FeatureContext.Provider>
  )
}
