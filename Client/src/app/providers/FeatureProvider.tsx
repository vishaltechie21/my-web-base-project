import { useEffect, useState, useCallback } from 'react'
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

  const useServerBundle = bundle !== null && isEnforcedAuthMode(bundle.auth_mode)

  const loadFeatures = useCallback(async () => {
    if (!user) {
      setFeatures([])
      setFeaturesLoading(false)
      return
    }

    if (useServerBundle && bundle) {
      setFeatures(bundle.features)
      setFeaturesLoading(false)
      return
    }

    if (features.length === 0) {
      setFeaturesLoading(true)
    }
    try {
      const userFeatures = await getUserFeatures(user)
      setFeatures(userFeatures)
    } catch (error) {
      console.error('Error loading features:', error)
      setFeatures([])
    } finally {
      setFeaturesLoading(false)
    }
  }, [user, useServerBundle, bundle, features.length])

  useEffect(() => {
    void loadFeatures()
  }, [loadFeatures])

  const checkFeature = (feature: CRMFeature): boolean => {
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
  }

  return (
    <FeatureContext.Provider
      value={{
        user,
        features,
        hasFeature: checkFeature,
        isLoading: loading || authLoading || featuresLoading
      }}
    >
      {children}
    </FeatureContext.Provider>
  )
}
