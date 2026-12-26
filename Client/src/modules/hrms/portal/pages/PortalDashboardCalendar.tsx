import { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalDashboardWidgets, PortalPunchGeofence, PortalDpdpConfig } from '../types'
import PageHeader from '@shared/components/ui/PageHeader'
import FormField from '@shared/components/ui/FormField'
import { Button, Input, Select, Textarea } from '@shared/components/ui'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

interface HolidayItem {
  id: string
  name: string
  date: string
  is_optional?: boolean
}

export default function PortalDashboardCalendar() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateWidgets = useUpdatePortalSetting<'dashboard_widgets'>()
  const updateGeofence = useUpdatePortalSetting<'punch_geofence'>()
  const updateDpdp = useUpdatePortalSetting<'dpdp_config'>()

  const [widgets, setWidgets] = useState<PortalDashboardWidgets>({
    show_birthdays: true,
    show_anniversaries: true,
    show_new_joiners: true,
    show_who_is_on_leave: true,
    show_quick_links: true,
    show_holidays: true,
    show_latest_payslip: true,
  })

  const [geofence, setGeofence] = useState<PortalPunchGeofence>({
    enabled: false,
    site_name: 'Main Office',
    latitude: null,
    longitude: null,
    radius_meters: 250,
    max_accuracy_meters: 100,
    outside_policy: 'ALLOW_WITH_REASON',
  })

  const [dpdp, setDpdp] = useState<PortalDpdpConfig>({
    enabled: false,
    notice_version: '2026-1',
    notice_text: '',
  })

  const [holidays, setHolidays] = useState<HolidayItem[]>([])
  const [loadingHolidays, setLoadingHolidays] = useState(false)

  useEffect(() => {
    if (settings?.dashboard_widgets) setWidgets((p) => ({ ...p, ...settings.dashboard_widgets }))
    if (settings?.punch_geofence) setGeofence((p) => ({ ...p, ...settings.punch_geofence }))
    if (settings?.dpdp_config) setDpdp((p) => ({ ...p, ...settings.dpdp_config }))
  }, [settings])

  useEffect(() => {
    async function loadHolidays() {
      setLoadingHolidays(true)
      try {
        const res = await fetch(`${API_BASE_URL}/api/leaves/holidays`, { headers: getAuthHeaders() })
        if (res.ok) {
          const body = await res.json()
          setHolidays(Array.isArray(body.data) ? body.data : [])
        }
      } catch {
        setHolidays([])
      } finally {
        setLoadingHolidays(false)
      }
    }
    loadHolidays()
  }, [])

  const handleSaveAll = async () => {
    await Promise.all([
      updateWidgets.mutateAsync({ key: 'dashboard_widgets', value: widgets }),
      updateGeofence.mutateAsync({ key: 'punch_geofence', value: geofence }),
      updateDpdp.mutateAsync({ key: 'dpdp_config', value: dpdp }),
    ])
  }

  const saving = updateWidgets.isPending || updateGeofence.isPending || updateDpdp.isPending

  if (isLoading) {
    return <div className="p-8 text-center bg-white rounded-xl border border-neutral-200 text-xs text-neutral-500">Loading configuration...</div>
  }

  const WIDGET_ITEMS: Array<{ id: keyof PortalDashboardWidgets; label: string; desc: string; icon: string }> = [
    { id: 'show_birthdays', label: 'Celebrations (Privacy-Safe)', desc: 'Birthdays & work anniversaries (no birth year/age shown).', icon: 'fa-cake-candles' },
    { id: 'show_anniversaries', label: 'Work Anniversaries', desc: 'Highlight employee tenure milestones.', icon: 'fa-award' },
    { id: 'show_quick_links', label: 'Quick Action Shortcuts', desc: 'Tiles for Attendance, Leave, Pay, Helpdesk, Docs.', icon: 'fa-bolt' },
    { id: 'show_holidays', label: 'Upcoming Holidays', desc: 'Next approved holidays on employee Home.', icon: 'fa-calendar-star' },
    { id: 'show_latest_payslip', label: 'Latest Payslip Card', desc: 'Masked net pay card (tap to reveal 15s).', icon: 'fa-wallet' },
    { id: 'show_who_is_on_leave', label: 'Who is On Leave', desc: 'Show teammates on approved leave.', icon: 'fa-plane-departure' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard & Calendar"
        subtitle="Configure employee Home widgets, mobile punch geofencing, DPDP consent gate, and holidays."
        icon="fas fa-table-cells-large"
        actions={
          <Button size="sm" disabled={saving} onClick={handleSaveAll}>
            <i className={`fa-solid ${saving ? 'fa-circle-notch fa-spin' : 'fa-floppy-disk'} text-xs`} />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </Button>
        }
      />

      {/* Widgets */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <h2 className="text-sm font-semibold text-neutral-900">Home Dashboard Widgets</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WIDGET_ITEMS.map((item) => {
            const checked = Boolean(widgets[item.id] ?? true)
            return (
              <label key={item.id} className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer ${checked ? 'border-primary-500/30 bg-primary-50/15' : 'border-neutral-200'}`}>
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs shrink-0 ${checked ? 'bg-primary-600 text-white' : 'bg-neutral-100 text-neutral-400'}`}>
                    <i className={`fa-solid ${item.icon}`} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-neutral-900">{item.label}</div>
                    <p className="text-[11px] text-neutral-500">{item.desc}</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setWidgets((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                  className="w-4 h-4 rounded text-primary-600"
                />
              </label>
            )
          })}
        </div>
      </div>

      {/* Geofence Settings */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Punch Geofencing</h2>
            <p className="text-xs text-neutral-500">Restrict or require a reason for punches outside your office coordinates.</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={geofence.enabled}
              onChange={(e) => setGeofence({ ...geofence, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-primary-600"
            />
            <span>Enabled</span>
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <FormField label="Site Name">
            <Input value={geofence.site_name} onChange={(e) => setGeofence({ ...geofence, site_name: e.target.value })} />
          </FormField>
          <FormField label="Latitude">
            <Input type="number" step="any" value={geofence.latitude ?? ''} onChange={(e) => setGeofence({ ...geofence, latitude: e.target.value === '' ? null : Number(e.target.value) })} placeholder="e.g. 28.6139" />
          </FormField>
          <FormField label="Longitude">
            <Input type="number" step="any" value={geofence.longitude ?? ''} onChange={(e) => setGeofence({ ...geofence, longitude: e.target.value === '' ? null : Number(e.target.value) })} placeholder="e.g. 77.2090" />
          </FormField>
          <FormField label="Radius (meters)">
            <Input type="number" min={20} value={geofence.radius_meters} onChange={(e) => setGeofence({ ...geofence, radius_meters: Number(e.target.value) || 250 })} />
          </FormField>
          <FormField label="Outside Policy">
            <Select value={geofence.outside_policy} onChange={(e) => setGeofence({ ...geofence, outside_policy: e.target.value as PortalPunchGeofence['outside_policy'] })}>
              <option value="ALLOW_WITH_REASON">Allow with reason</option>
              <option value="WARN">Warn only</option>
              <option value="BLOCK">Block punch</option>
            </Select>
          </FormField>
        </div>
      </div>

      {/* DPDP Privacy Consent Gate */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">DPDP Privacy Notice & Consent Gate</h2>
            <p className="text-xs text-neutral-500">Require employees to accept the current privacy notice inside ESS Home.</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={dpdp.enabled}
              onChange={(e) => setDpdp({ ...dpdp, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-primary-600"
            />
            <span>Enforce Gate</span>
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <FormField label="Notice Version">
            <Input value={dpdp.notice_version} onChange={(e) => setDpdp({ ...dpdp, notice_version: e.target.value })} placeholder="2026-1" />
          </FormField>
          <div className="md:col-span-3">
            <FormField label="Privacy Notice Text">
              <Textarea rows={3} value={dpdp.notice_text} onChange={(e) => setDpdp({ ...dpdp, notice_text: e.target.value })} />
            </FormField>
          </div>
        </div>
      </div>

      {/* Live Holiday Preview */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs space-y-3">
        <h2 className="text-sm font-semibold text-neutral-900">Organization Holidays</h2>
        {loadingHolidays ? (
          <p className="text-xs text-neutral-400">Loading holidays...</p>
        ) : holidays.length === 0 ? (
          <p className="text-xs text-neutral-500">No holidays configured in Leaves → Holidays yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {holidays.map((h) => (
              <div key={h.id} className="p-3 rounded-lg border border-neutral-200 bg-neutral-50/60 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-neutral-800">{h.name}</div>
                  <span className="text-[10px] text-primary-600 font-medium">{h.is_optional ? 'Optional' : 'Company Holiday'}</span>
                </div>
                <span className="font-mono font-bold text-neutral-700">{h.date}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
