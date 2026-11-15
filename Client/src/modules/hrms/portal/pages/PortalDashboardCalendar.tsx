import { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalDashboardWidgets } from '../types'
import PageHeader from '@shared/components/ui/PageHeader'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

interface HolidayItem {
  id: string
  name: string
  date: string
  type?: string
}

export default function PortalDashboardCalendar() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'dashboard_widgets'>()

  const [widgets, setWidgets] = useState<PortalDashboardWidgets>({
    show_birthdays: true,
    show_anniversaries: true,
    show_new_joiners: true,
    show_who_is_on_leave: true,
    show_quick_links: true,
    show_holidays: true,
  })

  const [holidays, setHolidays] = useState<HolidayItem[]>([])
  const [loadingHolidays, setLoadingHolidays] = useState(false)

  useEffect(() => {
    if (settings?.dashboard_widgets) {
      setWidgets(settings.dashboard_widgets)
    }
  }, [settings?.dashboard_widgets])

  useEffect(() => {
    async function loadHolidays() {
      setLoadingHolidays(true)
      try {
        const response = await fetch(`${API_BASE_URL}/api/holidays`, {
          headers: getAuthHeaders(),
        })
        if (response.ok) {
          const res = await response.json()
          setHolidays(res.data || res || [])
        }
      } catch (_e) {
        // Fallback default holidays
        setHolidays([
          { id: '1', name: 'New Year Day', date: '2026-01-01', type: 'Public Holiday' },
          { id: '2', name: 'Republic Day', date: '2026-01-26', type: 'National Holiday' },
          { id: '3', name: 'Holi', date: '2026-03-04', type: 'Festival' },
          { id: '4', name: 'Independence Day', date: '2026-08-15', type: 'National Holiday' },
          { id: '5', name: 'Diwali', date: '2026-11-08', type: 'Festival' },
        ])
      } finally {
        setLoadingHolidays(false)
      }
    }
    loadHolidays()
  }, [])

  const handleToggleWidget = (key: keyof PortalDashboardWidgets) => {
    setWidgets(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const handleSave = async () => {
    await updateMutation.mutateAsync({
      key: 'dashboard_widgets',
      value: widgets,
    })
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading widgets & calendar settings...</p>
      </div>
    )
  }

  const WIDGET_ITEMS: Array<{ id: keyof PortalDashboardWidgets; label: string; desc: string; icon: string }> = [
    { id: 'show_birthdays', label: 'Upcoming Birthdays', desc: 'Highlights colleagues celebrating birthdays this week.', icon: 'fa-cake-candles' },
    { id: 'show_anniversaries', label: 'Work Anniversaries', desc: 'Congratulate team members hitting work milestones.', icon: 'fa-award' },
    { id: 'show_new_joiners', label: 'New Joiners Spotlight', desc: 'Welcomes recent additions to the organization.', icon: 'fa-user-plus' },
    { id: 'show_who_is_on_leave', label: 'Who is On Leave Today', desc: 'Shows teammates away on approved leave today.', icon: 'fa-plane-departure' },
    { id: 'show_quick_links', label: 'Quick Action Shortcuts', desc: 'One-click buttons: Apply Leave, Raise Ticket, View Documents.', icon: 'fa-bolt' },
    { id: 'show_holidays', label: 'Upcoming Holidays Widget', desc: 'Shows next approved company holidays on the home feed.', icon: 'fa-calendar-star' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard & Calendar"
        subtitle="Toggle employee self-service dashboard widgets and holiday schedules."
        icon="fas fa-table-cells-large"
        actions={
          <button
            type="button"
            onClick={handleSave}
            disabled={updateMutation.isPending}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {updateMutation.isPending ? (
              <>
                <i className="fa-solid fa-circle-notch fa-spin text-xs" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <i className="fa-solid fa-floppy-disk text-xs" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        }
      />

      {/* 1. Widgets Switcher */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Dashboard Widgets</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Toggle social and operational cards shown on the employee home screen.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WIDGET_ITEMS.map(item => {
            const isChecked = widgets[item.id]
            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                  isChecked ? 'border-primary/30 bg-primary-50/10' : 'border-neutral-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs shrink-0 ${
                      isChecked ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-400'
                    }`}
                  >
                    <i className={`fa-solid ${item.icon}`} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-neutral-900">{item.label}</div>
                    <p className="text-[11px] text-neutral-500 leading-normal">{item.desc}</p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleWidget(item.id)}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
            )
          })}
        </div>
      </div>

      {/* 2. Holiday Calendar Integration Preview */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Holiday Calendar</h2>
          <p className="text-xs text-neutral-500 mt-0.5">Approved holidays visible to employees on their portal calendar.</p>
        </div>

        {loadingHolidays ? (
          <div className="py-6 text-center text-xs text-neutral-400">Loading holidays...</div>
        ) : holidays.length === 0 ? (
          <div className="py-6 text-center text-xs text-neutral-400">No holidays scheduled for this calendar year.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {holidays.map(h => (
              <div key={h.id} className="p-3 rounded-lg border border-neutral-200 bg-neutral-50/60 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-neutral-800">{h.name}</div>
                  <span className="text-[10px] text-teal-600 font-medium">{h.type || 'Company Holiday'}</span>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-bold text-neutral-700">{h.date}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
