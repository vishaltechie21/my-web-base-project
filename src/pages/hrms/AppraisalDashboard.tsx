import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import type { CrmUserProfile } from '../../types/user';
import type { Appraisal } from '../../types/hrms';

export default function AppraisalDashboard() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const [employees, setEmployees] = useState<CrmUserProfile[]>([]);
  const [appraisals, setAppraisals] = useState<Record<string, Appraisal>>({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const fetchEmployees = async () => {
      if (!profile) return;
      try {
        setLoading(true);
        // Fetch employees under this organization (or all if admin)
        let query = supabase
          .from('users')
          .select('*')
          .in('role', ['agent', 'manager', 'other']);

        if (profile.role !== 'administrator') {
          query = query.eq('organization_id', profile.organization_id || profile.id);
        }

        const { data, error } = await query;
        if (error) throw error;
        setEmployees((data as unknown as CrmUserProfile[]) || []);

        // Fetch latest appraisal for each employee
        const { data: appraisalData, error: appraisalError } = await supabase
          .from('appraisals')
          .select('*')
          .order('created_at', { ascending: false });

        if (!appraisalError && appraisalData) {
          const latestAppraisals: Record<string, Appraisal> = {};
          appraisalData.forEach((app) => {
            if (!latestAppraisals[app.user_id]) {
              latestAppraisals[app.user_id] = app as Appraisal;
            }
          });
          setAppraisals(latestAppraisals);
        }
      } catch (_err) {
        console.error('Error fetching appraisal data:', _err);
      } finally {
        setLoading(false);
      }
    };

    fetchEmployees();
  }, [profile]);

  const departments = ['All', ...Array.from(new Set(employees.map(e => e.department || 'Other')))];

  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = emp.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         emp.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept = selectedDept === 'All' || emp.department === selectedDept;
    const matchesStatus = statusFilter === 'all' || 
                         (statusFilter === 'pending' && !appraisals[emp.id]) ||
                         (statusFilter === 'completed' && appraisals[emp.id]?.status === 'completed');
    return matchesSearch && matchesDept && matchesStatus;
  });

  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage);
  const currentEmployees = filteredEmployees.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedDept, statusFilter]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-award text-white text-2xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Appraisal Center</h1>
            <p className="text-neutral-600 text-lg">Manage employee performance evaluations and salary increments.</p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="relative w-64 lg:w-80">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <i className="fas fa-search text-neutral-400"></i>
            </div>
            <input
              type="text"
              placeholder="Search employee..."
              className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
              >
                <i className="fas fa-times-circle"></i>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div 
          onClick={() => setStatusFilter('all')}
          className={`p-6 rounded-lg shadow-lg border transition-all cursor-pointer hover:scale-[1.02] ${
            statusFilter === 'all' ? 'bg-primary/5 border-primary ring-1 ring-primary' : 'bg-background-secondary border-neutral-200'
          }`}
        >
          <h3 className="text-neutral-500 font-medium mb-1">Total Employees</h3>
          <div className="text-3xl font-bold text-neutral-800">{employees.length}</div>
          {statusFilter === 'all' && <div className="text-[10px] text-primary font-bold uppercase mt-2">Active Filter</div>}
        </div>
        
        <div 
          onClick={() => setStatusFilter('pending')}
          className={`p-6 rounded-lg shadow-lg border transition-all cursor-pointer hover:scale-[1.02] ${
            statusFilter === 'pending' ? 'bg-warning/5 border-warning ring-1 ring-warning' : 'bg-background-secondary border-neutral-200'
          }`}
        >
          <h3 className="text-neutral-500 font-medium mb-1">Pending Appraisals</h3>
          <div className="text-3xl font-bold text-warning-600">
            {employees.length - Object.keys(appraisals).length}
          </div>
          {statusFilter === 'pending' && <div className="text-[10px] text-warning-600 font-bold uppercase mt-2">Active Filter</div>}
        </div>

        <div 
          onClick={() => setStatusFilter('completed')}
          className={`p-6 rounded-lg shadow-lg border transition-all cursor-pointer hover:scale-[1.02] ${
            statusFilter === 'completed' ? 'bg-success/5 border-success ring-1 ring-success' : 'bg-background-secondary border-neutral-200'
          }`}
        >
          <h3 className="text-neutral-500 font-medium mb-1">Completed (This Quarter)</h3>
          <div className="text-3xl font-bold text-success-600">
            {Object.values(appraisals).filter(a => a.status === 'completed').length}
          </div>
          {statusFilter === 'completed' && <div className="text-[10px] text-success-600 font-bold uppercase mt-2">Active Filter</div>}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-background-secondary p-4 rounded-lg shadow-md border mb-6 flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <i className="fas fa-filter text-neutral-400"></i>
          <span className="text-sm font-medium text-neutral-700">Filter by Department:</span>
        </div>
        <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
          {departments.map(dept => (
            <button
              key={dept}
              onClick={() => setSelectedDept(dept)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                selectedDept === dept 
                  ? 'bg-primary text-white shadow-md' 
                  : 'bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-50'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>
      </div>

      {/* Employee List Section */}
      <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
        <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
          <div className="flex items-center">
            <i className="fas fa-users w-5 h-5 mr-2 text-neutral-600"></i>
            <h2 className="text-lg font-semibold text-neutral-900">Workforce Overview</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-neutral-600">Show</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
            >
              <option value={5}>5 items</option>
              <option value={10}>10 items</option>
              <option value={20}>20 items</option>
              <option value={50}>50 items</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-neutral-50 text-neutral-600 text-xs uppercase tracking-wider font-semibold">
              <tr>
                <th className="px-6 py-4">Employee</th>
                <th className="px-6 py-4">Department & Role</th>
                <th className="px-6 py-4">Current Salary</th>
                <th className="px-6 py-4">Last Rating</th>
                <th className="px-6 py-4">Last Appraisal</th>
                <th className="px-6 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-neutral-500">
                    <i className="fas fa-circle-notch fa-spin text-2xl mb-2"></i>
                    <p>Loading workforce data...</p>
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-neutral-500">
                    No employees found matching your criteria.
                  </td>
                </tr>
              ) : (
                currentEmployees.map((emp) => {
                  const lastApp = appraisals[emp.id];
                  return (
                    <tr 
                      key={emp.id} 
                      className="hover:bg-neutral-50 transition-colors cursor-pointer"
                      onClick={() => navigate(`/hrms/appraisal/${emp.id}`)}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center">
                          <div className="w-10 h-10 rounded-full bg-neutral-100 flex items-center justify-center mr-3 border border-neutral-200">
                            {emp.profile_image ? (
                              <img src={emp.profile_image} alt="" className="w-full h-full rounded-full object-cover" />
                            ) : (
                              <i className="fas fa-user text-neutral-400"></i>
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-neutral-900">{emp.name}</div>
                            <div className="text-xs text-neutral-500">{emp.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-neutral-900">{emp.department || 'N/A'}</div>
                        <div className="text-xs text-neutral-500 capitalize">{emp.role}</div>
                      </td>
                      <td className="px-6 py-4 font-medium text-neutral-800">
                        ₹{emp.salary?.toLocaleString() || '0'}
                      </td>
                      <td className="px-6 py-4">
                        {lastApp?.hr_rating ? (
                          <div className="flex items-center text-warning-500">
                            {[...Array(5)].map((_, i) => (
                              <i key={i} className={`fas fa-star text-xs ${i < lastApp.hr_rating! ? 'text-warning-500' : 'text-neutral-200'}`}></i>
                            ))}
                            <span className="ml-2 text-xs font-bold text-neutral-700">{lastApp.hr_rating}/5</span>
                          </div>
                        ) : (
                          <span className="text-xs text-neutral-400 italic">No rating</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-neutral-700">
                          {lastApp ? new Date(lastApp.created_at).toLocaleDateString() : 'Never'}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => navigate(`/hrms/appraisal/${emp.id}`)}
                          className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-dark transition shadow-sm"
                        >
                          Start Appraisal
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        
        {/* Pagination Footer */}
        {!loading && filteredEmployees.length > 0 && (
          <div className="px-6 py-4 border-t border-neutral-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="text-sm text-neutral-600">
              Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, filteredEmployees.length)} of {filteredEmployees.length} entries
            </span>
            <div className="flex space-x-2">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="px-3 py-1 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                First
              </button>
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                Previous
              </button>
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages || totalPages === 0}
                className="px-3 py-1 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                Next
              </button>
              <button
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages || totalPages === 0}
                className="px-3 py-1 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
