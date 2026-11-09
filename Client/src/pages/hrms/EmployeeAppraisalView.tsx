import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { EmployeeService } from '../../services/employeeService';
import { useProfile } from '@shared/hooks/useProfile';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import { toast } from 'sonner';
import type { AppraisalMetrics } from '../../types/hrms';
import type { CrmUserProfile } from '@shared/types/user';

export default function EmployeeAppraisalView() {
  const { id: employeeId } = useParams();
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  
  const [employeeData, setEmployeeData] = useState<CrmUserProfile | null>(null);
  const [metrics, setMetrics] = useState<AppraisalMetrics>({
    employee_id: '',
    task_completion_rate: 0,
    on_time_delivery_rate: 0,
    kpi_score: 0,
    attendance_percentage: 0,
    late_logins: 0,
    leave_count: 0,
    peer_feedback_avg: 0,
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isEditingSalary, setIsEditingSalary] = useState(false);
  const [editableSalary, setEditableSalary] = useState<number>(0);

  // HR Decision State
  const [hrRating, setHrRating] = useState<number>(0);
  const [hrIncrement, setHrIncrement] = useState<number>(0);
  const [hrBonus, setHrBonus] = useState<number>(0);
  const [hrPromotion, setHrPromotion] = useState<boolean>(false);
  const [hrRemarks, setHrRemarks] = useState<string>('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const endDate = new Date().toISOString().split('T')[0];
        const startDate = new Date();
        startDate.setMonth(startDate.getMonth() - 6);
        const startDateStr = startDate.toISOString().split('T')[0];

        const response = await fetch(`${API_BASE_URL}/api/appraisal/data/${employeeId}?startDate=${startDateStr}&endDate=${endDate}`, { headers: getAuthHeaders() });
        const res = { data: await response.json() };
        
        if (res.data.success) {
          setEmployeeData(res.data.data.user);
          setEditableSalary(res.data.data.user.salary || 0);
          if (res.data.data.metrics) {
            setMetrics(res.data.data.metrics);
          }
        }
      } catch (_err) {
        console.error('Error fetching appraisal data:', _err);
        // Only show toast once if data is missing
        toast.info('No historical performance data found. Please use manual inputs.', { id: 'appraisal-data-missing' });
        // Still fetch user if metrics fail
        try {
          const employeeService = new EmployeeService(profile!);
          const user = await employeeService.getEmployeeById(employeeId!);
          if (user) {
            setEmployeeData(user);
            setEditableSalary(user.salary || 0);
          }
        } catch (_e) {
          console.error('User fetch failed too');
        }
      } finally {
        setLoading(false);
      }
    };

    if (employeeId) fetchData();
  }, [employeeId, profile]);

  const handleMetricChange = (field: keyof AppraisalMetrics, value: number) => {
    setMetrics(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!employeeData || !employeeId) return;
    try {
      setSubmitting(true);
      
      const appraisalData = {
        user_id: employeeId,
        reviewer_id: profile?.id,
        appraisal_period: 'Manual-Appraisal-' + new Date().getFullYear(),
        start_date: new Date(new Date().setMonth(new Date().getMonth() - 6)).toISOString().split('T')[0],
        end_date: new Date().toISOString().split('T')[0],
        status: 'completed',
        
        // Final Metrics Used
        performance_score: (metrics.task_completion_rate + metrics.on_time_delivery_rate + metrics.kpi_score) / 3,
        attendance_score: metrics.attendance_percentage,
        culture_score: metrics.peer_feedback_avg * 20,
        
        // Manual HR Inputs
        hr_rating: hrRating,
        hr_increment_percentage: hrIncrement,
        hr_bonus_amount: hrBonus,
        hr_promotion_toggle: hrPromotion,
        hr_remarks: hrRemarks,
        
        salary_before: employeeData.salary || 0,
        salary_after: editableSalary * (1 + hrIncrement / 100) + hrBonus,
        is_final_approved: true,
        approved_by: profile?.id,
        approved_at: new Date().toISOString()
      };

      const rawRes = await fetch(`${API_BASE_URL}/api/appraisal/submit`, {
        method: 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(appraisalData)
      });
      const res = { data: await rawRes.json() };
      
      if (res.data.success) {
        // Update user salary if approved
        try {
          const employeeService = new EmployeeService(profile!);
          await employeeService.updateEmployeeProfile(employeeId, {
            salary: appraisalData.salary_after
          } as Record<string, unknown>);
        } catch (salaryErr) {
          console.warn('Salary update failed:', salaryErr);
        }

        toast.success('Appraisal submitted successfully!');
        navigate('/hrms/appraisal');
      }
    } catch (_err) {
      console.error('Submission error:', _err);
      toast.error(_err instanceof Error ? _err.message : 'Failed to submit appraisal');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-screen">
      <div className="text-center">
        <i className="fas fa-circle-notch fa-spin text-4xl text-primary mb-4"></i>
        <p className="text-neutral-600">Loading appraisal interface...</p>
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 bg-neutral-50 min-h-screen">
      {/* Header with Salary Edit */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
        <div className="flex items-center">
          <button onClick={() => navigate('/hrms/appraisal')} className="mr-6 p-2 rounded-full hover:bg-neutral-200">
            <i className="fas fa-arrow-left text-neutral-600"></i>
          </button>
          <div className="w-16 h-16 bg-white rounded-2xl shadow-lg flex items-center justify-center mr-5 border p-1">
             {employeeData?.profile_image ? (
               <img src={employeeData.profile_image} className="w-full h-full rounded-2xl object-cover" alt="" />
             ) : (
               <i className="fas fa-user-tie text-3xl text-neutral-400"></i>
             )}
          </div>
          <div>
            <h1 className="text-3xl font-bold text-neutral-800">{employeeData?.name || 'Loading...'}</h1>
            <p className="text-neutral-500">{employeeData?.designation} • {employeeData?.department}</p>
          </div>
        </div>
        
        <div className="bg-white p-4 rounded-2xl shadow-md border flex items-center gap-6">
          <div className="text-right">
            <span className="text-neutral-400 text-xs uppercase font-bold block mb-1">Current Salary Control</span>
            {isEditingSalary ? (
              <div className="flex items-center gap-2">
                <input 
                  type="number" 
                  value={editableSalary} 
                  onChange={(e) => setEditableSalary(Number(e.target.value))}
                  className="w-32 border rounded px-2 py-1 font-bold text-primary outline-none"
                />
                <button onClick={() => setIsEditingSalary(false)} className="text-success-600"><i className="fas fa-check"></i></button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-2xl font-black text-primary">₹{editableSalary.toLocaleString()}</span>
                <button onClick={() => setIsEditingSalary(true)} className="text-neutral-400 hover:text-primary"><i className="fas fa-edit text-sm"></i></button>
              </div>
            )}
          </div>
          <div className="w-[1px] h-10 bg-neutral-200"></div>
          <div className="text-right">
             <span className="text-neutral-400 text-xs uppercase font-bold block mb-1">Status</span>
             <span className="bg-success-50 text-success-700 px-3 py-1 rounded-full text-xs font-bold border border-success-200">Active</span>
          </div>
        </div>
      </div>

      {/* Editable Performance Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-10">
        <div className="bg-white p-7 rounded-3xl shadow-lg border border-neutral-100">
           <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
             <i className="fas fa-chart-line w-6 h-6 mr-3 text-primary"></i>
             Performance Points
           </h2>
           <div className="space-y-4">
              <EditableMetric 
                label="Task Completion %" 
                value={metrics.task_completion_rate} 
                onChange={(v) => handleMetricChange('task_completion_rate', v)}
              />
              <EditableMetric 
                label="On-Time Delivery %" 
                value={metrics.on_time_delivery_rate} 
                onChange={(v) => handleMetricChange('on_time_delivery_rate', v)}
              />
              <EditableMetric 
                label="KPI Score (0-100)" 
                value={metrics.kpi_score} 
                onChange={(v) => handleMetricChange('kpi_score', v)}
              />
           </div>
        </div>

        <div className="bg-white p-7 rounded-3xl shadow-lg border border-neutral-100">
           <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
             <i className="fas fa-calendar-alt w-6 h-6 mr-3 text-success"></i>
             Reliability Control
           </h2>
           <div className="space-y-4">
              <EditableMetric 
                label="Attendance Rate %" 
                value={metrics.attendance_percentage} 
                onChange={(v) => handleMetricChange('attendance_percentage', v)}
              />
              <EditableMetric 
                label="Late Logins Count" 
                value={metrics.late_logins} 
                onChange={(v) => handleMetricChange('late_logins', v)}
              />
              <EditableMetric 
                label="Leave Days" 
                value={metrics.leave_count} 
                onChange={(v) => handleMetricChange('leave_count', v)}
              />
           </div>
        </div>

        <div className="bg-white p-7 rounded-3xl shadow-lg border border-neutral-100">
           <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
             <i className="fas fa-heart w-6 h-6 mr-3 text-red-500"></i>
             Culture & Peer Rating
           </h2>
           <div className="space-y-4">
              <EditableMetric 
                label="Peer Feedback Avg (1-5)" 
                value={metrics.peer_feedback_avg} 
                max={5}
                onChange={(v) => handleMetricChange('peer_feedback_avg', v)}
              />
              <div className="p-4 bg-neutral-50 rounded-xl border italic text-xs text-neutral-500 mt-6">
                Manual override enabled. Adjust culture points based on anecdotal evidence or manual surveys if system data is unavailable.
              </div>
           </div>
        </div>
      </div>

      {/* Decision Center */}
      <div className="bg-white p-8 rounded-[2rem] shadow-xl border border-neutral-100 mb-10">
        <h2 className="text-2xl font-bold text-neutral-800 mb-8 flex items-center">
          <i className="fas fa-gavel mr-3 text-warning-500"></i>
          Final Appraisal Decisions
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="space-y-8">
            <div>
              <label className="text-xs font-black text-neutral-400 uppercase block mb-4 tracking-widest text-primary">Star Rating (Overall)</label>
              <div className="flex gap-4">
                {[1, 2, 3, 4, 5].map(num => (
                  <button
                    key={num}
                    onClick={() => setHrRating(num)}
                    className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center transition-all ${
                      hrRating === num 
                      ? 'bg-primary border-primary text-white shadow-lg' 
                      : 'border-neutral-100 text-neutral-400 hover:border-primary/30'
                    }`}
                  >
                    <span className="font-bold text-lg">{num}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="text-xs font-bold text-neutral-600 block mb-2">Increment (%)</label>
                <div className="relative">
                  <input 
                    type="number" 
                    value={hrIncrement}
                    onChange={(e) => setHrIncrement(Number(e.target.value))}
                    className="w-full bg-neutral-50 border border-neutral-200 px-4 py-3 rounded-xl font-bold outline-none focus:ring-2 focus:ring-primary"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 font-bold">%</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-neutral-600 block mb-2">Bonus (₹)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 font-bold">₹</span>
                  <input 
                    type="number" 
                    value={hrBonus}
                    onChange={(e) => setHrBonus(Number(e.target.value))}
                    className="w-full bg-neutral-50 border border-neutral-200 pl-8 pr-4 py-3 rounded-xl font-bold outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 bg-primary/5 p-4 rounded-xl border border-primary/10">
              <input 
                type="checkbox" 
                id="promotion" 
                checked={hrPromotion}
                onChange={(e) => setHrPromotion(e.target.checked)}
                className="w-5 h-5 rounded-md text-primary" 
              />
              <label htmlFor="promotion" className="text-sm font-bold text-primary cursor-pointer uppercase">Recommend for Promotion</label>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-neutral-600 block mb-3">Final Feedback & Roadmap</label>
            <textarea 
              placeholder="Enter comprehensive feedback for the employee..."
              rows={6}
              value={hrRemarks}
              onChange={(e) => setHrRemarks(e.target.value)}
              className="w-full bg-neutral-50 border border-neutral-200 p-5 rounded-2xl font-medium outline-none focus:ring-2 focus:ring-primary resize-none"
            ></textarea>
            
            <div className="mt-8">
              <div className="text-sm text-neutral-500 mb-4 bg-neutral-50 p-4 rounded-lg flex justify-between">
                <span>Calculated New Salary:</span>
                <span className="font-bold text-neutral-800">
                  ₹{Math.round(editableSalary * (1 + hrIncrement / 100) + hrBonus).toLocaleString()}
                </span>
              </div>
              <button 
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full bg-neutral-900 text-white py-5 rounded-2xl font-black text-lg shadow-2xl hover:bg-black transition-all hover:scale-[1.02] disabled:opacity-50"
              >
                {submitting ? 'Syncing...' : 'Finalize & Update Salary'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function EditableMetric({ label, value, onChange, max = 100 }: { label: string; value: number; onChange: (v: number) => void; max?: number }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between items-center text-xs font-bold text-neutral-500">
        <label>{label}</label>
        <span className={value > max * 0.8 ? 'text-success-600' : value > max * 0.5 ? 'text-warning-600' : 'text-error-600'}>
          {value}/{max}
        </span>
      </div>
      <input 
        type="range" 
        min={0} 
        max={max} 
        step={max === 5 ? 0.1 : 1}
        value={value} 
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary h-2 bg-neutral-100 rounded-lg appearance-none cursor-pointer"
      />
    </div>
  );
}
