import React, { useState, useEffect } from 'react'
import { usePortalSettings, useUpdatePortalSetting } from '../hooks/usePortalSettings'
import type { PortalGeneralBranding } from '../types'
import { FormField } from '@shared/components/ui/FormField'
import PageHeader from '@shared/components/ui/PageHeader'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { toast } from 'sonner'

const COLOR_PRESETS = [
  { name: 'Teal (Default)', primary: '#20AE9B', secondary: '#0d9488' },
  { name: 'Ocean Blue', primary: '#2563eb', secondary: '#1d4ed8' },
  { name: 'Indigo', primary: '#4f46e5', secondary: '#4338ca' },
  { name: 'Emerald', primary: '#059669', secondary: '#047857' },
  { name: 'Sunset Amber', primary: '#d97706', secondary: '#b45309' },
  { name: 'Slate Dark', primary: '#334155', secondary: '#1e293b' },
]

export default function PortalGeneralBranding() {
  const { data: settings, isLoading } = usePortalSettings()
  const updateMutation = useUpdatePortalSetting<'general_branding'>()

  const [formData, setFormData] = useState<PortalGeneralBranding>({
    portal_name: 'Vishray Employee Portal',
    welcome_message: 'Welcome to your employee self-service workspace.',
    primary_color: '#20AE9B',
    secondary_color: '#0d9488',
    logo_url: '',
    support_email: 'support@vishray.app',
  })
  const [uploadingLogo, setUploadingLogo] = useState(false)

  useEffect(() => {
    if (settings?.general_branding) {
      setFormData(settings.general_branding)
    }
  }, [settings?.general_branding])

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingLogo(true)
    const toastId = toast.loading('Uploading portal logo...')

    try {
      const uploadFormData = new FormData()
      uploadFormData.append('file', file)

      const response = await fetch(`${API_BASE_URL}/api/upload`, {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
        },
        body: uploadFormData,
      })

      if (!response.ok) throw new Error('Logo upload failed')
      const result = await response.json()
      const url = result.url || result.data?.url || ''

      setFormData(prev => ({ ...prev, logo_url: url }))
      toast.success('Logo uploaded successfully', { id: toastId })
    } catch (err) {
      console.error('Logo upload error:', err)
      toast.error('Failed to upload logo', { id: toastId })
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await updateMutation.mutateAsync({
      key: 'general_branding',
      value: formData,
    })
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-neutral-200">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-primary mb-2" />
        <p className="text-xs text-neutral-500 font-medium">Loading branding settings...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="General & Branding"
        subtitle="Configure portal name, brand colors, company logo, and support contact details."
        icon="fas fa-paint-roller"
        actions={
          <button
            type="submit"
            form="portal-branding-form"
            disabled={updateMutation.isPending}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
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

      <form id="portal-branding-form" onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Form Fields */}
          <div className="lg:col-span-2 space-y-5 bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/80 shadow-2xs">
            <h2 className="text-sm font-semibold text-neutral-900 border-b border-neutral-100 pb-3">
              Portal Identity
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Portal Display Name" required hint="Appears on login and top portal bar.">
                <input
                  type="text"
                  value={formData.portal_name}
                  onChange={e => setFormData({ ...formData, portal_name: e.target.value })}
                  required
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  placeholder="e.g. Acme Employee Hub"
                />
              </FormField>

              <FormField label="Support Contact Email" required hint="Employees can reach this address for portal help.">
                <input
                  type="email"
                  value={formData.support_email}
                  onChange={e => setFormData({ ...formData, support_email: e.target.value })}
                  required
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  placeholder="hr@yourcompany.com"
                />
              </FormField>
            </div>

            <FormField label="Welcome Message Greeting" hint="Displayed on the employee home dashboard.">
              <textarea
                rows={3}
                value={formData.welcome_message}
                onChange={e => setFormData({ ...formData, welcome_message: e.target.value })}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-y"
                placeholder="e.g. Welcome to your employee self-service workspace."
              />
            </FormField>

            {/* Logo Upload */}
            <div className="border-t border-neutral-100 pt-4">
              <label className="text-xs font-semibold text-neutral-700 block mb-2">Portal Brand Logo</label>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-16 h-16 rounded-xl border border-neutral-200 bg-neutral-50 flex items-center justify-center overflow-hidden shrink-0">
                  {formData.logo_url ? (
                    <img src={formData.logo_url} alt="Portal Logo" className="w-full h-full object-contain p-1" />
                  ) : (
                    <i className="fa-solid fa-image text-neutral-300 text-2xl" />
                  )}
                </div>
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 transition-colors cursor-pointer border border-neutral-300/80">
                      <i className="fa-solid fa-cloud-arrow-up text-xs" />
                      <span>{uploadingLogo ? 'Uploading...' : 'Choose Logo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        disabled={uploadingLogo}
                        className="hidden"
                      />
                    </label>
                    {formData.logo_url && (
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, logo_url: '' }))}
                        className="text-xs text-error hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-neutral-400">Recommended: Square PNG or SVG with transparent background.</p>
                </div>
              </div>
            </div>

            {/* Color Palettes */}
            <div className="border-t border-neutral-100 pt-4 space-y-3">
              <label className="text-xs font-semibold text-neutral-700 block">Theme Accent Palette</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {COLOR_PRESETS.map(preset => {
                  const isSelected = formData.primary_color.toLowerCase() === preset.primary.toLowerCase()
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => setFormData({ ...formData, primary_color: preset.primary, secondary_color: preset.secondary })}
                      className={`flex items-center gap-2.5 p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary-50/20' : 'border-neutral-200 hover:border-neutral-300'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-md shrink-0 shadow-2xs" style={{ backgroundColor: preset.primary }} />
                      <span className="text-xs font-medium text-neutral-800 truncate">{preset.name}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={formData.primary_color}
                    onChange={e => setFormData({ ...formData, primary_color: e.target.value })}
                    className="w-8 h-8 rounded-lg border border-neutral-300 cursor-pointer p-0.5"
                  />
                  <span className="text-xs font-mono text-neutral-600 uppercase">{formData.primary_color}</span>
                </div>
                <span className="text-xs text-neutral-400">Custom Hex Code</span>
              </div>
            </div>
          </div>

          {/* Right Col: Live Preview Card */}
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs space-y-4 sticky top-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                <i className="fa-solid fa-eye text-primary" />
                <span>Live Preview</span>
              </h3>

              {/* Mock Header Card */}
              <div className="rounded-xl border border-neutral-200 p-4 bg-gradient-to-r from-neutral-50 to-white shadow-2xs space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-2xs"
                      style={{ backgroundColor: formData.primary_color }}
                    >
                      {formData.logo_url ? (
                        <img src={formData.logo_url} alt="" className="w-full h-full object-contain p-0.5 rounded-lg" />
                      ) : (
                        formData.portal_name.charAt(0) || 'V'
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-neutral-900 leading-none truncate max-w-[140px]">
                        {formData.portal_name}
                      </div>
                      <span className="text-[10px] text-neutral-400 font-medium">Self-Service</span>
                    </div>
                  </div>

                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                    style={{ backgroundColor: formData.primary_color }}
                  >
                    Active
                  </span>
                </div>

                <div className="text-xs text-neutral-600 bg-neutral-100/60 p-2.5 rounded-lg">
                  <p className="font-semibold text-neutral-800 text-[11px] mb-0.5">Welcome Banner:</p>
                  <p className="italic text-neutral-500 text-[11px] leading-relaxed">
                    "{formData.welcome_message || 'Welcome to your employee self-service workspace.'}"
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
