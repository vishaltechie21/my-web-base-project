import { useCallback, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { hashKey, keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import { queryClient } from '@core/http/queryClient';
import { factoryApi } from '@shared/api/factoryApi';
import { useDebounce } from '@shared/hooks/useDebounce';
import { errorMessage } from '@shared/utils/errorMessage';
import type { DateRange } from '@shared/components/ui/DateRangeFilter';
import type { FactoryReports } from './billTypes';
import type { DocumentKindKey, FactoryDocument, FactoryField, FactoryPermission, FactoryQuery, FactorySetup, ItemKind, MasterKindKey } from './factoryTypes';

const SETUP_KEY = ['factory', 'setup'] as const;
/** How long a form waits for the server before the entry is kept on the phone. */
export const SAVE_TIMEOUT_MS = 20_000;
/** Work orders stay readable for a shift, also when the internet goes. */
const KEEP_WORK_ORDERS_MS = 12 * 60 * 60 * 1000;
/** Lists, papers and stock. One save can change all of them, so they refresh together. */
const DATA_KEY = ['factory', 'data'] as const;

/** Kinds, stores, suppliers and settings: asked for once, and kept until one of them changes. */
export const useSetupQuery = () =>
  useQuery({ queryKey: SETUP_KEY, queryFn: factoryApi.setup, staleTime: Infinity });

queryClient.setQueryDefaults([...DATA_KEY, 'work_order'], { gcTime: KEEP_WORK_ORDERS_MS });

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
  const wages = manage || hasPermission('manage_factory_wages');
  const dispatch = manage || hasPermission('manage_factory_dispatch');
  const may = (permission: FactoryPermission) =>
    ({ view: true, store, orders, produce, dispatch, wages, workers: orders || wages, buying: store || dispatch, selling: orders || dispatch, manage })[permission];
  return { store, manage, dispatch, may };
}

/** The built-in fields of a list or paper this person may see, and the factory's own. */
export function useKindFields(kind: MasterKindKey | DocumentKindKey): FactoryField[] {
  const { settings, masters, documents } = useFactorySetup();
  const { may } = useFactoryAccess();
  const { fields } = { ...masters, ...documents }[kind];
  const own = settings?.fields[kind];
  const hidden = fields.filter(({ permission }) => permission && !may(permission)).map(({ key }) => key).join();
  // The same list each time, so the columns made from it are not made again.
  return useMemo(() => [...fields.filter(({ key }) => !hidden.split(',').includes(key)), ...(own ?? [])], [fields, own, hidden]);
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

/** What lies in one store, by lot or by size. */
export const usePlaceStock = (placeId: string, kind: ItemKind, enabled: boolean) =>
  useQuery({
    queryKey: [...DATA_KEY, 'place', placeId, kind],
    queryFn: () => factoryApi.placeStock(placeId, kind),
    enabled: enabled && placeId !== '',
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

export const useOpenWages = (to: string) =>
  useQuery({
    queryKey: [...DATA_KEY, 'wages', to],
    queryFn: () => factoryApi.wages({ to: to || undefined }),
    placeholderData: keepPreviousData,
  });

const documentKey = (kind: DocumentKindKey, id: string) => [...DATA_KEY, kind, 'one', id] as const;

export const useDocument = (kind: DocumentKindKey, id: string | null) =>
  useQuery({
    queryKey: documentKey(kind, id ?? ''),
    queryFn: () => factoryApi.document(kind, id as string),
    enabled: id !== null,
  });

export const useLabelDetails = (kind: DocumentKindKey, id: string) =>
  useQuery({ queryKey: [...DATA_KEY, kind, 'labels', id], queryFn: () => factoryApi.labelDetails(kind, id) });

export const useBillPreview = (kind: DocumentKindKey, id: string, query: FactoryQuery, enabled: boolean) =>
  useQuery({
    queryKey: [...DATA_KEY, kind, 'bill', id, query],
    queryFn: () => factoryApi.previewBill(kind, id, query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useReport = <Name extends keyof FactoryReports>(name: Name, period: DateRange, enabled = true) =>
  useQuery({
    queryKey: [...DATA_KEY, 'report', name, period],
    queryFn: () => factoryApi.report(name, { ...period }),
    placeholderData: keepPreviousData,
    enabled,
  });

/** Saves, changes or cancels a paper. The answer is shown at once and the lists refresh behind it. */
export function useDocumentAction<Input = void>(kind: DocumentKindKey, action: (input: Input) => Promise<FactoryDocument>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    // Without internet it fails at once, instead of waiting on the screen.
    networkMode: 'always',
    onSuccess: (saved) => {
      const key = documentKey(kind, saved.id);
      client.setQueryData(key, saved);
      // Closing wages is noted in the settings, whose version must stay right for the next change there.
      if (kind === 'wage_sheet') void client.invalidateQueries({ queryKey: SETUP_KEY });
      // After the form has closed, so what only the form was showing is not loaded again.
      setTimeout(() => void client.invalidateQueries({ queryKey: DATA_KEY, predicate: ({ queryHash }) => queryHash !== hashKey(key) }));
    },
  });
}

/**
 * The open paper a form works on: the one it was opened from, or one chosen here.
 * `onChosen` fills the form each time, with nothing when the choice is taken back.
 */
export function useChosenPaper(kind: DocumentKindKey, source: FactoryDocument | null, onChosen: (paper: FactoryDocument | null) => void) {
  const [paper, setPaper] = useState(source);
  const [isLoading, setIsLoading] = useState(false);
  const client = useQueryClient();
  const { isOrder } = useFactorySetup().documents[kind];
  const open = useDocuments(kind, { status: isOrder ? 'open' : 'done', limit: 100 }, source === null);
  const listed = source ? [source] : (open.data?.data ?? []);

  const choose = async (id: string) => {
    setPaper(null);
    onChosen(null);
    if (!id) return;
    setIsLoading(true);
    try {
      const known = client.getQueryData<FactoryDocument>(documentKey(kind, id));
      const chosen = !navigator.onLine && known ? known : await factoryApi.document(kind, id);
      if (chosen !== known) client.setQueryData(documentKey(kind, id), chosen);
      setPaper(chosen);
      onChosen(chosen);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  /** For the select box, with what to show while nothing is chosen. */
  const options = (empty: string) => [
    ...(source ? [] : [{ value: '', label: open.data?.total === 0 ? (isOrder ? 'None are open' : 'There are none yet') : empty }]),
    ...listed.map(({ id, doc_no, party, data }) => ({ value: id, label: [doc_no, data.job_worker, isOrder ? null : party, data.articles].filter(Boolean).join(', ') })),
  ];
  return { paper, choose, options, isLoading, isFixed: source !== null };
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
