import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PayrollSettingsService } from '../../services/payroll/payrollSettingsService';
import { SalaryComponentService } from '../../services/payroll/salaryComponentService';
import { SalaryStructureService } from '../../services/payroll/salaryStructureService';
import {
  SalaryAssignmentService,
  type AssignSalaryPayload,
} from '../../services/payroll/salaryAssignmentService';
import { StatutoryConfigService } from '../../services/payroll/statutoryConfigService';
import { PayrollAdjustmentService } from '../../services/payroll/payrollAdjustmentService';
import { LoanService } from '../../services/payroll/loanService';
import { PayrollRunService } from '../../services/payroll/payrollRunService';
import { PayslipService } from '../../services/payroll/payslipService';
import type {
  PayrollSettings,
  SalaryComponent,
  SalaryStructure,
  EmployeeSalaryAssignment,
  StatutoryConfig,
  StatutoryType,
  PayrollAdjustment,
  EmployeeLoan,
  PayrollRun,
  PayrollRunStatus,
  RunEmployeeStatus,
  PayslipTemplate,
} from '../../types/payroll';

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
    }: {
      organizationId: string;
      updates: Partial<Omit<PayrollSettings, 'id' | 'organization_id' | 'created_at' | 'updated_at'>>;
    }) => PayrollSettingsService.updateSettings(organizationId, updates),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'settings', vars.organizationId] });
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
    queryFn: () => (structureId && organizationId ? SalaryStructureService.getStructureById(organizationId, structureId) : null),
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
      structure: {
        id?: string;
        name: string;
        description?: string | null;
        is_active?: boolean;
        components: Array<{
          component_id: string;
          sort_order: number;
          override_calc_type?: any;
          override_value?: number | null;
          override_formula?: string | null;
        }>;
      };
    }) => SalaryStructureService.saveStructure(organizationId, structure),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'structures', vars.organizationId] });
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
// Salary Assignment Hooks
// ----------------------------------------------------

export function useEmployeeAssignments(organizationId?: string | null, employeeId?: string) {
  return useQuery<EmployeeSalaryAssignment[]>({
    queryKey: ['payroll', 'assignments', organizationId, employeeId],
    queryFn: () => (organizationId ? SalaryAssignmentService.getAssignments(organizationId, employeeId) : []),
    enabled: !!organizationId,
  });
}

export function useActiveSalaryAssignment(organizationId?: string | null, employeeId?: string | null) {
  return useQuery<EmployeeSalaryAssignment | null>({
    queryKey: ['payroll', 'assignment', organizationId, employeeId],
    queryFn: () =>
      organizationId && employeeId ? SalaryAssignmentService.getActiveAssignment(organizationId, employeeId) : null,
    enabled: !!organizationId && !!employeeId,
  });
}

export function useAssignmentHistory(organizationId?: string | null, employeeId?: string | null) {
  return useQuery<EmployeeSalaryAssignment[]>({
    queryKey: ['payroll', 'assignment-history', organizationId, employeeId],
    queryFn: () =>
      organizationId && employeeId ? SalaryAssignmentService.getRevisionHistory(organizationId, employeeId) : [],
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
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignment', vars.organizationId, vars.payload.employee_id] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'assignment-history', vars.organizationId, vars.payload.employee_id] });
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
    },
  });
}

// ----------------------------------------------------
// Statutory Config Hooks
// ----------------------------------------------------

export function useStatutoryConfigs(organizationId?: string | null) {
  return useQuery<Record<StatutoryType, StatutoryConfig<any> | null>>({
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
    }: {
      organizationId: string;
      type: StatutoryType;
      config: Record<string, unknown>;
      effectiveFrom?: string;
    }) => StatutoryConfigService.saveConfig(organizationId, type, config, effectiveFrom),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'statutory', vars.organizationId] });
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
  return useQuery<{ run: PayrollRun; employees: any[] } | null>({
    queryKey: ['payroll', 'run-detail', organizationId, runId],
    queryFn: () => (organizationId && runId ? PayrollRunService.getRunById(organizationId, runId) : null),
    enabled: !!organizationId && !!runId,
  });
}

export function usePayrollPreChecks(organizationId?: string | null, month?: number, year?: number) {
  return useQuery({
    queryKey: ['payroll', 'pre-checks', organizationId, month, year],
    queryFn: () =>
      organizationId && month && year
        ? PayrollRunService.getPrecheckBlockers(organizationId, month, year)
        : null,
    enabled: !!organizationId && !!month && !!year,
  });
}

export function useCreateOrCalculateRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      organizationId,
      month,
      year,
      processedBy,
    }: {
      organizationId: string;
      month: number;
      year: number;
      processedBy?: string | null;
    }) => {
      const run = await PayrollRunService.createRun(organizationId, month, year, processedBy);
      await PayrollRunService.calculateRun(organizationId, run.id);
      return run;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'runs', vars.organizationId] });
    },
  });
}

export function useCalculateRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      runId,
      onProgress,
    }: {
      organizationId: string;
      runId: string;
      onProgress?: (pct: number, msg: string) => void;
    }) => PayrollRunService.calculateRun(organizationId, runId, onProgress),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'runs', vars.organizationId] });
      queryClient.invalidateQueries({ queryKey: ['payroll', 'run-detail', vars.organizationId, vars.runId] });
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
      queryClient.invalidateQueries({ queryKey: ['payroll', 'run-detail', vars.organizationId, vars.runId] });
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
      queryClient.invalidateQueries({ queryKey: ['payroll', 'run-detail', vars.organizationId, vars.runId] });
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
    mutationFn: ({ organizationId, adjustmentId }: { organizationId: string; adjustmentId: string }) =>
      PayrollAdjustmentService.deleteAdjustment(organizationId, adjustmentId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['payroll', 'adjustments', vars.organizationId] });
    },
  });
}

// ----------------------------------------------------
// Employee Loan Hooks
// ----------------------------------------------------

export function useEmployeeLoans(organizationId?: string | null, employeeId?: string) {
  return useQuery<EmployeeLoan[]>({
    queryKey: ['payroll', 'loans', organizationId, employeeId],
    queryFn: () => (organizationId ? LoanService.getLoans(organizationId, employeeId) : []),
    enabled: !!organizationId,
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

export function useEmployeePayslipHistory(organizationId?: string | null, employeeId?: string | null) {
  return useQuery({
    queryKey: ['payroll', 'my-payslips', organizationId, employeeId],
    queryFn: () =>
      organizationId && employeeId ? PayslipService.getEmployeePayslipHistory(employeeId, organizationId) : [],
    enabled: !!organizationId && !!employeeId,
  });
}
