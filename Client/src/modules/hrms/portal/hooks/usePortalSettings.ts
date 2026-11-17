import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { PortalSettingsService } from '../api/portalSettingsService'
import type { PortalSettingsMap, PortalAuditLogEntry } from '../types'
import { toast } from 'sonner'

export const PORTAL_SETTINGS_QUERY_KEY = ['portal-settings'] as const
export const PORTAL_AUDIT_QUERY_KEY = ['portal-settings-audit'] as const

export function usePortalSettings() {
  const query = useQuery<PortalSettingsMap>({
    queryKey: PORTAL_SETTINGS_QUERY_KEY,
    queryFn: () => PortalSettingsService.getSettings(),
    staleTime: 5 * 60 * 1000, // 5 minutes
  })

  return query
}

export function useUpdatePortalSetting<K extends keyof PortalSettingsMap>() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ key, value }: { key: K; value: PortalSettingsMap[K] }) =>
      PortalSettingsService.updateSetting(key, value),
    onSuccess: (_, variables) => {
      toast.success(`Updated ${String(variables.key).replace(/_/g, ' ')} successfully`)
      queryClient.invalidateQueries({ queryKey: PORTAL_SETTINGS_QUERY_KEY })
      queryClient.invalidateQueries({ queryKey: PORTAL_AUDIT_QUERY_KEY })
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to update portal setting')
    },
  })
}

export function usePortalAuditLogs() {
  return useQuery<PortalAuditLogEntry[]>({
    queryKey: PORTAL_AUDIT_QUERY_KEY,
    queryFn: () => PortalSettingsService.getAuditLogs(),
    staleTime: 60 * 1000,
  })
}
