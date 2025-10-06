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
        <div key={member.id} className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl p-4 hover:from-purple-50 hover:to-purple-100 transition-all duration-300 border border-slate-200 hover:border-purple-200 group">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-purple-600 rounded-full flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
              <span className="text-white font-bold text-lg">
                {member.name.split(' ').map(n => n[0]).join('').toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-800 group-hover:text-purple-800 transition-colors truncate">{member.name}</div>
              <div className="text-xs text-slate-500 truncate">{member.email}</div>
              <div className="flex items-center mt-1 space-x-2">
                <span className="text-xs text-purple-600 font-medium">
                  Super Admin
                </span>
                <div className={`w-2 h-2 rounded-full ${
                  member.status === 'active' ? 'bg-emerald-500' : 
                  member.status === 'inactive' ? 'bg-slate-400' : 
                  'bg-red-500'
                }`}></div>
                <span className="text-xs text-slate-500 capitalize">{member.status}</span>
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Joined: {new Date(member.created_at).toLocaleDateString()}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
