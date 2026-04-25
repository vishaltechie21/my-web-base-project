export const DEFAULT_ITEMS_PER_PAGE = 10
export const ITEMS_PER_PAGE_OPTIONS = [5, 10, 20, 50, 100] as const

export const parseItemsPerPageParam = (value: string | null): number => {
  const parsed = Number(value)
  return ITEMS_PER_PAGE_OPTIONS.includes(parsed as (typeof ITEMS_PER_PAGE_OPTIONS)[number])
    ? parsed
    : DEFAULT_ITEMS_PER_PAGE
}

export const getItemsPerPageFromSearchParams = (searchParams: URLSearchParams): number => {
  return parseItemsPerPageParam(searchParams.get('perPage'))
}

export const withItemsPerPageInSearchParams = (
  searchParams: URLSearchParams,
  itemsPerPage: number
): URLSearchParams => {
  const next = new URLSearchParams(searchParams)

  if (itemsPerPage === DEFAULT_ITEMS_PER_PAGE) {
    next.delete('perPage')
    return next
  }

  next.set('perPage', String(itemsPerPage))
  return next
}

export const DEFAULT_CALLS_PER_PAGE = 10
export const CALLS_PER_PAGE_OPTIONS = [10, 20, 50, 100] as const

export const parseCallsPerPageParam = (value: string | null): number => {
  const parsed = Number(value)
  return CALLS_PER_PAGE_OPTIONS.includes(parsed as (typeof CALLS_PER_PAGE_OPTIONS)[number])
    ? parsed
    : DEFAULT_CALLS_PER_PAGE
}

export const getCallsPerPageFromSearchParams = (searchParams: URLSearchParams): number => {
  return parseCallsPerPageParam(searchParams.get('perPage'))
}

export const withCallsPerPageInSearchParams = (
  searchParams: URLSearchParams,
  callsPerPage: number
): URLSearchParams => {
  const next = new URLSearchParams(searchParams)

  if (callsPerPage === DEFAULT_CALLS_PER_PAGE) {
    next.delete('perPage')
    return next
  }

  next.set('perPage', String(callsPerPage))
  return next
}
