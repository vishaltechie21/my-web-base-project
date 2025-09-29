export default function Dashboard() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Dashboard</h1>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:mt-6 sm:gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Leads" value="1,248" trend="▲ 4.3%" trendColor="text-green-600" />
        <StatCard title="Deals" value="312" trend="▼ 1.1%" trendColor="text-red-600" />
        <StatCard title="Revenue" value="$86.4k" trend="▲ 7.8%" trendColor="text-green-600" />
        <StatCard title="Activities" value="542" trend="—" trendColor="text-slate-500" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:mt-6 lg:grid-cols-3">
        <div className="rounded-xl border bg-white p-3 sm:p-4 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-700">Pipeline Overview</h2>
          <div className="mt-3 h-52 rounded-lg bg-slate-100 sm:h-64" />
        </div>

        <div className="rounded-xl border bg-white p-3 sm:p-4">
          <h2 className="text-sm font-semibold text-slate-700">Tasks</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            <li className="rounded-lg border p-3">Follow up with ACME Corp</li>
            <li className="rounded-lg border p-3">Prepare Q3 forecast</li>
            <li className="rounded-lg border p-3">Demo for Nova Ltd</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

function StatCard({ title, value, trend, trendColor }: { title: string; value: string; trend: string; trendColor: string }) {
  return (
    <div className="rounded-xl border bg-white p-3 sm:p-4">
      <div className="text-sm text-slate-600">{title}</div>
      <div className="mt-1 flex items-end justify-between">
        <div className="text-2xl font-semibold text-slate-900">{value}</div>
        <div className={`text-xs ${trendColor}`}>{trend}</div>
      </div>
    </div>
  )
}


