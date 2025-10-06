import { useState, useEffect } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import type { Database } from '../../supabase/types/database.types'

type LeadRow = Database['public']['Tables']['leads']['Row']

export interface DashboardWidget {
  id: string
  title: string
  type: 'metric' | 'chart' | 'table' | 'list'
  data: unknown
  role: 'administrator' | 'super_admin' | 'sub_admin' | 'user'
  permissions?: string[]
}

/**
 * Dashboard configuration service for role-based widget visibility
 */
export class DashboardConfigService {
  private userRole: string | null = null

  constructor(userRole: string | null) {
    this.userRole = userRole
  }

  /**
   * Get available widgets for current user role
   */
  getAvailableWidgets(): DashboardWidget[] {
    if (!this.userRole) return []

    const allWidgets: DashboardWidget[] = [
      {
        id: 'metrics-overview',
        title: 'Key Metrics',
        type: 'metric',
        data: null,
        role: 'user'
      },
      {
        id: 'pipeline-overview',
        title: 'Sales Pipeline',
        type: 'chart',
        data: null,
        role: 'user'
      },
      {
        id: 'recent-tasks',
        title: 'My Tasks',
        type: 'list',
        data: null,
        role: 'user'
      },
      {
        id: 'team-overview',
        title: 'Team Members',
        type: 'table',
        data: null,
        role: 'sub_admin',
        permissions: ['view_analytics']
      },
      {
        id: 'organization-metrics',
        title: 'Organization Metrics',
        type: 'metric',
        data: null,
        role: 'super_admin',
        permissions: ['view_analytics']
      },
      {
        id: 'system-overview',
        title: 'System Overview',
        type: 'metric',
        data: null,
        role: 'administrator'
      }
    ]

    return allWidgets.filter(widget => this.canViewWidget(widget))
  }

  /**
   * Check if user can view specific widget
   */
  private canViewWidget(widget: DashboardWidget): boolean {
    if (!this.userRole) return false

    // Role hierarchy check
    const roleHierarchy = ['user', 'sub_admin', 'super_admin', 'administrator']
    const userRoleIndex = roleHierarchy.indexOf(this.userRole)
    const widgetRoleIndex = roleHierarchy.indexOf(widget.role)

    if (userRoleIndex < widgetRoleIndex) return false

    // Permission check if specified
    if (widget.permissions && widget.permissions.length > 0) {
      // This would need to be integrated with the actual permissions system
      // For now, we'll assume all permissions are granted
      return true
    }

    return true
  }

  /**
   * Get dashboard layout configuration
   */
  getDashboardLayout(): { [key: string]: { x: number; y: number; w: number; h: number } } {
    const widgets = this.getAvailableWidgets()
    const layout: { [key: string]: { x: number; y: number; w: number; h: number } } = {}

    widgets.forEach((widget, index) => {
      switch (widget.type) {
        case 'metric':
          layout[widget.id] = { x: (index % 4) * 3, y: 0, w: 3, h: 2 }
          break
        case 'chart':
          layout[widget.id] = { x: 0, y: 2, w: 6, h: 4 }
          break
        case 'list':
          layout[widget.id] = { x: 6, y: 2, w: 3, h: 4 }
          break
        case 'table':
          layout[widget.id] = { x: 0, y: 6, w: 9, h: 4 }
          break
      }
    })

    return layout
  }
}

/**
 * Hook to use dashboard configuration
 */
export function useDashboardConfig(userRole: string | null) {
  const [config, setConfig] = useState<DashboardConfigService | null>(null)

  useEffect(() => {
    setConfig(new DashboardConfigService(userRole))
  }, [userRole])

  return config
}
