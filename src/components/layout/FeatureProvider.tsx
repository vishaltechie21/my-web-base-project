import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile, CRMFeature } from '../../types/user'
import { hasFeatureSync, getUserFeatures } from '../../utils/features'

interface FeatureContextType {
  user: CrmUserProfile | null
  features: CRMFeature[]
  hasFeature: (feature: CRMFeature) => boolean
  isLoading: boolean
}

const FeatureContext = createContext<FeatureContextType | undefined>(undefined)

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

export function useFeatures() {
  const context = useContext(FeatureContext)
  if (context === undefined) {
    throw new Error('useFeatures must be used within a FeatureProvider')
  }
  return context
}

