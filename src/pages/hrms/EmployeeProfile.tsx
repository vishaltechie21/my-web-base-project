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

export default function EmployeeProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const [activeTab, setActiveTab] = useState<'personal' | 'professional' | 'attendance' | 'leaves' | 'performance' | 'appraisals' | 'documents' | 'payroll'>('personal')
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

        // Load employee basic info
        const userData = await employeeService.getEmployeesByOrganization(profile.organization_id || profile.id)
        const emp = userData.find((e: CrmUserProfile) => e.id === id)
        if (emp) {
          setEmployee(emp)
          const empData = await employeeService.getEmployeeProfile(id)
          setEmployeeData(empData)
        }

        // Load attendance
        const today = new Date()
        const startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
        const attendance = await attendanceService.getAttendanceRecords(id, startDate, today)
        setAttendanceRecords(attendance)

        // Load leaves
        const leaves = await leaveService.getLeaveRequests({ userId: id })
        setLeaveRequests(leaves)

        // Load KPIs
        const employeeKpis = await performanceService.getEmployeeKPIs(id)
        setKpis(employeeKpis)

        // Load appraisals
        const employeeAppraisals = await performanceService.getAppraisals({ userId: id })
        setAppraisals(employeeAppraisals)

        // Load documents
        const docs = await documentService.getDocuments(id)
        setDocuments(docs)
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

  const tabs = [
    { id: 'personal', label: 'Personal Information', icon: 'fas fa-user' },
    { id: 'professional', label: 'Professional Details', icon: 'fas fa-briefcase' },
    { id: 'attendance', label: 'Attendance History', icon: 'fas fa-calendar-check' },
    { id: 'leaves', label: 'Leave History', icon: 'fas fa-calendar-times' },
    { id: 'performance', label: 'Performance & KPIs', icon: 'fas fa-chart-line' },
    { id: 'appraisals', label: 'Appraisals', icon: 'fas fa-star' },
    { id: 'documents', label: 'Documents', icon: 'fas fa-file' },
    { id: 'payroll', label: 'Payroll Information', icon: 'fas fa-dollar-sign' }
  ]

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <button
            onClick={() => navigate('/hrms/employees')}
            className="mr-4 text-neutral-600 hover:text-neutral-900"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            {employee.profile_image ? (
              <img src={employee.profile_image} alt={employee.name} className="w-12 h-12 rounded-xl" />
            ) : (
              <i className="fas fa-user text-white text-xl"></i>
            )}
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">{employee.name}</h1>
            <p className="text-neutral-600 text-lg">{employee.email}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-neutral-200">
        <div className="flex space-x-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-3 font-medium text-sm whitespace-nowrap border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <i className={`${tab.icon} mr-2`}></i>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {activeTab === 'personal' && (
          <PersonalInfoTab employee={employee} employeeData={employeeData} />
        )}
        {activeTab === 'professional' && (
          <ProfessionalDetailsTab employee={employee} employeeData={employeeData} />
        )}
        {activeTab === 'attendance' && (
          <AttendanceHistoryTab records={attendanceRecords} />
        )}
        {activeTab === 'leaves' && (
          <LeaveHistoryTab requests={leaveRequests} />
        )}
        {activeTab === 'performance' && (
          <PerformanceTab kpis={kpis} />
        )}
        {activeTab === 'appraisals' && (
          <AppraisalsTab appraisals={appraisals} />
        )}
        {activeTab === 'documents' && (
          <DocumentsTab documents={documents} employeeId={id!} />
        )}
        {activeTab === 'payroll' && (
          <PayrollInfoTab employeeData={employeeData} />
        )}
      </div>
    </div>
  )
}

function PersonalInfoTab({ employee, employeeData }: { employee: CrmUserProfile; employeeData: EmployeeProfile | null }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Personal Information</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <InfoField label="Date of Birth" value={employeeData?.date_of_birth || 'Not set'} />
        <InfoField label="Phone" value={employee?.phone || 'Not set'} />
        <InfoField label="Address" value={employeeData?.address || 'Not set'} />
        <InfoField label="City" value={employeeData?.city || 'Not set'} />
        <InfoField label="State" value={employeeData?.state || 'Not set'} />
        <InfoField label="PIN Code" value={employeeData?.pincode || 'Not set'} />
        <InfoField label="Emergency Contact" value={employeeData?.emergency_contact_name || 'Not set'} />
        <InfoField label="Emergency Phone" value={employeeData?.emergency_contact_phone || 'Not set'} />
        <InfoField label="Relation" value={employeeData?.emergency_contact_relation || 'Not set'} />
      </div>
    </div>
  )
}

function ProfessionalDetailsTab({ employee, employeeData }: { employee: CrmUserProfile; employeeData: EmployeeProfile | null }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Professional Details</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <InfoField label="Employee ID" value={employeeData?.employee_id || 'Not set'} />
        <InfoField label="Date of Joining" value={employeeData?.date_of_joining || 'Not set'} />
        <InfoField label="Department" value={employeeData?.department || 'Not set'} />
        <InfoField label="Designation" value={employeeData?.designation || 'Not set'} />
        <InfoField label="Employment Type" value={employeeData?.employment_type || 'Not set'} />
        <InfoField label="Employment Status" value={employeeData?.employment_status || 'Not set'} />
        <InfoField label="Salary" value={employeeData?.salary ? `₹${employeeData.salary}` : 'Not set'} />
        <InfoField label="PAN Number" value={employeeData?.pan_number || 'Not set'} />
      </div>
    </div>
  )
}

