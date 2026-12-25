import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

/**
 * React Query hooks for an entity, generated from its API client.
 *
 * HRMS already fetches through React Query in 94 places; CRM, Accounts and
 * Hospital had none, and hand-rolled `useState` + `useEffect` + `loading` +
 * `error` in every list page instead. That boilerplate is where the bugs live:
 * no request is cancelled when the inputs change, so a slow page-1 response
 * can land after page 2 and overwrite it, and nothing is cached, so moving
 * between two screens refetches everything.
 *
 * Rather than write a hook per entity — the payroll file that does this by
 * hand is 822 lines — this builds them from the API client, because every
 * hospital and accounts client already has the same five methods. A new entity
 * costs one line.
 */

/** The list envelope the API clients return. */
export interface PagedResult<T> {
  data: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

/**
 * What a client must provide.
 *
 * Reading is required; writing is not. Appointments and prescriptions have no
 * `remove` (they are cancelled, not deleted), so requiring one would have
 * forced a fake method or kept those two off this path entirely.
 */
export interface CrudApi<T, Q> {
  list: (query?: Q) => Promise<PagedResult<T>>
  getById: (id: string) => Promise<T>
  create?: (body: Partial<T>) => Promise<T>
  update?: (id: string, body: Partial<T>) => Promise<T>
  remove?: (id: string) => Promise<{ id: string }>
}

/**
 * Fail loudly when a page calls a mutation its API does not have.
 *
 * The factory runs at module scope, so this surfaces the first time the
 * mutation fires rather than corrupting anything.
 */
function requireMethod<F>(method: F | undefined, domain: string, name: string): F {
  if (!method) {
    throw new Error(`${domain}: this API has no "${name}" method`)
  }
  return method
}

/**
 * Options a caller may pass through to the list query.
 *
 * Deliberately plain rather than `Pick<UseQueryOptions, ...>`: that helper
 * carries React Query's own generics, which default to `unknown` here and then
 * refuse to unify with the typed query below.
 */
export interface ListOptions {
  enabled?: boolean
  staleTime?: number
  refetchOnMount?: boolean
}

export function createCrudHooks<T, Q>(domain: string, api: CrudApi<T, Q>) {
  /**
   * Query keys, hierarchical so a single `invalidateQueries({ queryKey:
   * keys.lists() })` after a write refreshes every filtered and paged variant
   * of the list without touching unrelated detail queries.
   */
  const keys = {
    all: [domain] as const,
    lists: () => [domain, 'list'] as const,
    list: (query?: Q) => [domain, 'list', query ?? {}] as const,
    details: () => [domain, 'detail'] as const,
    detail: (id: string) => [domain, 'detail', id] as const,
  }

  /**
   * A page of rows.
   *
   * `placeholderData: keepPreviousData` keeps the previous page on screen
   * while the next one loads, so paging and typing in a search box no longer
   * blink through an empty table.
   */
  function useList(query?: Q, options?: ListOptions) {
    return useQuery({
      queryKey: keys.list(query),
      queryFn: () => api.list(query),
      placeholderData: keepPreviousData,
      ...options,
    })
  }

  /** One record. Idle until an id exists, so it is safe on a "new" screen. */
  function useDetail(id?: string | null) {
    return useQuery({
      queryKey: keys.detail(id ?? ''),
      queryFn: () => api.getById(id as string),
      enabled: Boolean(id),
    })
  }

  function useCreate() {
    const client = useQueryClient()
    return useMutation({
      mutationFn: (body: Partial<T>) => requireMethod(api.create, domain, 'create')(body),
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: keys.lists() })
      },
    })
  }

  function useUpdate() {
    const client = useQueryClient()
    return useMutation({
      mutationFn: ({ id, body }: { id: string; body: Partial<T> }) =>
        requireMethod(api.update, domain, 'update')(id, body),
      onSuccess: (_result, variables) => {
        void client.invalidateQueries({ queryKey: keys.lists() })
        void client.invalidateQueries({ queryKey: keys.detail(variables.id) })
      },
    })
  }

  function useRemove() {
    const client = useQueryClient()
    return useMutation({
      mutationFn: (id: string) => requireMethod(api.remove, domain, 'remove')(id),
      onSuccess: (_result, id) => {
        void client.invalidateQueries({ queryKey: keys.lists() })
        // Drop the detail cache outright: refetching a deleted record would
        // only produce a 404.
        client.removeQueries({ queryKey: keys.detail(id) })
      },
    })
  }

  return { keys, useList, useDetail, useCreate, useUpdate, useRemove }
}
