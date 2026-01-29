import { useContext } from 'react'
import { FeatureContext } from '../components/layout/FeatureProvider'

export function useFeatures() {
  const context = useContext(FeatureContext)
  if (context === undefined) {
    throw new Error('useFeatures must be used within a FeatureProvider')
  }
  return context
}
