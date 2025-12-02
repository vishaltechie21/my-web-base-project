import { useState, useEffect } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { PerformanceService } from '../../services/performanceService'
import { EmployeeService } from '../../services/employeeService'
import type { KPITemplate, EmployeeKPI, Appraisal } from '../../types/hrms'

export default function Performance() {
  const { data: profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'kpis' | 'appraisals'>('kpis')
  const [kpiTemplates, setKpiTemplates] = useState<KPITemplate[]>([])
  const [employeeKpis, setEmployeeKpis] = useState<EmployeeKPI[]>([])
  const [appraisals, setAppraisals] = useState<Appraisal[]>([])

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const performanceService = new PerformanceService(profile)
        const organizationId = profile.role === 'administrator' ? null : profile.organization_id || profile.id

        if (organizationId) {
          const templates = await performanceService.getKPITemplates(organizationId)
          setKpiTemplates(templates)

          const kpis = await performanceService.getEmployeeKPIs(profile.id)
          setEmployeeKpis(kpis)

          const appraisalsData = await performanceService.getAppraisals({
            organizationId,
            userId: (profile.role === 'agent' || profile.role === 'other') ? profile.id : undefined
          })
          setAppraisals(appraisalsData)
        }
      } catch (error) {
        console.error('Error loading performance data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading performance data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-chart-line text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Performance Management</h1>
          <p className="text-neutral-600 text-lg">Track KPIs and manage appraisals</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-neutral-200">
        <div className="flex space-x-1">
          <button
            onClick={() => setActiveTab('kpis')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${
              activeTab === 'kpis'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <i className="fas fa-chart-bar mr-2"></i>
            KPIs
          </button>
          <button
            onClick={() => setActiveTab('appraisals')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${
              activeTab === 'appraisals'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <i className="fas fa-star mr-2"></i>
            Appraisals
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        {activeTab === 'kpis' && <KPIsTab kpis={employeeKpis} templates={kpiTemplates} />}
        {activeTab === 'appraisals' && <AppraisalsTab appraisals={appraisals} />}
      </div>
    </div>
  )
}

function KPIsTab({ kpis, templates }: { kpis: EmployeeKPI[]; templates: KPITemplate[] }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-neutral-900 mb-4">My KPIs</h2>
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
                  <span className="font-bold">{kpi.achievement_percentage.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-neutral-200 rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all"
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
    <div>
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
                    {appraisal.user?.name} • {new Date(appraisal.start_date).toLocaleDateString()} - {new Date(appraisal.end_date).toLocaleDateString()}
                  </p>
                </div>
                <div className="text-right">
                  {appraisal.overall_rating && (
                    <div className="text-2xl font-bold text-primary mb-1">{appraisal.overall_rating}/5</div>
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

