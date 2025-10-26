import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'

const CreateLead: React.FC = () => {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  
  // Check if user has organization role
  const isOrganizationRole = profile?.role === 'organization'

  return (
    <div className="bg-neutral-50">
      <div className="border-b bg-white/80 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-4 flex items-center">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded bg-primary inline-flex items-center justify-center text-white"><i className="fa-solid fa-magnet"></i></span>
            <h1 className="text-xl font-semibold text-neutral-900">Create Lead</h1>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="bg-white/90 ring-1 ring-neutral-200 shadow-sm rounded-2xl p-8 w-full flex items-center justify-center">
          <div className="flex flex-col items-center gap-6">
            <button
              onClick={() => navigate('/leads/create-form')}
              className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary-dark text-white font-medium px-8 py-3 rounded-lg shadow-sm text-base"
            >
              <i className="fa-solid fa-plus"></i>
              Create Form
            </button>
            <span className="text-neutral-400 text-sm">or</span>
            <button
              onClick={() => isOrganizationRole && navigate('/leads/import')}
              className={`inline-flex items-center justify-center gap-2 border border-neutral-200 font-medium px-8 py-3 rounded-lg shadow-sm text-base transition-colors ${
                isOrganizationRole 
                  ? 'bg-white hover:bg-neutral-50 text-neutral-800 cursor-pointer' 
                  : 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
              }`}
              disabled={!isOrganizationRole}
              title={!isOrganizationRole ? "You don't have the authority to import leads. Only Organization can import leads." : "Import leads from files"}
            >
              <i className="fa-solid fa-file-arrow-up"></i>
              Import Leads
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CreateLead
