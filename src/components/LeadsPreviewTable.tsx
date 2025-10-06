interface Lead {
  'Full Name': string
  Company: string
  EMail: string
  Phone: string
  Priority: string
  [key: string]: any
}

interface LeadsPreviewTableProps {
  data: Lead[]
  maxRows?: number
}

export default function LeadsPreviewTable({ data, maxRows = 5 }: LeadsPreviewTableProps) {
  if (!data || data.length === 0) {
    return null
  }

  const displayData = data.slice(0, maxRows)
  const remainingCount = data.length - maxRows

  return (
    <div className="mb-6">
      <h3 className="text-lg font-semibold text-slate-800 mb-4">
        Preview Data ({data.length} records)
      </h3>
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
  <table className="min-w-max divide-y divide-slate-200 table-auto">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider sticky left-0 bg-slate-50 z-20 w-48">
                Name
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                Company
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                Email
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                Phone
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                Priority
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200">
            {displayData.map((lead, index) => (
              <tr key={index} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-sm text-slate-900 sticky left-0 bg-white z-10 w-48">
                  {lead['Full Name']}
                </td>
                <td className="px-4 py-3 text-sm text-slate-900">
                  {lead.Company}
                </td>
                <td className="px-4 py-3 text-sm text-slate-900">
                  {lead.EMail}
                </td>
                <td className="px-4 py-3 text-sm text-slate-900">
                  {lead.Phone}
                </td>
                <td className="px-4 py-3 text-sm">
                  <span 
                    className={`px-2 py-1 text-xs rounded-full ${
                      lead.Priority === 'High' 
                        ? 'bg-red-100 text-red-800' 
                        : lead.Priority === 'Urgent' 
                        ? 'bg-orange-100 text-orange-800' 
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {lead.Priority}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {remainingCount > 0 && (
          <div className="px-4 py-2 bg-slate-50 text-sm text-slate-600">
            ... and {remainingCount} more records
          </div>
        )}
      </div>
    </div>
  )
}
