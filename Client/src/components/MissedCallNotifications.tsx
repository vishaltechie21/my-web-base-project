import { useEffect, useState } from 'react'

export default function MissedCallNotifications() {
  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col min-w-0">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
          <i className="fas fa-phone-slash mr-2 text-neutral-600"></i>
          Missed Calls
        </h2>
      </div>
      <div className="flex-1 flex items-center justify-center text-sm text-neutral-500">
        No missed calls at the moment.
      </div>
    </div>
  )
}
