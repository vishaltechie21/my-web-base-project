import { useNavigate } from 'react-router-dom'
import type { ProfileType } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import NoticeBoard from '../../../components/hrms/NoticeBoard'
import UpcomingBirthdaysWidget from '../../../components/hrms/UpcomingBirthdaysWidget'

interface OtherDashboardProps {
  profile: CrmUserProfile
}

export default function OtherDashboard({ profile }: OtherDashboardProps) {
  const navigate = useNavigate()

  const displayName = profile?.name && profile.name.trim().length > 0 ? profile.name : profile?.email ?? 'Team Member'
  const profileType = (profile?.profile_type as ProfileType) || null

  // Get dashboard configuration based on profile type
  const getDashboardConfig = () => {
    switch (profileType) {
      case 'site_manager':
        return {
          title: 'Site Manager Dashboard',
          subtitle: 'Track your site operations, attendance, and field activities',
          icon: 'fas fa-hard-hat',
          color: 'bg-warning',
          cards: [
            {
              title: 'My Attendance',
              description: 'View and track your daily attendance records',
              icon: 'fas fa-calendar-check',
              links: [
                { label: 'View Attendance', path: '/hrms/attendance', color: 'bg-primary' }
              ]
            },
            {
              title: 'Leave Requests',
              description: 'Apply for leave and check your leave balance',
              icon: 'fas fa-calendar-times',
              links: [
                { label: 'Apply Leave', path: '/hrms/leaves/apply', color: 'bg-success' },
                { label: 'Leave Balance', path: '/hrms/leaves/balance', color: 'bg-warning' }
              ]
            },
            {
              title: 'Site Documents',
              description: 'Access site-related documents, permits, and safety certificates',
              icon: 'fas fa-file-contract',
              links: [
                { label: 'View Documents', path: '/hrms/documents', color: 'bg-info' }
              ]
            },
            {
              title: 'Performance Tracking',
              description: 'Monitor site performance metrics and team KPIs',
              icon: 'fas fa-chart-bar',
              links: [
                { label: 'View Performance', path: '/hrms/performance', color: 'bg-warning' }
              ]
            }
          ]
        }

      case 'engineer':
        return {
          title: 'Engineer Dashboard',
          subtitle: 'Track projects, technical documentation, and engineering tasks',
          icon: 'fas fa-cogs',
          color: 'bg-primary',
          cards: [
            {
              title: 'Attendance & Time',
              description: 'Log your work hours and track project time allocation',
              icon: 'fas fa-clock',
              links: [
                { label: 'Mark Attendance', path: '/hrms/attendance', color: 'bg-primary' },
                { label: 'Time Tracking', path: '/hrms/attendance', color: 'bg-info' }
              ]
            },
            {
              title: 'Leave Requests',
              description: 'Apply for leave and manage your time off requests',
              icon: 'fas fa-calendar-check',
              links: [
                { label: 'Apply Leave', path: '/hrms/leaves', color: 'bg-success' },
                { label: 'Leave Status', path: '/hrms/leaves', color: 'bg-warning' }
              ]
            },
            {
              title: 'Technical Documents',
              description: 'Access engineering documents, specifications, and project files',
              icon: 'fas fa-file-code',
              links: [
                { label: 'View Documents', path: '/hrms/documents', color: 'bg-info' }
              ]
            },
            {
              title: 'Project Performance',
              description: 'Track project KPIs, deliverables, and performance metrics',
              icon: 'fas fa-project-diagram',
              links: [
                { label: 'View Performance', path: '/hrms/performance', color: 'bg-warning' }
              ]
            }
          ]
        }

      case 'accountant':
        return {
          title: 'Accountant Dashboard',
          subtitle: 'Manage financial records, payroll documents, and accounting tasks',
          icon: 'fas fa-calculator',
          color: 'bg-success',
          cards: [
            {
              title: 'Attendance Tracking',
              description: 'Track your attendance for payroll and billing purposes',
              icon: 'fas fa-calendar-check',
              links: [
                { label: 'View Attendance', path: '/hrms/attendance', color: 'bg-primary' },
                { label: 'Monthly Report', path: '/hrms/attendance', color: 'bg-info' }
              ]
            },
            {
              title: 'Leave Requests',
              description: 'Apply for leave and maintain accurate leave records',
              icon: 'fas fa-calendar-minus',
              links: [
                { label: 'Apply Leave', path: '/hrms/leaves/apply', color: 'bg-success' },
                { label: 'Leave Balance', path: '/hrms/leaves/balance', color: 'bg-warning' }
              ]
            },
            {
              title: 'Financial Documents',
              description: 'Access salary slips, tax documents, and financial statements',
              icon: 'fas fa-file-invoice-dollar',
              links: [
                { label: 'View Documents', path: '/hrms/documents', color: 'bg-info' },
                { label: 'Salary Slips', path: '/hrms/documents', color: 'bg-success' }
              ]
            },
            {
              title: 'Performance Review',
              description: 'View your performance evaluations and appraisals',
              icon: 'fas fa-star',
              links: [
                { label: 'View Performance', path: '/hrms/performance', color: 'bg-warning' }
              ]
            }
          ]
        }

      case 'receptionist':
        return {
          title: 'Receptionist Dashboard',
          subtitle: 'Manage front desk operations, visitor logs, and daily tasks',
          icon: 'fas fa-concierge-bell',
          color: 'bg-info',
          cards: [
            {
              title: 'Daily Attendance',
              description: 'Mark your attendance for front desk coverage tracking',
              icon: 'fas fa-user-check',
              links: [
                { label: 'Mark Attendance', path: '/hrms/attendance', color: 'bg-primary' },
                { label: 'View History', path: '/hrms/attendance', color: 'bg-info' }
              ]
            },
            {
              title: 'Leave Requests',
              description: 'Request time off and coordinate front desk coverage',
              icon: 'fas fa-calendar-alt',
              links: [
                { label: 'Apply Leave', path: '/hrms/leaves', color: 'bg-success' },
                { label: 'Leave Calendar', path: '/hrms/leaves', color: 'bg-warning' }
              ]
            },
            {
              title: 'Front Desk Documents',
              description: 'Access visitor forms, policies, and front desk procedures',
              icon: 'fas fa-clipboard-list',
              links: [
                { label: 'View Documents', path: '/hrms/documents', color: 'bg-info' }
              ]
            },
            {
              title: 'Performance Metrics',
              description: 'Track your front desk performance and service quality',
              icon: 'fas fa-chart-line',
              links: [
                { label: 'View Performance', path: '/hrms/performance', color: 'bg-warning' }
              ]
            }
          ]
        }

      case 'it':
        return {
          title: 'IT Support Dashboard',
          subtitle: 'Manage IT tickets, technical documentation, and system access',
          icon: 'fas fa-laptop-code',
          color: 'bg-primary',
          cards: [
            {
              title: 'IT Attendance',
              description: 'Track your work hours and support coverage times',
              icon: 'fas fa-clock',
              links: [
                { label: 'Mark Attendance', path: '/hrms/attendance', color: 'bg-primary' },
                { label: 'Time Logs', path: '/hrms/attendance', color: 'bg-info' }
              ]
            },
            {
              title: 'Leave & Time Off',
              description: 'Apply for leave and check your leave balance',
              icon: 'fas fa-calendar',
              links: [
                { label: 'Apply Leave', path: '/hrms/leaves', color: 'bg-success' },
                { label: 'Leave Status', path: '/hrms/leaves', color: 'bg-warning' }
              ]
            },
            {
              title: 'Technical Documents',
              description: 'Access IT policies, system documentation, and technical guides',
              icon: 'fas fa-code',
              links: [
                { label: 'View Documents', path: '/hrms/documents', color: 'bg-info' },
                { label: 'IT Policies', path: '/hrms/documents', color: 'bg-primary' }
              ]
            },
            {
              title: 'Performance & KPIs',
              description: 'Track IT support metrics, ticket resolution, and performance',
              icon: 'fas fa-chart-pie',
              links: [
                { label: 'View Performance', path: '/hrms/performance', color: 'bg-warning' }
              ]
            }
          ]
        }

      case 'trainer':
        return {
          title: 'Trainer Dashboard',
          subtitle: 'Manage training schedules, materials, and sessions',
          icon: 'fas fa-chalkboard-teacher',
          color: 'bg-primary',
          cards: [
            {
              title: 'Training Attendance',
              description: 'Log your work hours and training session times',
              icon: 'fas fa-clock',
              links: [
                { label: 'Mark Attendance', path: '/hrms/attendance', color: 'bg-primary' },
                { label: 'Time Logs', path: '/hrms/attendance', color: 'bg-info' }
              ]
            },
            {
              title: 'Leave & Time Off',
              description: 'Apply for leave and check your leave balance',
              icon: 'fas fa-calendar',
              links: [
                { label: 'Apply Leave', path: '/hrms/leaves', color: 'bg-success' },
                { label: 'Leave Status', path: '/hrms/leaves', color: 'bg-warning' }
              ]
            },
            {
              title: 'Training Materials',
              description: 'Access training modules, presentations, and resources',
              icon: 'fas fa-book',
              links: [
                { label: 'View Documents', path: '/hrms/documents', color: 'bg-info' },
                { label: 'Upload Material', path: '/hrms/documents', color: 'bg-primary' }
              ]
            },
            {
              title: 'Performance & KPIs',
              description: 'Track training effectiveness and feedback',
              icon: 'fas fa-chart-line',
              links: [
                { label: 'View Performance', path: '/hrms/performance', color: 'bg-warning' }
              ]
            }
          ]
        }

      default:
        return {
          title: 'HRMS Dashboard',
          subtitle: 'Welcome back. Manage your HRMS activities here.',
          icon: 'fas fa-user-cog',
          color: 'bg-primary',
          cards: [
            {
              title: 'Attendance & Leaves',
              description: 'View your attendance, apply for leave, and track approvals',
              icon: 'fas fa-calendar-check',
              links: [
                { label: 'Go to Attendance', path: '/hrms/attendance', color: 'bg-primary' },
                { label: 'Apply Leave', path: '/hrms/leaves/apply', color: 'bg-success' }
              ]
            },
            {
              title: 'Documents',
              description: 'Access your HR documents, contracts, and uploaded files',
              icon: 'fas fa-folder-open',
              links: [
                { label: 'View Documents', path: '/hrms/documents', color: 'bg-info' }
              ]
            },
            {
              title: 'Performance & Tasks',
              description: 'Check your performance KPIs and assigned HRMS tasks',
              icon: 'fas fa-chart-line',
              links: [
                { label: 'View Performance', path: '/hrms/performance', color: 'bg-warning' }
              ]
            }
          ]
        }
    }
  }

  const config = getDashboardConfig()

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex items-center">
        <div className={`w-12 h-12 ${config.color} rounded-xl flex items-center justify-center mr-4 shadow-lg`}>
          <i className={`${config.icon} text-white text-xl`}></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">{config.title}</h1>
          <p className="text-neutral-600 text-lg">Welcome back, {displayName}. {config.subtitle}</p>
        </div>
      </div>

      <NoticeBoard profile={profile} />

      <div className="grid grid-cols-1 gap-6 mb-8">
        <UpcomingBirthdaysWidget
          days={30}
          organizationId={profile.organization_id || profile.id}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3 mb-8">
        {config.cards.map((card, index) => (
          <div key={index} className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
              <i className={`${card.icon} w-5 h-5 mr-2 text-neutral-600`}></i>
              {card.title}
            </h2>
            <p className="text-neutral-600 text-sm mb-4">
              {card.description}
            </p>
            <div className="flex flex-wrap gap-3">
              {card.links.map((link, linkIndex) => (
                <button
                  key={linkIndex}
                  onClick={() => navigate(link.path)}
                  className={`px-4 py-2 ${link.color} text-white rounded-lg text-sm font-medium hover:opacity-90 transition-colors`}
                >
                  {link.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}


