import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PayrollSettingsService } from '../api/payrollSettingsService';
import { SalaryComponentService } from '../api/salaryComponentService';
import { SalaryStructureService, type SaveStructureInput } from '../api/salaryStructureService';
import { SalaryAssignmentService, type AssignSalaryPayload } from '../api/salaryAssignmentService';
import { StatutoryConfigService, type StatutoryConfigsMap } from '../api/statutoryConfigService';
import { PayrollAdjustmentService } from '../api/payrollAdjustmentService';
import { LoanService } from '../api/loanService';
import {
  PayrollRunService,
  type MonthlyAttendancePreviewRow,
  type PrecheckReport,
} from '../api/payrollRunService';
import { PayslipService } from '../api/payslipService';
import type {
  PayrollSettings,
  SalaryComponent,
  SalaryStructure,
  EmployeeSalaryAssignment,
  StatutoryType,
  PayrollAdjustment,
  EmployeeLoan,
  EmployeeLoanRepayment,
  PayrollRun,
  PayrollRunEmployee,
  PayrollRunStatus,
  RunEmployeeStatus,
  PayslipTemplate,
  PayrollAuditLog,
} from '../types';

// ----------------------------------------------------
// Payroll Settings Hooks
// ----------------------------------------------------

export function usePayrollSettings(organizationId?: string | null) {
  return useQuery<PayrollSettings | null>({
    queryKey: ['payroll', 'settings', organizationId],
    queryFn: () => (organizationId ? PayrollSettingsService.getSettings(organizationId) : null),
    enabled: !!organizationId,
  });
}

export function useUpdatePayrollSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      updates,
      userId,
    }: {
      organizationId: string;
      updates: Partial<Omit<PayrollSettings, 'id' | 'organization_id' | 'created_at' | 'updated_at'>>;
      userId?: string | null;
    }) => PayrollSettingsService.updateSettings(organizationId, updates, userId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'settings', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

// ----------------------------------------------------
// Salary Component Hooks
// ----------------------------------------------------

export function useSalaryComponents(organizationId?: string | null) {
  return useQuery<SalaryComponent[]>({
    queryKey: ['payroll', 'components', organizationId],
    queryFn: () => (organizationId ? SalaryComponentService.getComponents(organizationId) : []),
    enabled: !!organizationId,
  });
}

export function useSaveSalaryComponent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      component,
    }: {
      organizationId: string;
      component: Partial<SalaryComponent>;
    }) => SalaryComponentService.saveComponent(organizationId, component),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'components', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'structures', vars.organizationId] });
    },
  });
}

export function useDeleteSalaryComponent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizationId, componentId }: { organizationId: string; componentId: string }) =>
      SalaryComponentService.deleteComponent(organizationId, componentId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'components', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'structures', vars.organizationId] });
    },
  });
}

export function useSeedDefaultComponents() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (organizationId: string) => SalaryComponentService.seedDefaults(organizationId),
    onSuccess: (_, orgId) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'components', orgId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'structures', orgId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'statutory', orgId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'settings', orgId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'templates', orgId] });
    },
  });
}

// ----------------------------------------------------
// Salary Structure Hooks
// ----------------------------------------------------

export function useSalaryStructures(organizationId?: string | null) {
  return useQuery<SalaryStructure[]>({
    queryKey: ['payroll', 'structures', organizationId],
    queryFn: () => (organizationId ? SalaryStructureService.getStructures(organizationId) : []),
    enabled: !!organizationId,
  });
}

export function useSalaryStructure(structureId?: string | null, organizationId?: string | null) {
  return useQuery<SalaryStructure | null>({
    queryKey: ['payroll', 'structure', organizationId, structureId],
    queryFn: () =>
      structureId && organizationId
        ? SalaryStructureService.getStructureById(organizationId, structureId)
        : null,
    enabled: !!structureId && !!organizationId,
  });
}

export function useSaveSalaryStructure() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      structure,
    }: {
      organizationId: string;
      structure: SaveStructureInput;
    }) => SalaryStructureService.saveStructure(organizationId, structure),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'structures', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
    },
  });
}

export function useCloneSalaryStructure() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      sourceStructureId,
      newName,
    }: {
      organizationId: string;
      sourceStructureId: string;
      newName: string;
    }) => SalaryStructureService.cloneStructure(organizationId, sourceStructureId, newName),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'structures', vars.organizationId] });
    },
  });
}

export function useDeleteSalaryStructure() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizationId, structureId }: { organizationId: string; structureId: string }) =>
      SalaryStructureService.deleteStructure(organizationId, structureId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'structures', vars.organizationId] });
    },
  });
}

// ----------------------------------------------------
// Salary Assignment & Admin Approval Hooks
// ----------------------------------------------------

