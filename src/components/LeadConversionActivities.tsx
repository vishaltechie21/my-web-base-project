import { formatDistanceToNow, parseISO } from 'date-fns'

interface LeadConversionActivity {
  id: string
  leadName: string
  company: string | null
  status: string
  timestamp: string
  description: string
}

interface LeadConversionActivitiesProps {
  activities: LeadConversionActivity[]
  navigate?: (path: string) => void
}

export default function LeadConversionActivities({ activities, navigate }: LeadConversionActivitiesProps) {
  const formatTimestamp = (timestamp: string): string => {
    try {
      // Parse the timestamp as ISO format (UTC)
      const date = parseISO(timestamp);
      const timeAgo = formatDistanceToNow(date, { addSuffix: true });

      // Customize the output to match the existing format
      if (timeAgo.includes('less than a minute')) {
        return 'Just now';
      }

      return timeAgo;
    } catch (error) {
      console.error('Error formatting timestamp:', error);
      return 'Just now';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Qualified':
        return 'text-success'
      case 'Contacted':
        return 'text-info'
      case 'Attempted to Contact':
        return 'text-warning'
      case 'Unqualified':
        return 'text-error'
      case 'Low Budget':
        return 'text-neutral-500'
      case 'Dealer':
        return 'text-purple-600'
      case 'Associate Disposition':
        return 'text-primary'
      case 'Follow Up':
        return 'text-info'
      default:
        return 'text-neutral-600'
    }
  }

  // Calculate metrics for cards
  const statusCounts = activities.reduce((acc, activity) => {
    acc[activity.status] = (acc[activity.status] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  const totalActivities = activities.length
  const qualifiedCount = statusCounts['Qualified'] || 0
  const contactedCount = statusCounts['Contacted'] || 0
  const attemptedCount = statusCounts['Attempted to Contact'] || 0

  // Calculate conversion percentage
  const conversionPercentage = totalActivities > 0 ? Math.round((qualifiedCount / totalActivities) * 100) : 0

  // Mock additional metrics (you can replace with real data later)
  const totalCalls = contactedCount + attemptedCount
  const totalEmails = Math.floor(totalActivities * 0.6) // Assume 60% of activities involve emails
  const followUps = Math.floor(totalActivities * 0.3) // Assume 30% need follow-ups

  return (
    <div className="space-y-4">
      {/* Status Cards - Compact Grid for Side Panel */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-background-secondary p-3 rounded-lg border border-neutral-200 shadow-sm">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-success rounded-lg flex items-center justify-center mr-2">
              <i className="fas fa-percentage text-white text-xs"></i>
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">Conversion</p>
              <p className="text-sm font-bold text-success">{conversionPercentage}%</p>
            </div>
          </div>
        </div>

        <div className="bg-background-secondary p-3 rounded-lg border border-neutral-200 shadow-sm">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-info rounded-lg flex items-center justify-center mr-2">
              <i className="fas fa-phone text-white text-xs"></i>
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">Calls</p>
              <p className="text-sm font-bold text-info">{totalCalls}</p>
            </div>
          </div>
        </div>

        <div className="bg-background-secondary p-3 rounded-lg border border-neutral-200 shadow-sm">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center mr-2">
              <i className="fas fa-envelope text-white text-xs"></i>
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">Emails</p>
              <p className="text-sm font-bold text-primary">{totalEmails}</p>
            </div>
          </div>
        </div>

        <div className="bg-background-secondary p-3 rounded-lg border border-neutral-200 shadow-sm">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-warning rounded-lg flex items-center justify-center mr-2">
              <i className="fas fa-redo text-white text-xs"></i>
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">Follow-ups</p>
              <p className="text-sm font-bold text-warning">{followUps}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activities - Compact List */}
      <div className="bg-background-secondary rounded-lg border border-neutral-200 shadow-sm">
        <div className="p-3 border-b border-neutral-200">
          <h3 className="text-sm font-semibold text-neutral-800 flex items-center">
            <i className="fas fa-history text-primary mr-2 text-xs"></i>
            Recent Activities
          </h3>
        </div>

        <div className="p-3">
          {activities.length === 0 ? (
            <div className="text-center py-4">
              <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-2">
                <i className="fas fa-chart-line text-neutral-400 text-sm"></i>
              </div>
              <p className="text-neutral-600 text-sm font-medium">No activities</p>
            </div>
          ) : (
            <div className="space-y-2">
              {activities.slice(0, 4).map((activity) => (
                <div key={activity.id} className="flex items-center justify-between p-2 bg-neutral-50 rounded border border-neutral-200">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center flex-shrink-0">
                        <i className="fas fa-user text-white text-xs"></i>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-semibold text-neutral-800 truncate">
                          {activity.leadName}
                        </h4>
                        {activity.company && (
                          <p className="text-xs text-neutral-500 truncate">{activity.company}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right ml-2">
                    <p className={`text-xs font-medium ${getStatusColor(activity.status)}`}>
                      {activity.description}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {formatTimestamp(activity.timestamp)}
                    </p>
                  </div>
                </div>
              ))}

              {/* View All Link */}
              <div className="text-center pt-2">
                <button
                  onClick={() => navigate?.('/leads')}
                  className="text-xs text-primary hover:text-primary-dark font-medium transition-colors duration-200"
                >
                  View all leads →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}