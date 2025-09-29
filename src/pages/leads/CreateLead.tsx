// src/pages/Lead/CreateLead.tsx

import React from 'react'
import { useNavigate } from 'react-router-dom'

const CreateLead: React.FC = () => {
  const navigate = useNavigate()

  return (
    <div className="bg-gray-50">
      <div className="border-b bg-white/80 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded bg-blue-600 inline-flex items-center justify-center text-white"><i className="fa-solid fa-magnet"></i></span>
            <h1 className="text-xl font-semibold text-gray-900">Create Lead</h1>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => navigate(-1)} className="px-3 py-2 rounded border bg-white hover:bg-gray-50">Back</button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="bg-white/90 ring-1 ring-gray-200 shadow-sm rounded-2xl p-8 w-full flex flex-col md:flex-row justify-between gap-10">
          <div className="flex-1">
            <h2 className="text-xl font-semibold text-gray-900 mb-2">How do you bring in Leads?</h2>
            <p className="text-gray-600 text-sm mb-6 leading-6">
              There are lots of ways to identify prospective customers for your product or service.
            </p>

            <ul className="space-y-3 text-gray-800 text-sm">
              {[
                'Social',
                'Webform',
                'Email',
                'Website visitors',
                'Google Sync',
                'Facebook Ads Sync',
                'LinkedIn Ads Sync',
              ].map((source) => (
                <li key={source} className="flex items-center">
                  <span className="mr-2 text-blue-500"><i className="fa-solid fa-circle-dot text-[10px]"></i></span>
                  <span>{source}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="hidden md:flex items-center">
            <div className="h-24 w-px bg-gray-200" />
            <span className="mx-4 text-gray-400 text-sm">or</span>
            <div className="h-24 w-px bg-gray-200" />
          </div>

          <div className="flex flex-col justify-center gap-4">
            <button
              onClick={() => navigate('/leads/create-form')}
              className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg shadow-sm text-sm"
            >
              <i className="fa-solid fa-plus"></i>
              Create Form
            </button>
            <button
              onClick={() => navigate('/leads/import')}
              className="inline-flex items-center justify-center gap-2 border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-medium px-6 py-2 rounded-lg shadow-sm text-sm"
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