export function useEmployeeAssignments(organizationId?: string | null, employeeId?: string) {
  return useQuery<EmployeeSalaryAssignment[]>({
    queryKey: ['payroll', 'assignments', organizationId, employeeId],
    queryFn: () =>
      organizationId ? SalaryAssignmentService.getAssignments(organizationId, employeeId) : [],
    enabled: !!organizationId,
  });
}

export function useActiveSalaryAssignment(
  organizationId?: string | null,
  employeeId?: string | null
) {
  return useQuery<EmployeeSalaryAssignment | null>({
    queryKey: ['payroll', 'assignment', organizationId, employeeId],
    queryFn: () =>
      organizationId && employeeId
        ? SalaryAssignmentService.getActiveAssignment(organizationId, employeeId)
        : null,
    enabled: !!organizationId && !!employeeId,
  });
}

export function useAssignmentHistory(organizationId?: string | null, employeeId?: string | null) {
  return useQuery<EmployeeSalaryAssignment[]>({
    queryKey: ['payroll', 'assignment-history', organizationId, employeeId],
    queryFn: () =>
      organizationId && employeeId
        ? SalaryAssignmentService.getRevisionHistory(organizationId, employeeId)
        : [],
    enabled: !!organizationId && !!employeeId,
  });
}

export function useAssignSalary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      payload,
    }: {
      organizationId: string;
      payload: AssignSalaryPayload;
    }) => SalaryAssignmentService.assignSalary(organizationId, payload),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignments', vars.organizationId] });
      queryClient.invalidateQueries({
        queryKey: ['payroll', 'assignment', vars.organizationId, vars.payload.employee_id],
      });
      queryClient.invalidateQueries({
        queryKey: ['payroll', 'assignment-history', vars.organizationId, vars.payload.employee_id],
      });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useBulkAssignSalary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      assignments,
    }: {
      organizationId: string;
      assignments: AssignSalaryPayload[];
    }) => SalaryAssignmentService.bulkAssignSalary(organizationId, assignments),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useApproveSalaryAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      assignmentId,
      adminUserId,
      adminName,
      reason,
    }: {
      organizationId: string;
      assignmentId: string;
      adminUserId: string;
      adminName?: string | null;
      reason?: string | null;
    }) =>
      SalaryAssignmentService.approveAssignment(
        organizationId,
        assignmentId,
        adminUserId,
        adminName,
        reason
      ),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignment-history', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useRejectSalaryAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      assignmentId,
      adminUserId,
      adminName,
      reason,
    }: {
      organizationId: string;
      assignmentId: string;
      adminUserId: string;
      adminName?: string | null;
      reason: string;
    }) =>
      SalaryAssignmentService.rejectAssignment(
        organizationId,
        assignmentId,
        adminUserId,
        adminName,
        reason
      ),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignment-history', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useResubmitSalaryAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      assignmentId,
      userId,
      userName,
      reason,
    }: {
      organizationId: string;
      assignmentId: string;
      userId: string;
      userName?: string | null;
      reason?: string | null;
    }) =>
      SalaryAssignmentService.resubmitAssignment(
        organizationId,
        assignmentId,
        userId,
        userName,
        reason
      ),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useDeleteSalaryAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      assignmentId,
    }: {
      organizationId: string;
      assignmentId: string;
    }) => SalaryAssignmentService.deleteAssignment(organizationId, assignmentId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'attendance-preview', vars.organizationId] });
    },
  });
}

// ----------------------------------------------------
// Statutory Config Hooks
// ----------------------------------------------------

export function useStatutoryConfigs(organizationId?: string | null) {
  return useQuery<StatutoryConfigsMap>({
    queryKey: ['payroll', 'statutory', organizationId],
    queryFn: () =>
      organizationId
        ? StatutoryConfigService.getConfigs(organizationId)
        : { PF: null, ESI: null, PT: null, LWF: null, TDS: null },
    enabled: !!organizationId,
  });
}

