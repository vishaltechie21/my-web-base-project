import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import Loader from '@shared/components/Loader'
import { Button, ConfirmDialog, CustomSelect, EmptyState, PageHeader } from '@shared/components/ui'
import { SessionContextApi } from '@core/auth/sessionContextService'
import { errorMessage } from '@shared/utils/formatters'
import {
  PRINT_DOCUMENTS,
  changedSettings,
  inheritedSettings,
  printDocument,
  resolvePrintFormat,
  type OrganizationPrintFormats,
  type PrintDocumentKey,
  type PrintSettings,
} from '@shared/print/printFormat'
import { currentPrintOrganizationId, printFormatsQuery, resetPrintFormat, savePrintFormat } from '@shared/print/printFormatApi'
import { printReceipt } from '@shared/print'
import PrintFormatForm from '../components/PrintFormatForm'
import PrintFormatPreview from '../components/PrintFormatPreview'
import { SAMPLE_RECEIPT } from '../components/sampleReceipt'

/** Administrator: how each organization's prints look. */
export default function PrintFormatsPage() {
  const queryClient = useQueryClient()
  const [chosenId, setChosenId] = useState(currentPrintOrganizationId)
  const [documentKey, setDocumentKey] = useState<PrintDocumentKey>('default')
  // Unsaved changes, kept per document so switching between them loses nothing.
  const [drafts, setDrafts] = useState<Record<string, PrintSettings>>({})
  const [resetOpen, setResetOpen] = useState(false)

  const organizations = useQuery({
    queryKey: ['organizations-summary'],
    queryFn: () => SessionContextApi.listOrganizationsSummary(),
  })
  const list = organizations.data ?? []
  const organizationId = list.some((entry) => entry.id === chosenId) ? chosenId : (list[0]?.id ?? '')

  const formats = useQuery({ ...printFormatsQuery(organizationId), enabled: Boolean(organizationId) })
  const data = formats.data

  const document = printDocument(documentKey)
  const draftKey = `${organizationId}:${documentKey}`
  const saved = useMemo(() => resolvePrintFormat(documentKey, data), [documentKey, data])
  const inherited = useMemo(() => inheritedSettings(documentKey, data), [documentKey, data])
  const draft = drafts[draftKey]
  const values: PrintSettings = draft ?? saved

  const clearDraft = () =>
    setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== draftKey)))
  const store = (message: string) => (result: OrganizationPrintFormats) => {
    queryClient.setQueryData(printFormatsQuery(organizationId).queryKey, result)
    clearDraft()
    setResetOpen(false)
    toast.success(message)
  }
  const onError = (err: unknown) => toast.error(errorMessage(err))

  const save = useMutation({
    mutationFn: () => savePrintFormat(organizationId, documentKey, changedSettings(values, inherited)),
    onSuccess: store(`${document.label} format saved`),
    onError,
  })
  const reset = useMutation({
    mutationFn: () => resetPrintFormat(organizationId, documentKey),
    onSuccess: store(`${document.label} is back to its standard format`),
    onError,
  })

  if (organizations.isLoading) return <Loader embedded label="Loading organizations..." />
  if (!organizationId) {
    return (
      <EmptyState
        icon="fa-building"
        title={organizations.isError ? 'Organizations could not be loaded' : 'No organizations yet'}
        description={organizations.isError ? errorMessage(organizations.error) : 'Create an organization first, then set how it prints.'}
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageHeader
        title="Print Formats"
        subtitle="How each organization's bills, prescriptions, payslips and reports look on paper"
        icon="fa-solid fa-print"
        actions={
          <>
            <Button variant="secondary" size="sm" icon="fa-solid fa-print" onClick={() => (document.isRoll ? void printReceipt({ ...saved, ...values }, SAMPLE_RECEIPT) : window.print())}>
              Print sample
            </Button>
            <Button variant="secondary" size="sm" icon="fa-solid fa-rotate-left" disabled={!data?.formats[documentKey]} onClick={() => setResetOpen(true)}>
              Reset
            </Button>
            <Button size="sm" icon="fa-solid fa-floppy-disk" disabled={!draft} loading={save.isPending} onClick={() => save.mutate()}>
              Save
            </Button>
          </>
        }
      />

      {data && !data.ready && (
        <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Formats cannot be saved until <strong>migrations_old/101_print_formats.sql</strong> has been run in Supabase. Prints use the standard format until then.
        </p>
      )}

      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <CustomSelect
          fullWidth
          searchable
          value={organizationId}
          options={list.map((entry) => ({ value: entry.id, label: entry.name || entry.email || entry.id }))}
          onChange={(value) => setChosenId(String(value))}
        />
        <CustomSelect
          fullWidth
          value={documentKey}
          options={PRINT_DOCUMENTS.map((entry) => ({
            value: entry.key,
            label: `${entry.key === 'default' ? '' : `${entry.group}: `}${entry.label}${data?.formats[entry.key] ? ' (changed)' : ''}`,
          }))}
          onChange={(value) => setDocumentKey(value as PrintDocumentKey)}
        />
      </div>

      {formats.isLoading ? (
        <Loader embedded label="Loading format..." />
      ) : formats.isError ? (
        <EmptyState
          icon="fa-triangle-exclamation"
          title="The format could not be loaded"
          description={errorMessage(formats.error)}
          actionLabel="Try again"
          onAction={() => void formats.refetch()}
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-2xs">
            <p className="mb-3 text-xs text-neutral-500">{document.description}</p>
            <PrintFormatForm
              key={draftKey}
              document={document}
              values={values}
              organizationLogo={data?.organization?.logoUrl ?? ''}
              onChange={(changes) => setDrafts((current) => ({ ...current, [draftKey]: { ...(current[draftKey] ?? values), ...changes } }))}
            />
          </div>
          <div className="lg:sticky lg:top-2">
            <PrintFormatPreview document={document} format={{ ...saved, ...values }} />
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={resetOpen}
        title={`Reset the ${document.label} format?`}
        message="Everything changed for this document goes back to the standard format. This cannot be undone."
        confirmLabel="Reset"
        variant="danger"
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  )
}
