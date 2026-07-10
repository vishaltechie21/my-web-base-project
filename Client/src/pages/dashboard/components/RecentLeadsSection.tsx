import React, { useState } from 'react'
import type { CrmUserProfile } from '../../../types/user'
import type { Database } from '../../../types/db'
import { getRoleBasedRoute } from '../../../utils/roleBasedRoutes'
import { formatDate } from '../../../utils/dateFormat'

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
  'bg-blue-500 text-white',
  'bg-purple-500 text-white',
  'bg-pink-500 text-white',
  'bg-amber-500 text-white',
  'bg-teal-500 text-white',
  'bg-indigo-500 text-white',
  'bg-rose-500 text-white'
]

const getSourceStyle = (source: string | null | undefined): string => {
  if (!source) return 'bg-gray-50 text-gray-600 border-gray-100'
  const src = source.toLowerCase()
  if (src.includes('website')) return 'bg-teal-50 text-teal-600 border border-teal-100'
  if (src.includes('facebook') || src.includes('meta')) return 'bg-blue-50 text-blue-600 border border-blue-100'
  if (src.includes('google')) return 'bg-amber-50 text-amber-600 border border-amber-100'
  if (src.includes('referral')) return 'bg-purple-50 text-purple-600 border border-purple-100'
  if (src.includes('linkedin')) return 'bg-indigo-50 text-indigo-600 border border-indigo-100'
  return 'bg-neutral-50 text-neutral-600 border border-neutral-200'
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
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 5

  if (!recentLeads) return null

  // Exclude qualified leads to show active pipeline leads
  const filteredLeads = recentLeads.filter(l => l.status !== 'Qualified')
  if (filteredLeads.length === 0) return null

  const totalPages = Math.ceil(filteredLeads.length / itemsPerPage)
  const paginatedLeads = filteredLeads.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  const handleLeadClick = (leadId: string) => {
    if (leadId) {
      navigate(`/leads/profile/${leadId}`)
    }
  }

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page)
    }
  }

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-base font-bold text-neutral-800 flex items-center gap-2">
              <i className="fas fa-user-friends text-neutral-500"></i>
              {isSupervisor ? 'Team Leads' : 'Recent Leads'}
            </h2>
            {isSupervisor && (
              <p className="text-[11px] text-neutral-400 font-medium mt-0.5">Latest leads in your team</p>
            )}
          </div>
          <button
            onClick={() => navigate(getRoleBasedRoute('/leads', profile?.role))}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50 transition-all cursor-pointer"
          >
            View All Leads
          </button>
        </div>

        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full min-w-[700px] text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-100 text-[10px] uppercase font-bold text-neutral-400 tracking-wider">
                <th className="pb-3 font-semibold">Lead Name</th>
                <th className="pb-3 font-semibold">Source</th>
                <th className="pb-3 font-semibold">Status</th>
                <th className="pb-3 font-semibold">Owner</th>
                <th className="pb-3 font-semibold">Created On</th>
                <th className="pb-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs font-medium text-neutral-600">
              {paginatedLeads.map((lead, index) => {
                const globalIndex = (currentPage - 1) * itemsPerPage + index
                const initials = (lead.full_name || 'N A')
                  .split(' ')
                  .map(n => n[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()

                const avatarColor = AVATAR_COLORS[globalIndex % AVATAR_COLORS.length]
                const owner = lead.assigned_user

                return (
                  <tr
                    key={lead.id}
                    className="hover:bg-neutral-50/50 cursor-pointer transition-colors duration-150 group"
                    onClick={() => handleLeadClick(lead.id)}
                  >
                    {/* Name */}
                    <td className="py-2">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${avatarColor}`}>
                          {initials}
                        </div>
                        <div>
                          <p className="font-bold text-neutral-800 group-hover:text-primary transition-colors">
                            {lead.full_name || 'Unnamed Lead'}
                          </p>
                          <p className="text-[10px] text-neutral-400 mt-0.5">{lead.company || 'Private Person'}</p>
                        </div>
                      </div>
                    </td>

                    {/* Source */}
                    <td className="py-2">
                      <span className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider ${getSourceStyle(lead.lead_source)}`}>
                        {lead.lead_source || 'Website'}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-2">
                      <span className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${getStatusStyle(lead.status)}`}>
                        {lead.status || 'New'}
                      </span>
                    </td>

                    {/* Owner */}
                    <td className="py-2">
                      {owner ? (
                        <div className="flex items-center gap-2">
                          {owner.profile_image ? (
                            <img
                              src={owner.profile_image}
                              alt={owner.name}
                              className="w-5 h-5 rounded-full object-cover border border-neutral-100"
                            />
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-neutral-200 text-neutral-500 flex items-center justify-center font-bold text-[8px]">
                              {owner.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span className="text-neutral-700 font-semibold">{owner.name}</span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-neutral-400 italic">Unassigned</span>
                      )}
                    </td>

                    {/* Created On */}
                    <td className="py-2 text-neutral-500 font-medium">
                      {formatDate(lead.created_at)}
                    </td>

                    {/* Actions */}
                    <td className="py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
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
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-neutral-100 pt-4 mt-6 text-xs text-neutral-400">
          <span>
            Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, filteredLeads.length)} of {filteredLeads.length} leads
          </span>

          <div className="flex items-center gap-1">
            {/* Prev Button */}
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="w-7 h-7 rounded-lg border border-neutral-200 flex items-center justify-center hover:bg-neutral-50 disabled:opacity-40 transition-all cursor-pointer"
            >
              <i className="fas fa-chevron-left text-[9px]"></i>
            </button>

            {/* Page Numbers */}
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
              // Simple pagination overflow logic: show first, last, and surrounding pages
              const isFirstOrLast = page === 1 || page === totalPages
              const isWithinRange = Math.abs(page - currentPage) <= 1

              if (isFirstOrLast || isWithinRange) {
                return (
                  <button
                    key={page}
                    onClick={() => handlePageChange(page)}
                    className={`w-7 h-7 rounded-lg font-semibold flex items-center justify-center transition-all cursor-pointer ${
                      currentPage === page
                        ? 'bg-primary text-white border border-primary'
                        : 'border border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    {page}
                  </button>
                )
              } else if (
                (page === 2 && currentPage > 3) ||
                (page === totalPages - 1 && currentPage < totalPages - 2)
              ) {
                return <span key={page} className="px-1 text-neutral-300 select-none">...</span>
              }
              return null
            })}

            {/* Next Button */}
            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="w-7 h-7 rounded-lg border border-neutral-200 flex items-center justify-center hover:bg-neutral-50 disabled:opacity-40 transition-all cursor-pointer"
            >
              <i className="fas fa-chevron-right text-[9px]"></i>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
