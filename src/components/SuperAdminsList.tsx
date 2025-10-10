import type { CrmUserProfile } from '../types/user'

interface SuperAdminMember {
  id: string
  name: string
  email: string
  role: string
  status: string
  created_at: string
}

interface SuperAdminsListProps {
  members: SuperAdminMember[]
}

export function SuperAdminsList({ members }: SuperAdminsListProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {members.map((member) => (
        <div key={member.id} className="bg-gradient-to-br from-neutral-50 to-neutral-100 rounded-xl p-4 hover:from-primary-50 hover:to-primary-100 transition-all duration-300 border border-neutral-200 hover:border-primary-200 group">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-primary to-primary-dark rounded-full flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
              <span className="text-white font-bold text-lg">
                {member.name.split(' ').map(n => n[0]).join('').toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-theme-primary group-hover:text-primary-dark transition-colors truncate">{member.name}</div>
              <div className="text-xs text-neutral-500 truncate">{member.email}</div>
              <div className="flex items-center mt-1 space-x-2">
                <span className="text-xs text-primary font-medium">
                  Super Admin
                </span>
                <div className={`w-2 h-2 rounded-full ${
                  member.status === 'active' ? 'bg-success' : 
                  member.status === 'inactive' ? 'bg-neutral-400' : 
                  'bg-error'
                }`}></div>
                <span className="text-xs text-neutral-500 capitalize">{member.status}</span>
              </div>
              <div className="text-xs text-neutral-400 mt-1">
                Joined: {new Date(member.created_at).toLocaleDateString()}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
