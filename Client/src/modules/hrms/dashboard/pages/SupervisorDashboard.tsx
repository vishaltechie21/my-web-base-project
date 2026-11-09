import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CrmUserProfile } from '@shared/types/user'
import type { HRMSDocument } from '@hrms/types'
import type { ManagerDashboardStats } from '@hrms/dashboard/api/hrmsDashboardService'
import { HrmsDashboardService } from '@hrms/dashboard/api/hrmsDashboardService'
import { DocumentService } from '@hrms/documents/api/documentService'
import { UserService } from '@shared/api/userService'
import NoticeBoard from '@hrms/notices/components/NoticeBoard'
import UpcomingBirthdaysWidget from '@hrms/dashboard/components/UpcomingBirthdaysWidget'
import EmployeePerformanceWidget from '@hrms/performance/components/EmployeePerformanceWidget'
import Loader from '@shared/components/Loader'
import { StatCard } from '@hrms/dashboard/components/StatCard'

import { NoticeService } from '@hrms/notices/api/noticeService'
import type { Notice } from '@hrms/types'

interface SupervisorDashboardProps {
  profile: CrmUserProfile
}

export default function SupervisorDashboard({ profile }: SupervisorDashboardProps) {
  const navigate = useNavigate()
  const birthdaysSectionRef = useRef<HTMLDivElement | null>(null)

  const [stats, setStats] = useState<ManagerDashboardStats | null>(HrmsDashboardService.getCachedManagerDashboard)
  const [statsLoading, setStatsLoading] = useState(() => !HrmsDashboardService.getCachedManagerDashboard())
  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [teamLoading, setTeamLoading] = useState(true)
  const [documents, setDocuments] = useState<HRMSDocument[]>([])
  const [docsLoading, setDocsLoading] = useState(true)
  const [notices, setNotices] = useState<Notice[]>([])
  const [noticesLoading, setNoticesLoading] = useState(true)

  const displayName = profile?.name && profile.name.trim().length > 0 ? profile.name : profile?.email ?? 'Supervisor'
  const organizationId = profile?.organization_id || profile?.id

  const documentService = useMemo(() => new DocumentService(profile), [profile])

  // Load Manager Dashboard Stats
  useEffect(() => {
    let isMounted = true
    const loadStats = async () => {
      try {
        setStatsLoading(true)
        const data = await HrmsDashboardService.getManagerDashboard()
        if (isMounted) {
          setStats(data)
        }
      } catch (error) {
        console.error('Error loading manager dashboard stats:', error)
      } finally {
        if (isMounted) {
          setStatsLoading(false)
        }
      }
    }
    loadStats()
    return () => { isMounted = false }
  }, [])

  // Load Team Members & Team Documents
  useEffect(() => {
    let isMounted = true
    const loadTeamAndDocs = async () => {
      try {
        setTeamLoading(true)
        setDocsLoading(true)
        
        // Load team members
        const team = await UserService.listMyTeam()
        if (!isMounted) return
        setTeamMembers(team || [])
        setTeamLoading(false)

        // Load team documents
        const docs = await documentService.getDocuments(undefined, undefined, undefined, profile.id)
        if (isMounted) {
          // Sort by created_at descending and get top 5
          const sortedDocs = (docs || []).sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          ).slice(0, 5)
          setDocuments(sortedDocs)
        }
      } catch (error) {
        console.error('Error loading team or documents:', error)
      } finally {
        if (isMounted) {
          setTeamLoading(false)
          setDocsLoading(false)
        }
      }
    }
    loadTeamAndDocs()
    return () => { isMounted = false }
  }, [profile.id, documentService])

  // Load Notices
  useEffect(() => {
    if (!organizationId) {
      setNoticesLoading(false)
      return
    }
    let isMounted = true
    const loadNotices = async () => {
      try {
        setNoticesLoading(true)
        const noticeService = new NoticeService(profile)
        const data = await noticeService.getActiveNotices(organizationId, 'notice')
        if (isMounted) {
          setNotices(data || [])
        }
      } catch (error) {
        console.error('Error loading notices:', error)
      } finally {
        if (isMounted) {
          setNoticesLoading(false)
        }
      }
    }
    loadNotices()
    return () => { isMounted = false }
  }, [organizationId, profile])

  const scrollToBirthdays = () => {
    birthdaysSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const getDocTypeLabel = (type: string) => {
    switch (type) {
      case 'aadhaar_card': return 'Aadhaar Card'
      case 'pan_card': return 'PAN Card'
      case 'academic_cert': return 'Academic Certificate'
      case 'experience_cert': return 'Experience Certificate'
      case 'joining_letter': return 'Joining Letter'
      case 'relieving_letter': return 'Relieving Letter'
      case 'salary_slip': return 'Salary Slip'
      case 'contract': return 'Contract'
      default: return type.replace(/_/g, ' ').toUpperCase()
    }
  }

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'Unknown size'
    if (bytes < 1024) return `${bytes} B`
    const kb = bytes / 1024
    if (kb < 1024) return `${kb.toFixed(1)} KB`
    const mb = kb / 1024
    return `${mb.toFixed(1)} MB`
  }

  if (statsLoading && !stats) {
    return <Loader embedded label="Loading supervisor workspace..." />
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6 space-y-8 animate-fade-in-up">
      {/* Page Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-users-cog text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Supervisor Workspace</h1>
            <p className="text-neutral-600 text-lg">Hello, {displayName}. Manage your team's HRMS activities and requests.</p>
          </div>
        </div>
        <div className="hidden md:block text-right">
          <p className="text-sm font-semibold text-neutral-800">
            {new Date().toLocaleDateString('en-US', { weekday: 'long' })}
          </p>
          <p className="text-xs text-neutral-500">
            {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>

      {/* Metrics Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-5 gap-2 md:gap-6">
        <StatCard
          title="Today Present"
          value={stats?.presentToday ?? 0}
          icon="fas fa-user-check"
          onClick={() => navigate('/hrms/attendance?status=present')}
          variant="success"
          subtext="Active at Work"
        />
        <StatCard
          title="On Leave Today"
          value={stats?.onLeave ?? 0}
          icon="fas fa-calendar-times"
          onClick={() => navigate('/hrms/attendance?status=on_leave')}
          variant="info"
          subtext="Approved Absences"
        />
        <StatCard
          title="Pending Leaves"
          value={stats?.pendingTeamLeaveRequests ?? 0}
          icon="fas fa-clock"
          onClick={() => navigate('/hrms/leaves/team?status=pending')}
          variant="warning"
          subtext="Requires Review"
        />
        <StatCard
          title="Total Team"
          value={stats?.totalTeamMembers ?? 0}
          icon="fas fa-users"
          onClick={() => navigate('/hrms/employees')}
          variant="primary"
          subtext="Team Directory"
        />
        <StatCard
          title="Birthdays This Month"
          value={stats?.birthdaysThisMonth ?? 0}
          icon="fas fa-birthday-cake"
          onClick={scrollToBirthdays}
          variant="error"
          subtext="Team Celebrations"
        />
      </div>

      {/* Notice Board and Birthdays Side-by-Side */}
      {notices.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300 h-full">
              <div className="px-6 py-5 border-b border-neutral-100 flex justify-between items-center bg-neutral-50/30">
                <h3 className="font-bold text-neutral-800 flex items-center text-lg">
                  <i className="fas fa-bullhorn text-primary mr-3 bg-primary/10 p-2 rounded-lg"></i>
                  Notice Board
                </h3>
              </div>
              <div className="p-2">
                <NoticeBoard profile={profile} />
              </div>
            </div>
          </div>

          <div ref={birthdaysSectionRef}>
            <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300 h-full">
              <div className="px-6 py-5 border-b border-neutral-100 bg-neutral-50/30">
                <h3 className="font-bold text-neutral-800 text-lg flex items-center">
                  <i className="fas fa-birthday-cake text-rose-500 mr-3 bg-rose-50 p-2 rounded-lg"></i>
                  Upcoming Birthdays
                </h3>
              </div>
              <div className="p-2">
                <UpcomingBirthdaysWidget
                  days={30}
                  organizationId={organizationId}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8">
          <div ref={birthdaysSectionRef}>
            <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300">
              <div className="px-6 py-5 border-b border-neutral-100 bg-neutral-50/30">
                <h3 className="font-bold text-neutral-800 text-lg flex items-center">
                  <i className="fas fa-birthday-cake text-rose-500 mr-3 bg-rose-50 p-2 rounded-lg"></i>
                  Upcoming Birthdays
                </h3>
              </div>
              <div className="p-2">
                <UpcomingBirthdaysWidget
                  days={30}
                  organizationId={organizationId}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Team Documents and Team Performance Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        {/* Team Documents */}
        <div className="lg:col-span-2">
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-neutral-200 overflow-hidden h-full flex flex-col justify-between">
            <div>
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                  <i className="fas fa-file-alt w-5 h-5 mr-2 text-neutral-600" />
                  Recent Team Documents
                </h2>
                <button
                  onClick={() => navigate('/hrms/team-documents')}
                  className="text-sm text-primary hover:text-primary/80 font-medium uppercase tracking-wider text-xs font-bold"
                >
                  View All
                </button>
              </div>

              {docsLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 bg-neutral-100 rounded-lg w-full animate-pulse"></div>
                  ))}
                </div>
              ) : documents.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        <th className="pb-3">Title</th>
                        <th className="pb-3">Employee</th>
                        <th className="pb-3">Type</th>
                        <th className="pb-3">Date Added</th>
                        <th className="pb-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {documents.map((doc) => {
                        const employeeName = doc.user?.name || 'Team Member'
                        return (
                          <tr key={doc.id} className="hover:bg-neutral-50/50 transition-colors">
                            <td className="py-3.5 pr-3">
                              <div className="flex items-center">
                                <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center mr-3 text-neutral-500 flex-shrink-0">
                                  <i className={`fas ${doc.mime_type?.includes('pdf') ? 'fa-file-pdf text-red-500' : 'fa-file-alt text-blue-500'}`} />
                                </div>
                                <div className="truncate max-w-[180px]">
                                  <p className="font-semibold text-neutral-900 text-sm truncate" title={doc.title}>
                                    {doc.title}
                                  </p>
                                  <p className="text-[10px] text-neutral-400">
                                    {formatFileSize(doc.file_size)}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 text-sm text-neutral-700 font-medium">
                              {employeeName}
                            </td>
                            <td className="py-3.5 px-3 text-xs">
                              <span className="bg-neutral-100 text-neutral-600 px-2.5 py-1 rounded-full font-medium">
                                {getDocTypeLabel(doc.document_type)}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-xs text-neutral-500">
                              {new Date(doc.created_at).toLocaleDateString()}
                            </td>
                            <td className="py-3.5 pl-3 text-right">
                              <button
                                onClick={() => doc.file_path && window.open(doc.file_path, '_blank')}
                                className="text-xs text-primary bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-lg font-bold transition-colors inline-flex items-center gap-1.5"
                              >
                                <i className="fas fa-external-link-alt" />
                                View
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-10 bg-neutral-50/50 rounded-xl border border-dashed border-neutral-200">
                  <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-3">
                    <i className="fas fa-folder-open text-2xl text-neutral-400"></i>
                  </div>
                  <h4 className="text-neutral-700 font-medium">No team documents</h4>
                  <p className="text-xs text-neutral-500 mt-1">No documents have been uploaded by or for your team members yet.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Team Performance */}
        <div>
          {teamLoading ? (
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex items-center justify-center">
              <Loader embedded label="Loading team..." />
            </div>
          ) : (
            <EmployeePerformanceWidget
              organizationId={organizationId}
              userIds={teamMembers.map((m) => m.id)}
            />
          )}
        </div>
      </div>
    </div>
  )
}
