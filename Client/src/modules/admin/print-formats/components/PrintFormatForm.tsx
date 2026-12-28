import { useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { Button, Checkbox, Form, FormField, FormFieldSpan, FormGrid, FormSection, Input, Select, Textarea } from '@shared/components/ui'
import { UploadService } from '@shared/api/uploadService'
import { errorMessage } from '@shared/utils/formatters'
import type { PrintDocument, PrintSettings } from '@shared/print/printFormat'

type KeysOf<T> = { [K in keyof PrintSettings]: PrintSettings[K] extends T ? K : never }[keyof PrintSettings]
type TextKey = 'name' | 'tagline' | 'phone' | 'email' | 'website' | 'taxId' | 'title' | 'signatureLabel' | 'upiId'

const MAX_LOGO_BYTES = 2 * 1024 * 1024

export default function PrintFormatForm({
  document,
  values,
  organizationLogo,
  onChange,
}: {
  document: PrintDocument
  values: PrintSettings
  organizationLogo: string
  onChange: (changes: Partial<PrintSettings>) => void
}) {
  const isLetterhead = document.key === 'default'
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const uploadLogo = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > MAX_LOGO_BYTES) {
      toast.error('Choose an image smaller than 2 MB')
      return
    }
    setUploading(true)
    try {
      onChange({ logoUrl: await UploadService.uploadFile(file, 'print_logos'), showLogo: true })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setUploading(false)
    }
  }

  const text = (key: TextKey, label: string, maxLength: number, placeholder?: string) => (
    <FormField label={label}>
      <Input
        value={values[key]}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange({ [key]: event.target.value })}
      />
    </FormField>
  )
  const number = (key: KeysOf<number>, label: string, min: number, max: number, unit: string) => (
    <FormField label={label}>
      <Input
        type="number"
        min={min}
        max={max}
        value={values[key]}
        trailing={unit}
        onChange={(event) => onChange({ [key]: Number(event.target.value) })}
        // Checked on leaving the box, so a number can be typed digit by digit.
        onBlur={() => onChange({ [key]: Math.min(max, Math.max(min, values[key])) })}
      />
    </FormField>
  )
  const flag = (key: KeysOf<boolean>, label: string) => (
    <Checkbox label={label} checked={values[key]} onChange={(event) => onChange({ [key]: event.target.checked })} />
  )

  return (
    <Form>
      {!isLetterhead && (
        <FormSection title="Document" icon="fa-solid fa-heading">
          {text('title', 'Title', 80, document.label)}
          {document.sections.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {document.sections.map((section) => (
                <Checkbox
                  key={section.id}
                  label={section.label}
                  checked={!values.hiddenSections.includes(section.id)}
                  onChange={(event) =>
                    onChange({
                      hiddenSections: event.target.checked
                        ? values.hiddenSections.filter((id) => id !== section.id)
                        : [...values.hiddenSections, section.id],
                    })
                  }
                />
              ))}
            </div>
          )}
        </FormSection>
      )}

      <FormSection title="Letterhead" icon="fa-solid fa-hospital">
        <FormGrid columns={2}>
          {text('name', 'Name', 120)}
          {text('tagline', 'Line under the name', 160, 'Multi-speciality hospital')}
          <FormFieldSpan>
            <FormField label="Address">
              <Textarea
                value={values.address}
                maxLength={300}
                onChange={(event) => onChange({ address: event.target.value })}
              />
            </FormField>
          </FormFieldSpan>
          {text('phone', 'Phone', 60)}
          {text('email', 'Email', 120)}
          {text('website', 'Website', 120)}
          {text('taxId', 'GSTIN / registration', 80, 'GSTIN 27ABCDE1234F1Z5')}
          {document.isRoll && text('upiId', 'UPI ID for payments', 80, 'hospital@upi')}
        </FormGrid>
        <div className="flex flex-wrap items-center gap-2">
          {values.logoUrl && (
            <img src={values.logoUrl} alt="Logo" className="h-9 max-w-24 rounded border border-neutral-200 object-contain p-0.5" />
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => {
              void uploadLogo(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          <Button variant="secondary" size="sm" icon="fa-solid fa-upload" loading={uploading} onClick={() => fileRef.current?.click()}>
            Upload logo
          </Button>
          {organizationLogo && values.logoUrl !== organizationLogo && (
            <Button variant="ghost" size="sm" onClick={() => onChange({ logoUrl: organizationLogo })}>
              Use organization image
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {flag('showLogo', 'Logo')}
          {flag('showName', 'Name')}
          {flag('showAddress', 'Address')}
          {flag('showContact', 'Phone, email, website')}
          {flag('showTaxId', 'GSTIN / registration')}
        </div>
      </FormSection>

      <FormSection title="Look and paper" icon="fa-solid fa-palette">
        <FormGrid columns={2}>
          {!document.isRoll && (
          <FormField label="Colour">
            <Input
              type="color"
              value={values.accentColor}
              className="cursor-pointer p-1"
              onChange={(event) => onChange({ accentColor: event.target.value })}
            />
          </FormField>
          )}
          {number('logoHeightMm', 'Logo height', 6, 50, 'mm')}
          {!document.fixedPaper && (
            <>
              {!document.isRoll && (
              <FormField label="Header">
                <Select
                  value={values.headerStyle}
                  options={[
                    { value: 'split', label: 'Logo left, title right' },
                    { value: 'centered', label: 'Centred' },
                    { value: 'blank', label: 'Blank, for pre-printed paper' },
                  ]}
                  onChange={(event) => onChange({ headerStyle: event.target.value as PrintSettings['headerStyle'] })}
                />
              </FormField>
              )}
              {!document.isRoll && values.headerStyle === 'blank' && number('headerSpaceMm', 'Space left at top', 0, 100, 'mm')}
              <FormField label="Paper">
                <Select
                  value={values.paper}
                  options={(document.isRoll ? ['80mm', '58mm'] : ['A4', 'A5', 'Letter', 'Legal']).map((value) => ({ value, label: value }))}
                  onChange={(event) => onChange({ paper: event.target.value as PrintSettings['paper'] })}
                />
              </FormField>
              {!document.isRoll && (
              <FormField label="Direction">
                <Select
                  value={values.orientation}
                  options={[
                    { value: 'portrait', label: 'Upright (portrait)' },
                    { value: 'landscape', label: 'Sideways (landscape)' },
                  ]}
                  onChange={(event) => onChange({ orientation: event.target.value as PrintSettings['orientation'] })}
                />
              </FormField>
              )}
              {number('marginMm', 'Margin', 0, 40, 'mm')}
              {number('fontSizePt', 'Text size', 7, 16, 'pt')}
              {!document.isRoll && (
              <FormField label="Lettering">
                <Select
                  value={values.font}
                  options={[
                    { value: 'sans', label: 'Modern' },
                    { value: 'serif', label: 'Classic (serif)' },
                  ]}
                  onChange={(event) => onChange({ font: event.target.value as PrintSettings['font'] })}
                />
              </FormField>
              )}
            </>
          )}
        </FormGrid>
      </FormSection>

      <FormSection title="Footer" icon="fa-solid fa-align-center">
        <FormField label="Footer text">
          <Textarea
            value={values.footerText}
            maxLength={500}
            onChange={(event) => onChange({ footerText: event.target.value })}
          />
        </FormField>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5">
          {flag('showPrintedOn', 'Date and time printed')}
          {!isLetterhead && !document.isRoll && flag('showSignature', 'Signature line')}
        </div>
        {!isLetterhead && values.showSignature && text('signatureLabel', 'Under the signature', 80)}
      </FormSection>
    </Form>
  )
}