export function useSaveStatutoryConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      type,
      config,
      effectiveFrom,
      userId,
    }: {
      organizationId: string;
      type: StatutoryType;
      config: Record<string, unknown>;
      effectiveFrom?: string;
      userId?: string | null;
    }) => StatutoryConfigService.saveConfig(organizationId, type, config, effectiveFrom, userId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'statutory', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

// ----------------------------------------------------
// Payroll Run Hooks
// ----------------------------------------------------

export function usePayrollRuns(organizationId?: string | null) {
  return useQuery<PayrollRun[]>({
    queryKey: ['payroll', 'runs', organizationId],
    queryFn: () => (organizationId ? PayrollRunService.getRuns(organizationId) : []),
    enabled: !!organizationId,
  });
}

export function usePayrollRunDetail(organizationId?: string | null, runId?: string | null) {
  return useQuery<{ run: PayrollRun; employees: PayrollRunEmployee[] } | null>({
    queryKey: ['payroll', 'run-detail', organizationId, runId],
    queryFn: () =>
      organizationId && runId ? PayrollRunService.getRunById(organizationId, runId) : null,
    enabled: !!organizationId && !!runId,
  });
}

export function usePayrollPreChecks(
  organizationId?: string | null,
  month?: number,
  year?: number
) {
  return useQuery<PrecheckReport | null>({
    queryKey: ['payroll', 'pre-checks', organizationId, month, year],
    queryFn: () =>
      organizationId && month && year
        ? PayrollRunService.getPrecheckBlockers(organizationId, month, year)
        : null,
    enabled: !!organizationId && !!month && !!year,
  });
}

export function useCalculateRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      organizationId,
      month,
      year,
      processedBy,
      runId,
      onProgress,
    }: {
      organizationId: string;
      month: number;
      year: number;
      processedBy?: string | null;
      runId?: string;
      onProgress?: (pct: number, msg: string) => void;
    }) => {
      const targetRunId =
        runId || (await PayrollRunService.createRun(organizationId, month, year, processedBy)).id;
      return PayrollRunService.calculateRun(organizationId, targetRunId, onProgress);
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'runs', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'run-detail', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'pre-checks', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useUpdateRunEmployeeOverrides() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      runId,
      runEmployeeId,
      overrides,
    }: {
      organizationId: string;
      runId: string;
      runEmployeeId: string;
      overrides: {
        paid_days: number;
        lop_days: number;
        present_days: number;
        overtime_hours: number;
        notes?: string | null;
      };
    }) =>
      PayrollRunService.updateRunEmployeeOverrides(
        organizationId,
        runId,
        runEmployeeId,
        overrides
      ),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'runs', vars.organizationId] });
      queryClient.invalidateQueries({
        queryKey: ['payroll', 'run-detail', vars.organizationId, vars.runId],
      });
    },
  });
}

export function useUpdateRunStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      runId,
      newStatus,
      userId,
      reason,
    }: {
      organizationId: string;
      runId: string;
      newStatus: PayrollRunStatus;
      userId?: string;
      reason?: string;
    }) => PayrollRunService.updateRunStatus(organizationId, runId, newStatus, userId, reason),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'runs', vars.organizationId] });
      queryClient.invalidateQueries({
        queryKey: ['payroll', 'run-detail', vars.organizationId, vars.runId],
      });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'loans', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'adjustments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useReopenPayrollRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      runId,
      adminUserId,
      reopenReason,
    }: {
      organizationId: string;
      runId: string;
      adminUserId: string;
      reopenReason: string;
    }) => PayrollRunService.reopenRun(organizationId, runId, adminUserId, reopenReason),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'runs', vars.organizationId] });
      queryClient.invalidateQueries({
        queryKey: ['payroll', 'run-detail', vars.organizationId, vars.runId],
      });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'loans', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'adjustments', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'audit-logs', vars.organizationId] });
    },
  });
}

export function useUpdateRunEmployeeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      runId,
      runEmployeeId,
      status,
      holdReason,
    }: {
      runId: string;
      runEmployeeId: string;
      status: RunEmployeeStatus;
      holdReason?: string | null;
    }) => PayrollRunService.updateRunEmployeeStatus(runId, runEmployeeId, status, holdReason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'run-detail'] });
    },
  });
}

export function useEmployeePayrollRuns(
  organizationId?: string | null,
  employeeId?: string | null
) {
  return useQuery<Array<PayrollRunEmployee & { run: PayrollRun }>>({
    queryKey: ['payroll', 'employee-runs', organizationId, employeeId],
    queryFn: () =>
      organizationId && employeeId
        ? PayrollRunService.getEmployeePayrollRuns(organizationId, employeeId)
        : [],
    enabled: !!organizationId && !!employeeId,
  });
}

export function usePayrollAuditLogs(organizationId?: string | null, limit = 50) {
  return useQuery<PayrollAuditLog[]>({
    queryKey: ['payroll', 'audit-logs', organizationId, limit],
    queryFn: () => (organizationId ? PayrollRunService.getAuditLogs(organizationId, limit) : []),
    enabled: !!organizationId,
  });
}

export function useMonthlyAttendancePreview(
  organizationId?: string | null,
  month?: number,
  year?: number
) {
  return useQuery<MonthlyAttendancePreviewRow[]>({
    queryKey: ['payroll', 'attendance-preview', organizationId, month, year],
    queryFn: () =>
      organizationId && month && year
        ? PayrollRunService.getMonthlyAttendancePreview(organizationId, month, year)
        : [],
    enabled: !!organizationId && !!month && !!year,
  });
}

