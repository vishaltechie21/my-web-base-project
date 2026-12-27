import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { form16Api, type Form16Data, type Form16Employer } from '../api/form16Api';

const KEY = ['payroll', 'form16'] as const;

export const myForm16Query = queryOptions({ queryKey: [...KEY, 'mine'], queryFn: form16Api.mine });

export const form16RegisterQuery = (organizationId: string, year: number) =>
  queryOptions({
    queryKey: [...KEY, 'register', organizationId, year],
    queryFn: () => form16Api.register(organizationId, year),
    enabled: Boolean(organizationId),
  });

/** Always fresh: payroll or the employer details may have changed since. */
export const form16DetailQuery = (organizationId: string, employeeId: string, year: number) =>
  queryOptions({
    queryKey: [...KEY, 'detail', organizationId, employeeId, year],
    queryFn: () => form16Api.detail(organizationId, employeeId, year),
    staleTime: 0,
    gcTime: 0,
  });

export const form16EmployerQuery = (organizationId: string) =>
  queryOptions({
    queryKey: [...KEY, 'employer', organizationId],
    queryFn: () => form16Api.employer(organizationId),
  });

export function useForm16Mutations(organizationId: string, year: number) {
  const queryClient = useQueryClient();
  // Not the open form's own query: reloading it would replace the form before it can close.
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: KEY, predicate: ({ queryKey }) => queryKey[2] !== 'detail' });
  return {
    save: useMutation({
      mutationFn: (input: { employeeId: string; data: Form16Data; issue: boolean }) =>
        form16Api.save(organizationId, input.employeeId, year, input.data, input.issue),
      onSuccess: refresh,
    }),
    withdraw: useMutation({
      mutationFn: (employeeId: string) => form16Api.withdraw(organizationId, employeeId, year),
      onSuccess: refresh,
    }),
    saveEmployer: useMutation({
      mutationFn: (employer: Form16Employer) => form16Api.saveEmployer(organizationId, employer),
      onSuccess: refresh,
    }),
  };
}
