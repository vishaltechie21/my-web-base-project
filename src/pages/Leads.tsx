export default function Leads() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Leads</h1>
      <div className="mt-4 overflow-x-auto rounded-xl border bg-white">
        <table className="min-w-[640px] w-full text-left text-sm">
          <thead>
            <tr className="border-b bg-slate-50 text-slate-600">
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium">Last Activity</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {[
              { name: 'ACME Corp', status: 'New', owner: 'Priya', activity: 'Today' },
              { name: 'Nova Ltd', status: 'Qualified', owner: 'Rahul', activity: 'Yesterday' },
              { name: 'Zen Labs', status: 'Contacted', owner: 'Anish', activity: '2 days ago' },
            ].map((row) => (
              <tr key={row.name} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">{row.status}</span>
                </td>
                <td className="px-4 py-3 text-slate-700">{row.owner}</td>
                <td className="px-4 py-3 text-slate-700">{row.activity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}


