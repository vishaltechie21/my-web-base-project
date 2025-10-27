import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import { useProfile } from '../../hooks/useProfile'
import { formatDateTime } from '../../utils/timeFormat'

interface TimelineEvent {
  id: string
  event_type: string
  event_subtype: string
  title: string
  description: string | null
  outcome: string | null
  priority: string
  duration: number | null
  event_date: string
  lead_id: string
  agent_id: string
  agent_name?: string
  lead_name?: string
}

export default function Activities() {
  const { data: user } = useProfile()
  const navigate = useNavigate()
  const [activities, setActivities] = useState<TimelineEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>('all')

  useEffect(() => {
    if (user) {
      loadActivities()
    }
  }, [user, filter])

  const loadActivities = async () => {
    if (!user) return

    try {
      setLoading(true)
      
      let query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(name),
          lead:leads(full_name)
        `)
      
      // Filter based on user role
      switch (user.role) {
        case 'organization':
          query = query.eq('organization_id', user.id)
          break
        case 'manager':
          // Get team members' activities
          const { data: teamMembers } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', user.id)
            .eq('role', 'agent')
          
          const agentIds = teamMembers?.map(agent => agent.id) || []
          if (agentIds.length > 0) {
            query = query.in('agent_id', agentIds)
          } else {
            setActivities([])
            setLoading(false)
            return
          }
          break
        case 'agent':
          query = query.eq('agent_id', user.id)
          break
        default:
          setActivities([])
          setLoading(false)
          return
      }

      // Apply event type filter
      if (filter !== 'all') {
        query = query.eq('event_type', filter)
      }

      query = query.order('event_date', { ascending: false }).limit(100)

      const { data, error } = await query

      if (error) throw error

      setActivities(data?.map(event => ({
        ...event,
        agent_name: (event.agent as any)?.name,
        lead_name: (event.lead as any)?.full_name
      })) || [])
    } catch (err) {
      console.error('Error loading activities:', err)
    } finally {
      setLoading(false)
    }
  }

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case 'call':
        return 'fas fa-phone'
      case 'email':
        return 'fas fa-envelope'
      case 'meeting':
        return 'fas fa-calendar'
      case 'status_change':
        return 'fas fa-exchange-alt'
      case 'task':
        return 'fas fa-tasks'
      case 'document':
        return 'fas fa-file'
      case 'assignment':
        return 'fas fa-user-plus'
      default:
        return 'fas fa-circle'
    }
  }

  const getEventColor = (eventType: string) => {
    switch (eventType) {
      case 'call':
        return 'bg-primary text-white'
      case 'email':
        return 'bg-info text-white'
      case 'meeting':
        return 'bg-warning text-white'
      case 'status_change':
        return 'bg-success text-white'
      case 'task':
        return 'bg-error text-white'
      case 'document':
        return 'bg-neutral-500 text-white'
      case 'assignment':
        return 'bg-primary-dark text-white'
      default:
        return 'bg-neutral-300 text-neutral-700'
    }
  }

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'bg-error text-white'
      case 'high':
        return 'bg-warning text-white'
      case 'normal':
        return 'bg-info text-white'
      case 'low':
        return 'bg-neutral-300 text-neutral-700'
      default:
        return 'bg-neutral-300 text-neutral-700'
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-24 bg-neutral-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-bolt text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Activities</h1>
            <p className="text-neutral-600 text-lg">
              All timeline events and activities
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex items-center space-x-3">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            filter === 'all'
              ? 'bg-primary text-white'
              : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          All Activities
        </button>
        <button
          onClick={() => setFilter('call')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            filter === 'call'
              ? 'bg-primary text-white'
              : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <i className="fas fa-phone mr-2"></i>
          Calls
        </button>
        <button
          onClick={() => setFilter('email')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            filter === 'email'
              ? 'bg-primary text-white'
              : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <i className="fas fa-envelope mr-2"></i>
          Emails
        </button>
        <button
          onClick={() => setFilter('meeting')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            filter === 'meeting'
              ? 'bg-primary text-white'
              : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <i className="fas fa-calendar mr-2"></i>
          Meetings
        </button>
        <button
          onClick={() => setFilter('task')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            filter === 'task'
              ? 'bg-primary text-white'
              : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <i className="fas fa-tasks mr-2"></i>
          Tasks
        </button>
      </div>

      {/* Activities List */}
      {activities.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg shadow-lg border">
          <i className="fas fa-bolt text-neutral-300 text-4xl mb-4"></i>
          <h3 className="text-lg font-medium text-neutral-900 mb-2">No activities found</h3>
          <p className="text-neutral-500">Activities will appear here once they are logged.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {activities.map((activity) => (
            <div
              key={activity.id}
              className="bg-white rounded-lg shadow border p-4 hover:shadow-lg transition-shadow cursor-pointer"
              onClick={() => navigate(`/leads/profile/${activity.lead_id}`)}
            >
              <div className="flex items-start space-x-4">
                {/* Icon */}
                <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${getEventColor(activity.event_type)}`}>
                  <i className={`${getEventIcon(activity.event_type)} text-lg`}></i>
                </div>

                {/* Content */}
                <div className="flex-1">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-neutral-900">{activity.title}</h3>
                      <p className="text-sm text-neutral-600 mt-1">
                        {activity.description || activity.event_subtype.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <span className={`px-2 py-1 text-xs font-medium rounded ${getPriorityBadge(activity.priority)}`}>
                      {activity.priority}
                    </span>
                  </div>

                  {/* Meta Info */}
                  <div className="flex items-center space-x-4 mt-3 text-sm text-neutral-500">
                    {activity.lead_name && (
                      <span className="flex items-center">
                        <i className="fas fa-user mr-1"></i>
                        {activity.lead_name}
                      </span>
                    )}
                    {activity.agent_name && (
                      <span className="flex items-center">
                        <i className="fas fa-user-tie mr-1"></i>
                        {activity.agent_name}
                      </span>
                    )}
                    <span className="flex items-center">
                      <i className="fas fa-clock mr-1"></i>
                      {formatDateTime(activity.event_date)}
                    </span>
                    {activity.duration && (
                      <span className="flex items-center">
                        <i className="fas fa-stopwatch mr-1"></i>
                        {Math.floor(activity.duration / 60)}m {activity.duration % 60}s
                      </span>
                    )}
                    {activity.outcome && (
                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                        activity.outcome === 'successful' ? 'bg-success-light text-success' : 'bg-error-light text-error'
                      }`}>
                        {activity.outcome}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

