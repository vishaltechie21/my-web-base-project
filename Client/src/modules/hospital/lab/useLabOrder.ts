import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabOrder } from '@hospital/types';

const orderKey = (id: string | undefined) => ['hms-lab-order', id];
export const WORKLIST_KEY = ['hms-lab-worklist'];

/** Puts what the server sent back on screen, without asking for it again. */
export function useKeepLabOrder() {
  const client = useQueryClient();
  return useCallback(
    (order: HmsLabOrder) => {
      client.setQueryData(orderKey(order.id), order);
      void client.invalidateQueries({ queryKey: WORKLIST_KEY });
    },
    [client],
  );
}

/** One order, shown at once when it was opened before and then refreshed. */
export function useLabOrder(id: string | undefined) {
  return useQuery({
    queryKey: orderKey(id),
    queryFn: () => hospitalLabApi.getOrder(id!),
    enabled: Boolean(id),
    staleTime: 15_000,
  });
}
