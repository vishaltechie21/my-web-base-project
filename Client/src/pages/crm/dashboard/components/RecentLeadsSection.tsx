import { useState } from 'react'
import type { CrmUserProfile } from '../../../../types/user'
import type { Database } from '../../../../types/db'
import { getRoleBasedRoute } from '../../../../utils/roleBasedRoutes'
import { formatDate } from '../../../../utils/dateFormat'
import DataTable, { type DataTableColumn } from '../../../../components/ui/DataTable'

type LeadRow = Database['public']['Tables']['leads']['Row'] & {
  assigned_user?: {
    id: string
    name: string
    email: string
    profile_image?: string | null
  } | null
}

interface RecentLeadsSectionProps {
  isSupervisor: boolean
  recentLeads: LeadRow[] | null
  navigate: (path: string) => void
  profile: CrmUserProfile | null
}

const AVATAR_COLORS = [
  'bg-teal-500 text-white',
  'bg-blue-500 text-white',
  'bg-emerald-500 text-white',
  'bg-indigo-500 text-white',
  'bg-purple-500 text-white',
  'bg-pink-500 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white'
]

const getSourceStyle = (source: string | null | undefined): string => {
  if (!source) return 'bg-neutral-50 text-neutral-600 border-neutral-100'
  const src = source.toLowerCase()
  if (src.includes('website')) return 'bg-teal-50 text-teal-600 border border-teal-100'
  if (src.includes('facebook') || src.includes('meta')) return 'bg-blue-50 text-blue-600 border border-blue-100'
  if (src.includes('google')) return 'bg-amber-50 text-amber-600 border border-amber-100'
  if (src.includes('referral')) return 'bg-purple-50 text-purple-600 border border-purple-100'
  if (src.includes('linkedin')) return 'bg-indigo-50 text-indigo-600 border border-indigo-100'
  return 'bg-emerald-50 text-emerald-600 border border-emerald-100' // Default green for manual/other
}

const getStatusStyle = (status: string | null | undefined): string => {
  if (!status) return 'bg-neutral-50 text-neutral-600'
  const stat = status.toLowerCase()
  if (stat === 'new' || stat === 'not contacted') return 'bg-blue-50 text-blue-600 border border-blue-100'
  if (stat === 'contacted') return 'bg-purple-50 text-purple-600 border border-purple-100'
  if (stat === 'qualified' || stat === 'proposal') return 'bg-emerald-50 text-emerald-600 border border-emerald-100'
  if (stat === 'negotiation') return 'bg-amber-50 text-amber-600 border border-amber-100'
  if (stat === 'unqualified' || stat === 'lost lead') return 'bg-rose-50 text-rose-600 border border-rose-100'
  return 'bg-neutral-100 text-neutral-800'
}

