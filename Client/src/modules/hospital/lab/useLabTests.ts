import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabTest } from '@hospital/types';

const TESTS_KEY = ['hms-lab-tests'];

export const isPackage = (test: Pick<HmsLabTest, 'package_test_ids'>) => (test.package_test_ids?.length ?? 0) > 0;

/** The lab's tests and packages, loaded once and shared by every screen that picks from them. */
export function useLabTests(enabled = true) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: TESTS_KEY, queryFn: hospitalLabApi.listTests, enabled });
  const tests = useMemo(() => query.data?.data ?? [], [query.data]);
  const byId = useMemo(() => new Map(tests.map((test) => [test.id, test])), [tests]);

  /** Why a test cannot be ordered now, or null. */
  const problemWith = (test: HmsLabTest): string | null => {
    const members = test.package_test_ids?.map((id) => byId.get(id)) ?? [];
    const waiting = [test, ...members].find((entry) => entry?.needs_review);
    if (waiting) return waiting === test ? 'Ranges not checked yet' : `${waiting.name} is not checked yet`;
    const stopped = [test, ...members].find((entry) => !entry?.is_active);
    return stopped === undefined && members.every(Boolean) ? null : `${stopped?.name ?? 'A test'} is not active`;
  };

  return {
    tests,
    byId,
    problemWith,
    isLoading: query.isLoading,
    error: query.error,
    /** Call after a test is added or changed. */
    refresh: () => client.invalidateQueries({ queryKey: TESTS_KEY }),
  };
}
