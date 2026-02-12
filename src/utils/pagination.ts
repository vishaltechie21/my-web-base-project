export const DEFAULT_ITEMS_PER_PAGE = 10
export const ITEMS_PER_PAGE_OPTIONS = [10, 20, 50, 100] as const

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