export default function RecentLeadsSection({
  isSupervisor,
  recentLeads,
  navigate,
  profile
}: RecentLeadsSectionProps) {

  if (!recentLeads) return null

  // Exclude qualified leads to show active pipeline leads
  const filteredLeads = recentLeads.filter(l => l.status !== 'Qualified')
  if (filteredLeads.length === 0) return null

  const handleLeadClick = (lead: LeadRow) => {
    if (lead?.id) {
      navigate(`/leads/profile/${lead.id}`)
    }
  }

  // 1. Column configuration matching the screenshot headers and icons
  const columns: DataTableColumn<LeadRow>[] = [
    {
      key: 'full_name',
      header: 'Name',
      icon: 'fa-user',
      render: (val, lead, index) => {
        const initials = (lead.full_name || 'N A')
          .split(' ')
          .map(n => n[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()

        const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length]

        return (
          <div className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${avatarColor}`}>
              {initials}
            </div>
            <div>
              <p className="font-bold text-neutral-800 group-hover:text-teal-600 transition-colors">
                {lead.full_name || 'Unnamed Lead'}
              </p>
              <p className="text-[10px] text-neutral-400 mt-0.5">{lead.company || 'Private Person'}</p>
            </div>
          </div>
        )
      }
    },
    {
      key: 'email',
      header: 'Email',
      icon: 'fa-envelope',
      render: (val) => (
        <span className="text-neutral-500 font-semibold">{val || '—'}</span>
      )
    },
    {
      key: 'phone',
      header: 'Phone',
      icon: 'fa-phone',
      render: (val) => (
        <span className="text-neutral-700 font-bold">{val || '—'}</span>
      )
    },
    {
      key: 'lead_source',
      header: 'Source',
      icon: 'fa-bullhorn',
      render: (val) => (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider ${getSourceStyle(val)}`}>
          <i className="fas fa-bullhorn text-[8px]" />
          {val || 'Manual Entry'}
        </span>
      )
    },
    {
      key: 'subsource',
      header: 'Subsources',
      icon: 'fa-tag',
      render: (val, lead) => (
        <span className="text-neutral-500 font-medium">{val || lead.phone || '—'}</span>
      )
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-info-circle',
      render: (val) => (
        <div className="flex flex-col">
          <span className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${getStatusStyle(val)} w-fit`}>
            {val || 'New'}
          </span>
          <span className="text-[9px] text-neutral-400 mt-1 font-bold">Total: 1</span>
        </div>
      )
    },
    {
      key: 'description',
      header: 'Description',
      icon: 'fa-align-left',
      render: (val) => (
        <span className="text-neutral-500 line-clamp-1 max-w-[120px] font-medium" title={val || ''}>
          <i className="fas fa-tag text-[9px] text-teal-500 mr-1.5" />
          {val || '—'}
        </span>
      )
    },
    {
      key: 'created_at',
      header: 'Created On',
      icon: 'fa-calendar',
      render: (val) => (
        <span className="text-neutral-500 font-medium">
          <i className="fas fa-calendar-alt text-[9px] text-neutral-400 mr-1.5" />
          {formatDate(val)}
        </span>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (_, lead) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => navigate(`/leads/profile/${lead.id}?tab=calls`)}
            className="w-7 h-7 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Call Lead"
          >
            <i className="fas fa-phone text-[10px]"></i>
          </button>
          <button
            onClick={() => navigate(`/leads/profile/${lead.id}?tab=timeline`)}
            className="w-7 h-7 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Message Lead"
          >
            <i className="fas fa-comment-alt text-[10px]"></i>
          </button>
          <button
            className="w-7 h-7 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 flex items-center justify-center transition-colors cursor-pointer"
            title="More Actions"
          >
            <i className="fas fa-ellipsis-v text-[10px]"></i>
          </button>
        </div>
      )
    }
  ]

  // 2. Bulk Actions Configuration
  const bulkActions = [
    {
      label: 'Assign Selected',
      onClick: (selected: LeadRow[]) => {
        alert(`Assigning ${selected.length} leads to an agent...`)
      },
      icon: 'fa-user-plus'
    },
    {
      label: 'Change Status',
      onClick: (selected: LeadRow[]) => {
        alert(`Changing status for ${selected.length} selected leads...`)
      },
      icon: 'fa-tasks'
    },
    {
      label: 'Delete Selected',
      onClick: (selected: LeadRow[]) => {
        if (confirm(`Are you sure you want to delete ${selected.length} leads?`)) {
          alert(`Deleted ${selected.length} leads.`)
        }
      },
      icon: 'fa-trash'
    }
  ]

  // 3. Right Header Component Actions
  const headerActions = (
    <button
      onClick={() => navigate(getRoleBasedRoute('/leads', profile?.role))}
      className="text-xs font-semibold px-3.5 py-2 rounded-xl border border-neutral-200 text-neutral-600 hover:bg-neutral-50 transition-all cursor-pointer bg-white"
    >
      View All Leads
    </button>
  )

  return (
    <DataTable<LeadRow>
      title={isSupervisor ? 'Team Leads' : 'Recent Leads'}
      subtitle={`Showing 1–${Math.min(5, filteredLeads.length)} of ${filteredLeads.length} leads`}
      data={filteredLeads}
      columns={columns}
      onRowClick={handleLeadClick}
      bulkActions={bulkActions}
      headerActions={headerActions}
      defaultItemsPerPage={5}
      itemsPerPageOptions={[5, 10, 20]}
      searchPlaceholder="Search leads..."
      searchKeys={['full_name', 'email', 'phone', 'lead_source', 'status']}
    />
  )
}