function AttendanceHistoryTab({ records }: { records: AttendanceRecord[] }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Attendance History</h2>
      {records.length === 0 ? (
        <p className="text-neutral-600">No attendance records found</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Date</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check In</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Check Out</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Hours</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id} className="border-b border-neutral-200">
                  <td className="py-3 px-4">{new Date(record.date).toLocaleDateString()}</td>
                  <td className="py-3 px-4">{new Date(record.check_in_time).toLocaleTimeString()}</td>
                  <td className="py-3 px-4">{record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString() : '-'}</td>
                  <td className="py-3 px-4">{record.total_work_hours || '-'}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded text-sm ${
                      record.status === 'present' ? 'bg-success/10 text-success' :
                      record.status === 'absent' ? 'bg-error/10 text-error' :
                      'bg-warning/10 text-warning'
                    }`}>
                      {record.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function LeaveHistoryTab({ requests }: { requests: LeaveRequest[] }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Leave History</h2>
      {requests.length === 0 ? (
        <p className="text-neutral-600">No leave requests found</p>
      ) : (
        <div className="space-y-4">
          {requests.map((request) => (
            <div key={request.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="font-semibold text-neutral-900">{request.leave_type?.name || 'Leave'}</h3>
                  <p className="text-sm text-neutral-600">
                    {new Date(request.start_date).toLocaleDateString()} - {new Date(request.end_date).toLocaleDateString()}
                  </p>
                </div>
                <span className={`px-2 py-1 rounded text-sm ${
                  request.status === 'approved' ? 'bg-success/10 text-success' :
                  request.status === 'rejected' ? 'bg-error/10 text-error' :
                  'bg-warning/10 text-warning'
                }`}>
                  {request.status}
                </span>
              </div>
              <p className="text-neutral-700">{request.reason}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function PerformanceTab({ kpis }: { kpis: EmployeeKPI[] }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">KPIs</h2>
      {kpis.length === 0 ? (
        <p className="text-neutral-600">No KPIs assigned</p>
      ) : (
        <div className="space-y-4">
          {kpis.map((kpi) => (
            <div key={kpi.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="font-semibold text-neutral-900">{kpi.kpi_template?.name || 'KPI'}</h3>
                  <p className="text-sm text-neutral-600">Period: {kpi.period}</p>
                </div>
                <span className={`px-2 py-1 rounded text-sm ${
                  kpi.status === 'on_track' ? 'bg-success/10 text-success' :
                  kpi.status === 'at_risk' ? 'bg-warning/10 text-warning' :
                  'bg-error/10 text-error'
                }`}>
                  {kpi.status}
                </span>
              </div>
              <div className="mt-2">
                <div className="flex justify-between text-sm mb-1">
                  <span>Progress: {kpi.actual_value || 0} / {kpi.target_value}</span>
                  <span>{kpi.achievement_percentage.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-neutral-200 rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full"
                    style={{ width: `${Math.min(kpi.achievement_percentage, 100)}%` }}
                  ></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AppraisalsTab({ appraisals }: { appraisals: Appraisal[] }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Appraisals</h2>
      {appraisals.length === 0 ? (
        <p className="text-neutral-600">No appraisals found</p>
      ) : (
        <div className="space-y-4">
          {appraisals.map((appraisal) => (
            <div key={appraisal.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="font-semibold text-neutral-900">{appraisal.appraisal_period}</h3>
                  <p className="text-sm text-neutral-600">
                    {new Date(appraisal.start_date).toLocaleDateString()} - {new Date(appraisal.end_date).toLocaleDateString()}
                  </p>
                </div>
                <div className="text-right">
                  {appraisal.overall_rating && (
                    <div className="text-2xl font-bold text-primary">{appraisal.overall_rating}/5</div>
                  )}
                  <span className={`px-2 py-1 rounded text-sm ${
                    appraisal.status === 'completed' ? 'bg-success/10 text-success' :
                    appraisal.status === 'in_progress' ? 'bg-warning/10 text-warning' :
                    'bg-neutral-200 text-neutral-600'
                  }`}>
                    {appraisal.status}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DocumentsTab({ documents, employeeId }: { documents: HRMSDocument[]; employeeId: string }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Documents</h2>
      {documents.length === 0 ? (
        <p className="text-neutral-600">No documents found</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <div key={doc.id} className="border border-neutral-200 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <i className="fas fa-file text-primary text-xl mr-3"></i>
                <div className="flex-1">
                  <h3 className="font-semibold text-neutral-900">{doc.title}</h3>
                  <p className="text-sm text-neutral-600">{doc.document_type}</p>
                </div>
              </div>
              <p className="text-xs text-neutral-500">{new Date(doc.created_at).toLocaleDateString()}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function PayrollInfoTab({ employeeData }: { employeeData: EmployeeProfile | null }) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">Payroll Information</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <InfoField label="Bank Account Number" value={employeeData?.bank_account_number ? '****' + employeeData.bank_account_number.slice(-4) : 'Not set'} />
        <InfoField label="Bank IFSC" value={employeeData?.bank_ifsc || 'Not set'} />
        <InfoField label="PAN Number" value={employeeData?.pan_number || 'Not set'} />
        <InfoField label="Aadhaar Number" value={employeeData?.aadhaar_number ? '****' + employeeData.aadhaar_number.slice(-4) : 'Not set'} />
      </div>
    </div>
  )
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <label className="text-sm font-medium text-neutral-600">{label}</label>
      <p className="text-neutral-900 mt-1">{value}</p>
    </div>
  )
}

