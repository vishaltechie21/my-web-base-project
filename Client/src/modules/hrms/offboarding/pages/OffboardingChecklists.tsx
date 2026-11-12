import { useEffect, useMemo, useState } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { OnboardingService } from '@hrms/onboarding/api/onboardingService'
import type { ChecklistItem, OffboardingChecklist } from '@hrms/types'
import Loader from '@shared/components/Loader'
import { PageBanner } from '@shared/components/ui/PageBanner'
import Swal from 'sweetalert2'

type ChecklistItemDraft = Omit<ChecklistItem, 'description'> & {
  description?: string
}

export default function OffboardingChecklists() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [checklists, setChecklists] = useState<OffboardingChecklist[]>([])
  const [name, setName] = useState('')
  const [isDefault, setIsDefault] = useState(true)
  const [items, setItems] = useState<ChecklistItem[]>([])
  const [itemDraft, setItemDraft] = useState<Omit<ChecklistItemDraft, 'id'>>({
    title: '',
    description: '',
    required: true,
    assignee_role: 'hr'
  })
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const organizationId = profile?.organization_id || profile?.id || ''

  useEffect(() => {
    if (!profile || !['administrator', 'organization'].includes(profile.role)) {
      return
    }

    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const service = new OnboardingService(profile)
        const data = await service.getOffboardingChecklists(organizationId)
        setChecklists(data)
        setIsDefault(data.length === 0)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load checklists')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [profile, organizationId])

  const canManage = profile && ['administrator', 'organization', 'hr'].includes(profile.role)

  const addItem = () => {
    if (!itemDraft.title.trim()) {
      setError('Checklist item title is required')
      return
    }

    const newItem: ChecklistItem = {
      id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2),
      title: itemDraft.title.trim(),
      description: itemDraft.description?.trim() || '',
      required: itemDraft.required,
      assignee_role: itemDraft.assignee_role
    }

    setItems((prev) => [...prev, newItem])
    setItemDraft({ title: '', description: '', required: true, assignee_role: 'hr' })
    setError(null)
  }

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }

  const resetForm = () => {
    setName('')
    setIsDefault(checklists.length === 0)
    setItems([])
    setItemDraft({ title: '', description: '', required: true, assignee_role: 'hr' })
    setEditingId(null)
  }

  const handleEdit = (checklist: OffboardingChecklist) => {
    setEditingId(checklist.id)
    setName(checklist.name)
    setIsDefault(checklist.is_default)
    setItems(checklist.items)
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDelete = async (checklistId: string) => {
    if (!profile) return
    const result = await Swal.fire({
      title: 'Delete Checklist?',
      text: 'Are you sure you want to delete this checklist? This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444'
    })
    if (!result.isConfirmed) return

    try {
      const service = new OnboardingService(profile)
      await service.deleteOffboardingChecklist(checklistId)
      const updated = await service.getOffboardingChecklists(organizationId)
      setChecklists(updated)
      if (editingId === checklistId) {
        resetForm()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete checklist')
    }
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!profile) return

    if (!name.trim()) {
      setError('Checklist name is required')
      return
    }

    if (items.length === 0) {
      setError('Add at least one checklist item')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const service = new OnboardingService(profile)
      if (editingId) {
        await service.updateOffboardingChecklist(editingId, {
          name: name.trim(),
          is_default: isDefault,
          items
        })
      } else {
        await service.createOffboardingChecklist(organizationId, {
          name: name.trim(),
          is_default: isDefault || checklists.length === 0,
          items
        })
      }
      const updated = await service.getOffboardingChecklists(organizationId)
      setChecklists(updated)
      resetForm()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save checklist')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSetDefault = async (checklistId: string) => {
    if (!profile) return
    try {
      const service = new OnboardingService(profile)
      await service.setDefaultOffboardingChecklist(organizationId, checklistId)
      const updated = await service.getOffboardingChecklists(organizationId)
      setChecklists(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update default checklist')
    }
  }

  const defaultChecklistId = useMemo(() => checklists.find((list) => list.is_default)?.id, [checklists])

  if (!canManage) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-ban text-error text-2xl" aria-hidden="true"></i>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
        <p className="text-sm sm:text-base text-neutral-600">Only Organization accounts can manage offboarding checklists.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Offboarding Checklists"
        titleSize="lg"
        subtitle="Create reusable templates and mark the default offboarding checklist."
        icon={<i className="fas fa-list-check" aria-hidden="true" />}
      />

      {error && (
        <div className="mb-4 sm:mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-sm text-error">
          <i className="fas fa-exclamation-circle mr-2" aria-hidden="true"></i>
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <form onSubmit={handleSubmit} className="bg-background-secondary border border-neutral-200 rounded-xl shadow-sm p-4 sm:p-6 space-y-5 sm:space-y-6">
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Checklist Name</label>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 sm:px-4 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900"
              placeholder="e.g., Exit Compliance Checklist"
              required
            />
          </div>

          <div className="flex items-center gap-3">
            <input
              id="default-checklist"
              type="checkbox"
              checked={isDefault || checklists.length === 0}
              onChange={(event) => setIsDefault(event.target.checked)}
              disabled={checklists.length === 0}
              className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
            />
            <label htmlFor="default-checklist" className="text-sm text-neutral-700 cursor-pointer">
              Set as default checklist
            </label>
          </div>

          <div className="rounded-lg border border-dashed border-neutral-300 p-3 sm:p-4 space-y-4">
            <p className="font-medium text-neutral-900 text-sm sm:text-base">Checklist Items</p>

            <div className="grid grid-cols-1 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1">Title</label>
                <input
                  type="text"
                  value={itemDraft.title}
                  onChange={(event) => setItemDraft((prev) => ({ ...prev, title: event.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900"
                  placeholder="e.g., Collect ID card"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1">Description</label>
                <textarea
                  value={itemDraft.description}
                  onChange={(event) => setItemDraft((prev) => ({ ...prev, description: event.target.value }))}
                  rows={2}
                  className="resize-none w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">Assignee Role</label>
                  <select
                    value={itemDraft.assignee_role}
                    onChange={(event) =>
                      setItemDraft((prev) => ({ ...prev, assignee_role: event.target.value as ChecklistItemDraft['assignee_role'] }))
                    }
                    className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900 bg-white"
                  >
                    <option value="hr">HR</option>
                    <option value="manager">Manager</option>
                    <option value="agent">Employee</option>
                  </select>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    id="item-required"
                    type="checkbox"
                    checked={itemDraft.required}
                    onChange={(event) => setItemDraft((prev) => ({ ...prev, required: event.target.checked }))}
                    className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                  />
                  <label htmlFor="item-required" className="text-sm text-neutral-700 cursor-pointer">
                    Required
                  </label>
                </div>
              </div>
              <button
                type="button"
                onClick={addItem}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/20 transition-colors cursor-pointer"
              >
                <i className="fas fa-plus" aria-hidden="true"></i>
                Add Item
              </button>
            </div>

            {items.length > 0 && (
              <div className="space-y-2">
                {items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-neutral-900 break-words">
                        {item.title}{' '}
                        {item.required && <span className="text-xs text-error font-normal">• Required</span>}
                      </p>
                      {item.description && <p className="text-xs text-neutral-600 break-words mt-0.5">{item.description}</p>}
                      <p className="text-xs text-neutral-500 capitalize mt-0.5">Assigned to: {item.assignee_role}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="shrink-0 text-xs font-medium text-error hover:underline cursor-pointer py-0.5"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
              disabled={submitting}
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-primary-dark disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <i className="fas fa-spinner fa-spin" aria-hidden="true"></i>
                  Saving...
                </>
              ) : (
                <>
                  <i className="fas fa-save" aria-hidden="true"></i>
                  Save Checklist
                </>
              )}
            </button>
          </div>
        </form>

        <div className="bg-background-secondary border border-neutral-200 rounded-xl shadow-sm p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-neutral-900">Existing Checklists</h2>
            <p className="text-xs sm:text-sm text-neutral-500">{checklists.length} template(s)</p>
          </div>

          {loading ? (
            <Loader embedded />
          ) : checklists.length === 0 ? (
            <div className="py-10 sm:py-12 text-center text-neutral-600">
              <p className="text-base sm:text-lg font-semibold text-neutral-800 mb-2">No checklists yet</p>
              <p className="text-sm">Create your first checklist using the form.</p>
            </div>
          ) : (
            <div className="space-y-3 sm:space-y-4">
              {checklists.map((checklist) => (
                <div key={checklist.id} className="border border-neutral-200 bg-white rounded-lg p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-neutral-900 text-sm sm:text-base break-words">
                        {checklist.name}{' '}
                        {checklist.is_default && (
                          <span className="ml-1.5 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                            Default
                          </span>
                        )}
                      </h3>
                      <p className="text-xs sm:text-sm text-neutral-500">{checklist.items.length} items</p>
                    </div>
                    {!checklist.is_default && (
                      <button
                        type="button"
                        onClick={() => handleSetDefault(checklist.id)}
                        className="self-start text-xs sm:text-sm text-primary hover:underline cursor-pointer shrink-0"
                      >
                        Set as default
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    <button
                      type="button"
                      onClick={() => handleEdit(checklist)}
                      className="text-xs bg-primary/10 text-primary px-2.5 py-1.5 rounded-md hover:bg-primary/20 cursor-pointer font-medium"
                    >
                      <i className="fas fa-edit mr-1"></i> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(checklist.id)}
                      className="text-xs bg-error/10 text-error px-2.5 py-1.5 rounded-md hover:bg-error/20 cursor-pointer font-medium"
                    >
                      <i className="fas fa-trash mr-1"></i> Delete
                    </button>
                  </div>
                  <div className="mt-3 space-y-1 text-xs sm:text-sm text-neutral-600">
                    {checklist.items.slice(0, 4).map((item) => (
                      <div key={item.id} className="flex items-center gap-2 min-w-0">
                        <i className="fas fa-circle text-[6px] text-neutral-400 shrink-0"></i>
                        <span className="truncate">{item.title}</span>
                      </div>
                    ))}
                    {checklist.items.length > 4 && (
                      <p className="text-xs text-neutral-500">+ {checklist.items.length - 4} more item(s)</p>
                    )}
                  </div>
                  {defaultChecklistId === checklist.id && (
                    <p className="mt-3 text-xs text-success">Currently selected as default checklist</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

