import React from 'react';
import { useProfile } from '@shared/hooks/useProfile';
import EmployeePayrollView from './EmployeePayrollView';
import Loader from '@shared/components/Loader';

export default function MySalary() {
  const { data: profile, loading } = useProfile();

  if (loading) return <Loader />;

  if (!profile) {
    return (
      <div className="p-8 text-center text-neutral-600">
        Please log in to view your monthly salary details.
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-background-secondary p-6 rounded-xl border shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 flex items-center">
            <i className="fas fa-wallet text-green-600 mr-3"></i>
            My Monthly Salary & Payslips
          </h1>
          <p className="text-neutral-500 text-sm mt-1">
            View your monthly generated salary, attendance days, gross/net pay breakdown, and download payslip receipts.
          </p>
        </div>
      </div>

      {/* Employee Payroll View */}
      <EmployeePayrollView employee={profile} viewerProfile={profile} />
    </div>
  );
}
