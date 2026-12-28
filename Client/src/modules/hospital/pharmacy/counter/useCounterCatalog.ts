import { useMemo } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsCounterItem } from '@hospital/types';
import { afterSale, type PricedCart } from './cart';

export const CATALOG_KEY = ['hms-counter-catalog'];

/** Call after stock or a medicine changes on another screen, so the counter does not sell from an old list. */
export function stockChanged(client: QueryClient) {
  void client.invalidateQueries({ queryKey: CATALOG_KEY });
  void client.invalidateQueries({ queryKey: ['hms-inventory-items'] });
}

/**
 * Every medicine with its batches, loaded once, so a scan is answered on this
 * device without waiting for the server.
 */
export function useCounterCatalog() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: CATALOG_KEY, queryFn: hospitalPharmacyApi.counterCatalog, refetchOnWindowFocus: true });
  const items = useMemo(() => query.data ?? [], [query.data]);
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  return {
    query,
    items,
    byId,
    applySale: (cart: PricedCart) =>
      client.setQueryData<HmsCounterItem[]>(CATALOG_KEY, (current) => current && afterSale(current, cart)),
    refresh: () => client.invalidateQueries({ queryKey: CATALOG_KEY }),
  };
}
