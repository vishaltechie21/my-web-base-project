import { useCallback, useState } from 'react';
import { hashKey, keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import { factoryApi } from '@shared/api/factoryApi';
import { useDebounce } from '@shared/hooks/useDebounce';
import type { DocumentKindKey, FactoryDocument, FactoryPermission, FactoryQuery, FactorySetup, MasterKindKey } from './factoryTypes';

const SETUP_KEY = ['factory', 'setup'] as const;
/** Lists, papers and stock. One save can change all of them, so they refresh together. */
const DATA_KEY = ['factory', 'data'] as const;

/** Kinds, stores, suppliers and settings: asked for once, and kept until one of them changes. */
export const useSetupQuery = () =>
  useQuery({ queryKey: SETUP_KEY, queryFn: factoryApi.setup, staleTime: Infinity });

/** The same, for screens inside `FactorySetupGate`, which waits until it is there. */
export function useFactorySetup(): FactorySetup {
  const { data } = useSetupQuery();
  if (!data) throw new Error('Factory setup is not loaded');
  return data;
}

export function useFactoryAccess() {
  const { hasPermission } = usePermissions();
  const manage = hasPermission('manage_factory');
  const store = manage || hasPermission('manage_factory_store');
  const orders = manage || hasPermission('manage_factory_orders');
  const produce = orders || hasPermission('manage_factory_production');
  const may = (permission: FactoryPermission) => ({ view: true, store, orders, produce, manage })[permission];
  return { store, manage, may };
}

/** Puts new settings, stores or suppliers in place without asking the server again. */
export function useSetupUpdate() {
  const client = useQueryClient();
  return useCallback(
    (change: (setup: FactorySetup) => FactorySetup) =>
      client.setQueryData<FactorySetup>(SETUP_KEY, (setup) => setup && change(setup)),
    [client],
  );
}

export function useRefreshFactory() {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries({ queryKey: DATA_KEY }), [client]);
}

/** Search box, filter and page of a list. Any change to what is searched goes back to page 1. */
export function useListState(initialFilter = '') {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(initialFilter);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const debounced = useDebounce(search, 300);
  const restart = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };
  return {
    search,
    filter,
    page,
    limit,
    setPage,
    setSearch: restart(setSearch),
    setFilter: restart(setFilter),
    setLimit: restart(setLimit),
    /** What to ask the server for. */
    query: { search: debounced.trim() || undefined, page, limit },
  };
}

export const useBoard = () => useQuery({ queryKey: [...DATA_KEY, 'board'], queryFn: factoryApi.board });

export const useStock = (query: FactoryQuery, enabled = true) =>
  useQuery({
    queryKey: [...DATA_KEY, 'stock', query],
    queryFn: () => factoryApi.stock(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useStockLedger = (id: string, page: number, limit: number) =>
  useQuery({
    queryKey: [...DATA_KEY, 'ledger', id, page],
    queryFn: () => factoryApi.stockLedger(id, { page, limit }),
    placeholderData: keepPreviousData,
  });

/** `enabled` is off while a form covers the list, so a list nobody sees is not loaded. */
export const useMasters = (kind: MasterKindKey, query: FactoryQuery, enabled = true) =>
  useQuery({
    queryKey: [...DATA_KEY, kind, query],
    queryFn: () => factoryApi.masters(kind, query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useDocuments = (kind: DocumentKindKey, query: FactoryQuery, enabled = true) =>
  useQuery({
    queryKey: [...DATA_KEY, kind, 'list', query],
    queryFn: () => factoryApi.documents(kind, query),
    placeholderData: keepPreviousData,
    enabled,
  });

const documentKey = (kind: DocumentKindKey, id: string) => [...DATA_KEY, kind, 'one', id] as const;

export const useDocument = (kind: DocumentKindKey, id: string | null) =>
  useQuery({
    queryKey: documentKey(kind, id ?? ''),
    queryFn: () => factoryApi.document(kind, id as string),
    enabled: id !== null,
  });

/** Saves, changes or cancels a paper. The answer is shown at once and the lists refresh behind it. */
export function useDocumentAction<Input>(kind: DocumentKindKey, action: (input: Input) => Promise<FactoryDocument>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (saved) => {
      const key = documentKey(kind, saved.id);
      client.setQueryData(key, saved);
      // After the form has closed, so what only the form was showing is not loaded again.
      setTimeout(() => void client.invalidateQueries({ queryKey: DATA_KEY, predicate: ({ queryHash }) => queryHash !== hashKey(key) }));
    },
  });
}

/** Every row of a list, for Excel. The server sends at most 100 at a time. */
export async function allRows<T>(load: (query: FactoryQuery) => Promise<{ data: T[]; total: number }>): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page += 1) {
    const { data, total } = await load({ page, limit: 100 });
    rows.push(...data);
    if (data.length === 0 || rows.length >= total) return rows;
  }
}
