import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { UserService } from '@shared/api/userService'
import { HrmsTaskService } from '@hrms/performance/api/hrmsTaskService'
import type { CrmUserProfile } from '@shared/types/user'
import type { HrmsTask } from '@hrms/types'
import Loader from '@shared/components/Loader'
import { StatCard } from '@shared/components/StatCards'
import { PageHeader } from '@shared/components/ui/PageHeader'

interface EmployeePerformanceSummary {
    employeeId: string
    name: string
    email: string
    role: string
    totalTasks: number
    completedTasks: number
    overdueTasks: number
    performanceScore: number
}

export default function TeamPerformance() {
    const { data: profile, loading: profileLoading } = useProfile()
    const navigate = useNavigate()
    const [loading, setLoading] = useState(true)
    const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
    const [tasks, setTasks] = useState<HrmsTask[]>([])

    // Load team members and their tasks
    useEffect(() => {
        if (!profile) return

        const loadPerformanceData = async () => {
            setLoading(true)
            try {
                // 1. Get direct reports
                const team = await UserService.listMyTeam()
                setTeamMembers(team || [])

                if (team && team.length > 0) {
                    // 2. Get tasks assigned to team members
                    const taskService = new HrmsTaskService(profile)
                    const teamIds = team.map(member => member.id)
                    const teamTasks = await taskService.getTasks({ assignedTo: teamIds })
                    setTasks(teamTasks || [])
                }
            } catch (error) {
                console.error('Error loading team performance data:', error)
            } finally {
                setLoading(false)
            }
        }
        void loadPerformanceData()
    }, [profile])

    // Process performance summaries per team member
    const summaries = useMemo((): EmployeePerformanceSummary[] => {
        if (teamMembers.length === 0) return []
        const now = new Date()

        return teamMembers.map(emp => {
            const empTasks = tasks.filter(t => t.assigned_to === emp.id)
            const total = empTasks.length
            const completed = empTasks.filter(t => t.status === 'completed').length

            // Calculate overdue
            const overdue = empTasks.filter(t => {
                if (t.status === 'overdue') return true
                if (t.status === 'completed' || t.status === 'cancelled') return false
                return new Date(t.due_date) < now
            }).length

            // KPI calculation
            let weightedPoints = 0
            empTasks.forEach(t => {
                if (t.status === 'completed') {
                    if (t.completed_at && t.due_date) {
                        const completedAt = new Date(t.completed_at).getTime()
                        const dueDate = new Date(t.due_date).getTime()

                        if (completedAt <= dueDate) {
                            weightedPoints += 1.0
                        } else {
                            const diffInHours = (completedAt - dueDate) / (1000 * 60 * 60)
                            if (diffInHours <= 3) {
                                weightedPoints += 0.7
                            } else if (diffInHours <= 12) {
                                weightedPoints += 0.5
                            } else {
                                weightedPoints += 0.3
                            }
                        }
                    } else {
                        weightedPoints += 1.0
                    }
                }
            })

            const score = total > 0 ? (weightedPoints / total) * 100 : 0

            return {
                employeeId: emp.id,
                name: emp.name || 'Unknown',
                email: emp.email || '',
                role: emp.role || '',
                totalTasks: total,
                completedTasks: completed,
                overdueTasks: overdue,
                performanceScore: Number(score.toFixed(1))
            }
        }).sort((a, b) => b.performanceScore - a.performanceScore)
    }, [teamMembers, tasks])

    // Overall team statistics
    const teamStats = useMemo(() => {
        if (summaries.length === 0) {
            return {
                avgScore: 0,
                totalMembers: 0,
                totalTasks: 0,
                totalOverdue: 0
            }
        }

        const sumScores = summaries.reduce((acc, current) => acc + current.performanceScore, 0)
        const totalTasks = summaries.reduce((acc, current) => acc + current.totalTasks, 0)
        const totalOverdue = summaries.reduce((acc, current) => acc + current.overdueTasks, 0)

        return {
            avgScore: Number((sumScores / summaries.length).toFixed(1)),
            totalMembers: summaries.length,
            totalTasks,
            totalOverdue
        }
    }, [summaries])

    const getScoreColorClass = (score: number) => {
        if (score >= 80) return 'bg-success text-white'
        if (score >= 60) return 'bg-primary text-white'
        if (score >= 40) return 'bg-warning text-neutral-800'
        return 'bg-error text-white'
    };

    if (profileLoading || loading) {
        return <Loader />
    }

    return (
        <div className="space-y-6 mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
            {/* Page Header */}
            <PageHeader
                title="Team Performance"
                subtitle="Monitor KPI scores and task completion metrics for your team"
                icon="fas fa-users-cog"
            />

            {/* Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <StatCard
                    title="Team Avg KPI"
                    value={`${teamStats.avgScore} / 100`}
                    icon="fas fa-gauge-high"
                    variant="primary"
                    minimal={true}
                />
                <StatCard
                    title="Team Members"
                    value={teamStats.totalMembers}
                    icon="fas fa-users"
                    variant="success"
                    minimal={true}
                />
                <StatCard
                    title="Assigned Tasks"
                    value={teamStats.totalTasks}
                    icon="fas fa-list-check"
                    variant="info"
                    minimal={true}
                />
                <StatCard
                    title="Overdue Tasks"
                    value={teamStats.totalOverdue}
                    icon="fas fa-circle-exclamation"
                    variant="error"
                    minimal={true}
                />
            </div>

            {/* Team Performance Overview */}
            <div className="bg-white p-4 sm:p-6 rounded-2xl border border-neutral-200/80 shadow-xs">
                <h2 className="text-sm font-semibold text-neutral-900 mb-4 flex items-center">
                    <i className="fas fa-table w-4 h-4 mr-2 text-neutral-500" />
                    Team Performance Overview
                </h2>

                {summaries.length === 0 ? (
                    <div className="text-center py-12">
                        <div className="w-14 h-14 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-3">
                            <i className="fas fa-users text-neutral-400 text-xl"></i>
                        </div>
                        <p className="text-neutral-600 text-sm font-medium">No team members found reporting to you</p>
                    </div>
                ) : (
                    <>
                        {/* Mobile Card List (sm:hidden) */}
                        <div className="divide-y divide-neutral-100 sm:hidden">
                            {summaries.map((emp) => (
                                <div key={emp.employeeId} className="py-3.5 space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-neutral-900 text-sm truncate">{emp.name}</p>
                                            <p className="text-xs text-neutral-500 truncate">{emp.email}</p>
                                        </div>
                                        <span className={`shrink-0 inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${getScoreColorClass(emp.performanceScore)}`}>
                                            {emp.performanceScore}%
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="inline-block px-2 py-0.5 bg-neutral-100 text-neutral-600 text-xs rounded capitalize shrink-0 font-medium">
                                            {emp.role}
                                        </span>
                                        <div className="flex-1 bg-neutral-200 rounded-full h-1.5">
                                            <div
                                                className={`h-1.5 rounded-full transition-all duration-500 ${
                                                    emp.performanceScore >= 80 ? 'bg-success' :
                                                    emp.performanceScore >= 60 ? 'bg-primary' :
                                                    emp.performanceScore >= 40 ? 'bg-warning' : 'bg-error'
                                                }`}
                                                style={{ width: `${Math.min(100, Math.max(0, emp.performanceScore))}%` }}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-neutral-600 pt-0.5">
                                        <span>
                                            <span className="font-semibold text-neutral-800">{emp.completedTasks}</span> / {emp.totalTasks} tasks
                                            {emp.overdueTasks > 0 && (
                                                <span className="ml-1.5 text-error font-medium">({emp.overdueTasks} overdue)</span>
                                            )}
                                        </span>
                                        <button
                                            onClick={() => navigate(`/hrms/performance/employee/${emp.employeeId}`)}
                                            className="px-2.5 py-1 bg-primary/10 text-primary-700 text-xs font-semibold rounded-lg hover:bg-primary hover:text-white transition-colors cursor-pointer"
                                        >
                                            View Details
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table View (hidden sm:block) */}
                        <div className="hidden sm:block overflow-x-auto">
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="border-b border-neutral-200">
                                        <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-neutral-500">Name</th>
                                        <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-neutral-500">Role</th>
                                        <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-neutral-500">KPI Score</th>
                                        <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-neutral-500">KPI Progress</th>
                                        <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-neutral-500">Tasks Completed</th>
                                        <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-neutral-500 text-center">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {summaries.map((emp) => (
                                        <tr key={emp.employeeId} className="border-b border-neutral-100 hover:bg-neutral-50/80 transition-colors">
                                            <td className="py-3 px-4">
                                                <div>
                                                    <p className="font-semibold text-neutral-900 text-sm">{emp.name}</p>
                                                    <p className="text-xs text-neutral-500">{emp.email}</p>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className="inline-block px-2.5 py-1 bg-neutral-100 text-neutral-700 text-xs rounded-md capitalize font-medium">
                                                    {emp.role}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${getScoreColorClass(emp.performanceScore)}`}>
                                                    {emp.performanceScore}%
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 w-48">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex-1 bg-neutral-200 rounded-full h-2">
                                                        <div
                                                            className={`h-2 rounded-full transition-all duration-500 ${
                                                                emp.performanceScore >= 80 ? 'bg-success' :
                                                                emp.performanceScore >= 60 ? 'bg-primary' :
                                                                emp.performanceScore >= 40 ? 'bg-warning' : 'bg-error'
                                                            }`}
                                                            style={{ width: `${Math.min(100, Math.max(0, emp.performanceScore))}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="text-sm text-neutral-700">
                                                    <span className="font-semibold">{emp.completedTasks}</span> / {emp.totalTasks} tasks
                                                    {emp.overdueTasks > 0 && (
                                                        <span className="ml-2 text-xs text-error font-medium">
                                                            ({emp.overdueTasks} overdue)
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-center">
                                                <button
                                                    onClick={() => navigate(`/hrms/performance/employee/${emp.employeeId}`)}
                                                    className="px-3 py-1.5 bg-primary/10 text-primary-700 text-xs font-semibold rounded-lg hover:bg-primary hover:text-white transition-colors cursor-pointer"
                                                >
                                                    View Details
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}
