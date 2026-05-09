import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '../../hooks/useProfile'
import type { CRMFeature } from '../../types/user'
import { hasFeatureSync, getUserFeatures } from '../../utils/features'
import { FeatureContext } from './FeatureContext'

export function FeatureProvider({ children }: { children: ReactNode }) {
  const { data: user, loading } = useProfile()
  const [features, setFeatures] = useState<CRMFeature[]>([])
  const [featuresLoading, setFeaturesLoading] = useState(true)

  // Load features when user changes
  useEffect(() => {
    let mounted = true

    async function loadFeatures() {
      if (!user) {
        setFeatures([])
        setFeaturesLoading(false)
        return
      }

      setFeaturesLoading(true)
      try {
        const userFeatures = await getUserFeatures(user)
        if (mounted) {
          setFeatures(userFeatures)
        }
      } catch (error) {
        console.error('Error loading features:', error)
        if (mounted) {
          setFeatures([])
        }
      } finally {
        if (mounted) {
          setFeaturesLoading(false)
        }
      }
    }

    loadFeatures()

    return () => {
      mounted = false
    }
  }, [user])

  const checkFeature = (feature: CRMFeature): boolean => {
    return hasFeatureSync(user, feature, features)
  }

  return (
    <FeatureContext.Provider
      value={{
        user,
        features,
        hasFeature: checkFeature,
        isLoading: loading || featuresLoading
      }}
    >
      {children}
    </FeatureContext.Provider>
  )
}
