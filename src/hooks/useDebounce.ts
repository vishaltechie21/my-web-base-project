/**
 * Custom hook for debounced search
 * Provides debounced search functionality to improve performance
 */

import { useState, useEffect, useCallback } from 'react'

export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => {
      clearTimeout(handler)
    }
  }, [value, delay])

  return debouncedValue
}

export function useDebouncedCallback<T extends (...args: unknown[]) => unknown>(
  callback: T,
  delay: number
): T {
  const [debounceTimer, setDebounceTimer] = useState<NodeJS.Timeout | null>(null)

  const debouncedCallback = useCallback(
    (...args: Parameters<T>) => {
      if (debounceTimer) {
        clearTimeout(debounceTimer)
      }

      const newTimer = setTimeout(() => {
        callback(...args)
      }, delay)

      setDebounceTimer(newTimer)
    },
    [callback, delay, debounceTimer]
  ) as T

  useEffect(() => {
    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer)
      }
    }
  }, [debounceTimer])

  return debouncedCallback
}

export function useFilterPerformance() {
  const [isFiltering, setIsFiltering] = useState(false)
  const [filterTime, setFilterTime] = useState(0)
  const [lastFilterCount, setLastFilterCount] = useState(0)

  const startFiltering = useCallback(() => {
    setIsFiltering(true)
    const startTime = performance.now()
    return startTime
  }, [])

  const endFiltering = useCallback((startTime: number, resultCount: number) => {
    const endTime = performance.now()
    const duration = endTime - startTime
    
    setFilterTime(duration)
    setLastFilterCount(resultCount)
    setIsFiltering(false)
    
    return duration
  }, [])

  const getPerformanceMetrics = useCallback(() => {
    return {
      isFiltering,
      filterTime,
      lastFilterCount,
      performanceWarning: filterTime > 1000 // Warn if filtering takes more than 1 second
    }
  }, [isFiltering, filterTime, lastFilterCount])

  return {
    startFiltering,
    endFiltering,
    getPerformanceMetrics
  }
}
