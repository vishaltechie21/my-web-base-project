import { createContext } from 'react'
import type { CrmUserProfile, CRMFeature } from '@shared/types/user'

export interface FeatureContextType {
  user: CrmUserProfile | null
  features: CRMFeature[]
  hasFeature: (feature: CRMFeature) => boolean
  isLoading: boolean
}

export const FeatureContext = createContext<FeatureContextType | undefined>(undefined)
