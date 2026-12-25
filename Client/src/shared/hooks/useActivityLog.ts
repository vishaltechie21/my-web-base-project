import { useCallback } from 'react'
import { useAuth } from '@core/auth/auth-context'
import { useSocketContext } from './useSocketContext'
import { readStoredSessionRaw } from '@core/http/api'

export type ActivityType = 'page_view' | 'action' | 'api_call' | 'login' | 'logout' | 'error'

// Module-level queue for batching logs across component instances
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const LOG_QUEUE: any[] = []
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let flushTimer: any = null
const BATCH_SIZE = 10
const FLUSH_INTERVAL = 10000 // 10 seconds

export const useActivityLog = () => {
  const { user, isAuthenticated } = useAuth()
  const { socket, isConnected } = useSocketContext()

  const flushLogs = useCallback(async () => {
    if (LOG_QUEUE.length === 0) return

    const activities = [...LOG_QUEUE]
    LOG_QUEUE.length = 0 // Clear queue
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }

    try {
      const savedSession = readStoredSessionRaw()
      if (!savedSession) return
      const { session_id } = JSON.parse(savedSession)

      if (isConnected && socket) {
        socket.emit('log-activity', {
          batch: true,
          session_id,
          activities
        });
      }
    } catch (error) {
      console.error('Failed to flush activity logs via socket:', error)
    }
  }, [socket, isConnected])

  const logActivity = useCallback(async (
    nameOrData: string | { name: string, type?: ActivityType, details?: unknown },
    type: ActivityType = 'action',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    details: any = {}
  ) => {
    if (!isAuthenticated || !user) return

    let activityName: string
    let activityType: ActivityType
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let activityDetails: any

    // Handle both positional and object arguments
    if (typeof nameOrData === 'object') {
      activityName = nameOrData.name
      activityType = nameOrData.type || 'action'
      activityDetails = nameOrData.details || {}
    } else {
      activityName = nameOrData
      activityType = type
      activityDetails = details
    }

    const logEntry = {
      activity_name: activityName,
      activity_type: activityType,
      details: activityDetails,
      timestamp: new Date().toISOString()
    }

    // HIGH PRIORITY: Immediate delivery via socket
    if (activityType === 'login' || activityType === 'logout') {
      if (isConnected && socket) {
        const savedSession = readStoredSessionRaw()
        const sessionId = savedSession ? JSON.parse(savedSession).session_id : null
        socket.emit('log-activity', { ...logEntry, session_id: sessionId });
      }
      return;
    }

    // Add to queue for batching
    LOG_QUEUE.push(logEntry)

    if (LOG_QUEUE.length >= BATCH_SIZE) {
      flushLogs()
    } else if (!flushTimer) {
      flushTimer = setTimeout(flushLogs, FLUSH_INTERVAL)
    }
  }, [user, isAuthenticated, flushLogs, socket, isConnected])

  return { logActivity, flushLogs }
}
