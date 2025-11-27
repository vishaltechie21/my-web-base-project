import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { EmployeeService } from '../../services/employeeService'
import { AttendanceService } from '../../services/attendanceService'
import { LeaveService } from '../../services/leaveService'
import { PerformanceService } from '../../services/performanceService'
import { DocumentService } from '../../services/documentService'
import type { EmployeeProfile, AttendanceRecord, LeaveRequest, EmployeeKPI, Appraisal, HRMSDocument } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import EmployeeProfileHeader from './EmployeeProfileHeader'
import EmployeeProfileOverview from './EmployeeProfileOverview'
import EmployeeTimelineView from './EmployeeTimelineView'

export default function EmployeeProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const [activeTab, setActiveTab] = useState<'overview' | 'timeline'>('overview')
  const [loading, setLoading] = useState(true)
  const [employee, setEmployee] = useState<CrmUserProfile | null>(null)
  const [employeeData, setEmployeeData] = useState<EmployeeProfile | null>(null)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [kpis, setKpis] = useState<EmployeeKPI[]>([])
  const [appraisals, setAppraisals] = useState<Appraisal[]>([])
  const [documents, setDocuments] = useState<HRMSDocument[]>([])

  useEffect(() => {
    if (!id || !profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const employeeService = new EmployeeService(profile)
        const attendanceService = new AttendanceService(profile)
        const leaveService = new LeaveService(profile)
        const performanceService = new PerformanceService(profile)
        const documentService = new DocumentService(profile)

        // Load employee basic info directly by ID
        const emp = await employeeService.getEmployeeById(id)
        if (emp) {
          setEmployee(emp)
          try {
            const empData = await employeeService.getEmployeeProfile(id)
            setEmployeeData(empData)
          } catch (error) {
            console.error('Error loading employee profile data:', error)
            // Continue even if profile data fails
          }
        } else {
          // Employee not found
          setLoading(false)
          return
        }

        // Load attendance
        try {
          const today = new Date()
          const startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
          const attendance = await attendanceService.getAttendanceRecords(id, startDate, today)
          setAttendanceRecords(attendance)
        } catch (error) {
          console.error('Error loading attendance:', error)
        }

        // Load leaves
        try {
          const leaves = await leaveService.getLeaveRequests({ userId: id })
          setLeaveRequests(leaves)
        } catch (error) {
          console.error('Error loading leaves:', error)
        }

        // Load KPIs
        try {
          const employeeKpis = await performanceService.getEmployeeKPIs(id)
          setKpis(employeeKpis)
        } catch (error) {
          console.error('Error loading KPIs:', error)
        }

        // Load appraisals
        try {
          const employeeAppraisals = await performanceService.getAppraisals({ userId: id })
          setAppraisals(employeeAppraisals)
        } catch (error) {
          console.error('Error loading appraisals:', error)
        }

        // Load documents
        try {
          const docs = await documentService.getDocuments(id)
          setDocuments(docs)
        } catch (error) {
          console.error('Error loading documents:', error)
        }
      } catch (error) {
        console.error('Error loading employee profile:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [id, profile])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading employee profile...</p>
        </div>
      </div>
    )
  }

  if (!employee) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <p className="text-neutral-600">Employee not found</p>
          <button
            onClick={() => navigate('/hrms/employees')}
            className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90"
          >
            Back to Employees
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <EmployeeProfileHeader
        employee={employee}
        onBack={() => navigate('/hrms/employees')}
      />

      {/* Tab Navigation */}
      <div className="mb-4">
        <div className="border-b border-neutral-200">
          <nav className="-mb-px flex space-x-8">
            <button
              onClick={() => setActiveTab('overview')}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'overview'
                  ? 'border-primary text-primary cursor-pointer'
                  : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 cursor-pointer'
              }`}
            >
              <i className="fas fa-user mr-2"></i>
              Overview
            </button>
            <button
              onClick={() => setActiveTab('timeline')}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'timeline'
                  ? 'border-primary text-primary cursor-pointer'
                  : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 cursor-pointer'
              }`}
            >
              <i className="fas fa-history mr-2"></i>
              Timeline
            </button>
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' ? (
        <EmployeeProfileOverview
          employee={employee}
          employeeData={employeeData}
          attendanceRecords={attendanceRecords}
          leaveRequests={leaveRequests}
          kpis={kpis}
          appraisals={appraisals}
          documents={documents}
        />
      ) : (
        /* Timeline Tab */
        <EmployeeTimelineView
          employeeId={employee?.id || ''}
        />
      )}
    </div>
  )
}
