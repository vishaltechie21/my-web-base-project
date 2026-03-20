import type { ReactNode } from 'react';
import { useCubeQuery } from '@cubejs-client/react';
import { cubeApi } from '../../lib/cube';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';

const COLORS = ['#16a34a', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#db2777'];

type MetricAccent = 'primary' | 'success' | 'warning' | 'purple';

export default function CubeAnalytics() {
  // 1. Leads by Source Query
  const { resultSet: sourceData, isLoading: sourceLoading } = useCubeQuery({
    measures: ['Leads.count'],
    dimensions: ['Leads.source'],
  }, { cubeApi });

  // 2. Revenue by Month Query
  const { resultSet: revenueData, isLoading: revenueLoading } = useCubeQuery({
    measures: ['Deals.totalValue'],
    timeDimensions: [{
      dimension: 'Deals.closed_at',
      granularity: 'month'
    }],
    filters: [{
      member: 'Deals.stage',
      operator: 'equals',
      values: ['Closed Won']
    }]
  }, { cubeApi });

  // 3. Deals by Stage Query
  const { resultSet: stageData, isLoading: stageLoading } = useCubeQuery({
    measures: ['Deals.count'],
    dimensions: ['Deals.stage'],
  }, { cubeApi });

  // 4. Leads Overview (Total Counts)
  const { resultSet: overviewData, isLoading: overviewLoading } = useCubeQuery({
    measures: ['Leads.count', 'Leads.convertedCount', 'Deals.totalValue', 'Deals.count'],
  }, { cubeApi });

  if (sourceLoading || revenueLoading || stageLoading || overviewLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="animate-pulse space-y-8">
          <div className="h-32 bg-neutral-200 rounded-2xl"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-80 bg-neutral-100 rounded-2xl"></div>
            <div className="h-80 bg-neutral-100 rounded-2xl"></div>
          </div>
        </div>
      </div>
    );
  }

  const overview = overviewData ? overviewData.rawData()[0] ?? {} : {};
  const stageChartData = stageData ? stageData.chartPivot() : [];
  const sourceChartData = sourceData ? sourceData.chartPivot() : [];
  const revenueChartData = revenueData ? revenueData.chartPivot() : [];

  return (
    <div className="mx-auto w-full max-w-[1480px] space-y-8 pb-8">
      {/* Header */}
      <section className="relative overflow-hidden rounded-[30px] border border-[#dbead9] bg-[radial-gradient(circle_at_top_left,_rgba(22,163,74,0.18),_transparent_40%),linear-gradient(135deg,_#f6fff7,_#ffffff_58%,_#f3f4f6)] px-6 py-6 shadow-[0_24px_70px_rgba(15,23,42,0.08)] sm:px-8 lg:px-10 lg:py-8">
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#bbf7d0] bg-white/80 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-success shadow-sm backdrop-blur">
            <i className="fas fa-chart-pie text-[11px]"></i>
            Advanced Analytics
          </span>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-neutral-900 sm:text-4xl lg:text-[2.8rem]">
            Cube.js Business Intelligence
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600 sm:text-base">
            Scalable CRM analytics powered by Cube.js semantic layer. Real-time insights into your sales pipeline and lead performance.
          </p>
        </div>
      </section>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard 
          title="Total Leads" 
          value={overview['Leads.count'] || '0'} 
          icon="fas fa-bullseye" 
          accent="primary" 
        />
        <MetricCard 
          title="Conversions" 
          value={overview['Leads.convertedCount'] || '0'} 
          icon="fas fa-check-circle" 
          accent="success" 
        />
        <MetricCard 
          title="Active Deals" 
          value={overview['Deals.count'] || '0'} 
          icon="fas fa-handshake" 
          accent="warning" 
        />
        <MetricCard 
          title="Total Revenue" 
          value={`$${Number(overview['Deals.totalValue'] || 0).toLocaleString()}`} 
          icon="fas fa-dollar-sign" 
          accent="purple" 
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Revenue Growth */}
        <DashboardPanel title="Revenue Growth" icon="fas fa-line-chart" description="Monthly revenue from closed-won deals.">
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={revenueChartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="x" axisLine={false} tickLine={false} tick={{fill: '#9ca3af', fontSize: 12}} />
              <YAxis axisLine={false} tickLine={false} tick={{fill: '#9ca3af', fontSize: 12}} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
              />
              <Line type="monotone" dataKey="Deals.totalValue" stroke="#16a34a" strokeWidth={3} dot={{ r: 4, fill: '#16a34a' }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </DashboardPanel>

        {/* Lead Sources */}
        <DashboardPanel title="Leads by Source" icon="fas fa-share-nodes" description="Distribution of leads across different ad platforms.">
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={sourceChartData}
                dataKey="Leads.count"
                nameKey="x"
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
              >
                {sourceChartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend verticalAlign="bottom" height={36}/>
            </PieChart>
          </ResponsiveContainer>
        </DashboardPanel>

        {/* Sales Pipeline */}
        <DashboardPanel title="Sales Pipeline" icon="fas fa-filter" description="Number of deals in each pipeline stage.">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={stageChartData} layout="vertical" margin={{ left: 40 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0" />
              <XAxis type="number" axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="x" axisLine={false} tickLine={false} tick={{fill: '#4b5563', fontSize: 12}} />
              <Tooltip cursor={{fill: '#f9fafb'}} />
              <Bar dataKey="Deals.count" fill="#2563eb" radius={[0, 4, 4, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </DashboardPanel>
      </div>
    </div>
  );
}

function MetricCard({ title, value, icon, accent }: {
  title: string
  value: string | number | boolean
  icon: string
  accent: MetricAccent
}) {
  const styles: Record<MetricAccent, string> = {
    primary: 'from-primary-50/50 via-white to-white ring-primary/20',
    success: 'from-green-50/50 via-white to-white ring-green-100',
    warning: 'from-amber-50/50 via-white to-white ring-amber-100',
    purple: 'from-purple-50/50 via-white to-white ring-purple-100',
  };

  const colors: Record<MetricAccent, string> = {
    primary: 'text-primary bg-primary/10',
    success: 'text-green-600 bg-green-100',
    warning: 'text-amber-600 bg-amber-100',
    purple: 'text-purple-600 bg-purple-100',
  };

  return (
    <div className={`rounded-3xl border border-neutral-200/80 bg-gradient-to-br ${styles[accent]} p-6 shadow-sm ring-1 transition-all hover:-translate-y-1 hover:shadow-md`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400">{title}</p>
          <p className="mt-4 text-3xl font-black text-neutral-900 tracking-tight">{value}</p>
        </div>
        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${colors[accent]}`}>
          <i className={`${icon} text-lg`}></i>
        </div>
      </div>
    </div>
  );
}

function DashboardPanel({ title, description, icon, children }: {
  title: string
  description: string
  icon: string
  children: ReactNode
}) {
  return (
    <div className="rounded-[28px] border border-[#d8ead9] bg-white p-6 shadow-sm">
      <div className="mb-6 flex gap-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-neutral-50 text-success border border-[#cfe8d1]">
          <i className={icon}></i>
        </div>
        <div>
          <h2 className="text-xl font-bold text-neutral-900">{title}</h2>
          <p className="text-sm text-neutral-500">{description}</p>
        </div>
      </div>
      <div className="min-h-[300px] flex items-center justify-center">
        {children}
      </div>
    </div>
  );
}
