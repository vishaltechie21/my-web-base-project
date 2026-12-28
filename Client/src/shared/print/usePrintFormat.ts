import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { resolvePrintFormat, type PrintDocumentKey, type PrintFormat } from './printFormat'
import { currentPrintOrganizationId, printFormatsQuery } from './printFormatApi'

/** The format a document prints in for the signed-in user's organization. */
export function usePrintFormat(key: PrintDocumentKey): PrintFormat {
  const { data } = useQuery(printFormatsQuery(currentPrintOrganizationId()))
  return useMemo(() => resolvePrintFormat(key, data), [key, data])
}
