export type SalaryComponentType = 'fixed' | 'percentage';

export interface SalaryComponent {
  name: string;
  amount: number;
  type: SalaryComponentType;
}

export type PayrollStatus = 'draft' | 'generated' | 'admin_approved' | 'org_approved' | 'paid';