// ----------------------------------------------------
// Payroll Adjustments Hooks
// ----------------------------------------------------

export function usePayrollAdjustments(
  organizationId?: string | null,
  month?: number,
  year?: number,
  employeeId?: string
) {
  return useQuery<PayrollAdjustment[]>({
    queryKey: ['payroll', 'adjustments', organizationId, month, year, employeeId],
    queryFn: () =>
      organizationId && month && year
        ? PayrollAdjustmentService.getAdjustments(organizationId, month, year, employeeId)
        : [],
    enabled: !!organizationId && !!month && !!year,
  });
}

export function useCreatePayrollAdjustment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      payload,
    }: {
      organizationId: string;
      payload: Omit<PayrollAdjustment, 'id' | 'organization_id' | 'created_at' | 'updated_at'>;
    }) => PayrollAdjustmentService.createAdjustment(organizationId, payload),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'adjustments', vars.organizationId] });
    },
  });
}

export function useDeletePayrollAdjustment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      adjustmentId,
    }: {
      organizationId: string;
      adjustmentId: string;
    }) => PayrollAdjustmentService.deleteAdjustment(organizationId, adjustmentId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'adjustments', vars.organizationId] });
    },
  });
}

// ----------------------------------------------------
// Employee Advance / Loan Hooks
// ----------------------------------------------------

export function useEmployeeLoans(organizationId?: string | null, employeeId?: string) {
  return useQuery<EmployeeLoan[]>({
    queryKey: ['payroll', 'loans', organizationId, employeeId],
    queryFn: () => (organizationId ? LoanService.getLoans(organizationId, employeeId) : []),
    enabled: !!organizationId,
  });
}

export function useLoanRepayments(loanId?: string | null) {
  return useQuery<EmployeeLoanRepayment[]>({
    queryKey: ['payroll', 'loan-repayments', loanId],
    queryFn: () => (loanId ? LoanService.getRepayments(loanId) : []),
    enabled: !!loanId,
  });
}

export function useCreateEmployeeLoan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      payload,
    }: {
      organizationId: string;
      payload: Partial<EmployeeLoan>;
    }) => LoanService.createLoan(organizationId, payload),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'loans', vars.organizationId] });
    },
  });
}

export function useUpdateEmployeeLoan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      loanId,
      updates,
    }: {
      organizationId: string;
      loanId: string;
      updates: Partial<EmployeeLoan>;
    }) => LoanService.updateLoan(organizationId, loanId, updates),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'loans', vars.organizationId] });
    },
  });
}

// ----------------------------------------------------
// Payslip Template & Payslip Detail Hooks
// ----------------------------------------------------

export function usePayslipTemplates(organizationId?: string | null) {
  return useQuery<PayslipTemplate[]>({
    queryKey: ['payroll', 'templates', organizationId],
    queryFn: () => (organizationId ? PayslipService.getTemplates(organizationId) : []),
    enabled: !!organizationId,
  });
}

export function useCreatePayslipTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      template,
    }: {
      organizationId: string;
      template: Omit<PayslipTemplate, 'id' | 'organization_id' | 'created_at' | 'updated_at'>;
    }) => PayslipService.createTemplate(organizationId, template),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'templates', vars.organizationId] });
    },
  });
}

export function useUpdatePayslipTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      organizationId,
      updates,
    }: {
      id: string;
      organizationId: string;
      updates: Partial<Omit<PayslipTemplate, 'id' | 'organization_id' | 'created_at' | 'updated_at'>>;
    }) => PayslipService.updateTemplate(id, organizationId, updates),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'templates', vars.organizationId] });
    },
  });
}

export function useDeletePayslipTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, organizationId }: { id: string; organizationId: string }) =>
      PayslipService.deleteTemplate(id, organizationId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'templates', vars.organizationId] });
    },
  });
}

export function usePayslipDetail(runEmployeeId?: string | null) {
  return useQuery({
    queryKey: ['payroll', 'payslip-detail', runEmployeeId],
    queryFn: () => (runEmployeeId ? PayslipService.getPayslipDetail(runEmployeeId) : null),
    enabled: !!runEmployeeId,
  });
}

export function useEmployeePayslipHistory(
  organizationId?: string | null,
  employeeId?: string | null
) {
  return useQuery({
    queryKey: ['payroll', 'my-payslips', organizationId, employeeId],
    queryFn: () =>
      organizationId && employeeId
        ? PayslipService.getEmployeePayslipHistory(employeeId, organizationId)
        : [],
    enabled: !!organizationId && !!employeeId,
  });
}
