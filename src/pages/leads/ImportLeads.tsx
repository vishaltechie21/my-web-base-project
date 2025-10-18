import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import Swal from 'sweetalert2'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import LeadsPreviewTable from '../../components/LeadsPreviewTable'
import { sendBulkImportNotification } from '../../utils/notifications'
import { useProfile } from '../../hooks/useProfile'

type LeadsInsert = Database['public']['Tables']['leads']['Insert']

type ExcelRow = Record<string, unknown>

function parseBoolean(value: unknown): boolean | null {
  if (value === null || value === undefined) return null
  const s = String(value).trim().toLowerCase()
  if (s === 'true' || s === '1' || s === 'yes') return true
  if (s === 'false' || s === '0' || s === 'no') return false
  return null
}

function parseDob(value: unknown): string | null {
  if (!value) return null
  
  const s = String(value).trim()
  
  // Handle various date formats
  const patterns = [
    // dd/mm/yyyy
    /^(\d{2})\/(\d{2})\/(\d{4})$/,
    // dd-mm-yyyy
    /^(\d{2})-(\d{2})-(\d{4})$/,
    // mm/dd/yyyy
    /^(\d{2})\/(\d{2})\/(\d{4})$/,
    // yyyy-mm-dd
    /^(\d{4})-(\d{2})-(\d{2})$/
  ]
  
  for (const pattern of patterns) {
    const match = s.match(pattern)
    if (match) {
      let dd, mm, yyyy
      
      if (pattern.source.includes('\\d{4}-\\d{2}-\\d{2}')) {
        // yyyy-mm-dd format
        [, yyyy, mm, dd] = match
      } else {
        // dd/mm/yyyy or dd-mm-yyyy format
        [, dd, mm, yyyy] = match
      }
      
      // Validate the date components
      const day = parseInt(dd, 10)
      const month = parseInt(mm, 10)
      const year = parseInt(yyyy, 10)
      
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
        return `${year}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
      }
    }
  }
  
  // If no pattern matches, try to parse as a JavaScript Date
  try {
    const date = new Date(s)
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0] // Return only the date part
    }
  } catch (e) {
    // Ignore parsing errors
  }
  
  return null
}

function parseDateTime(value: unknown): string | null {
  if (!value) return null
  
  const s = String(value).trim()
  
  // Handle various date formats and clean up malformed strings
  let cleanedDate = s
  
  // Remove any extra characters and fix common Excel date issues
  cleanedDate = cleanedDate.replace(/[^\d\/\-\s:T]/g, '') // Keep only digits, slashes, dashes, spaces, colons, T
  
  // Handle specific malformed patterns like "10-12-12/10/2016 23:33:23T2016:23:33"
  // Extract just the first valid date-time part
  const firstDateTimeMatch = cleanedDate.match(/(\d{2}[-/]\d{2}[-/]\d{4}\s+\d{2}:\d{2}:\d{2})/)
  if (firstDateTimeMatch) {
    cleanedDate = firstDateTimeMatch[1]
  }
  
  // Try multiple date format patterns
  const patterns = [
    // dd/mm/yyyy HH:MM:SS
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // dd-mm-yyyy HH:MM:SS  
    /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // mm/dd/yyyy HH:MM:SS
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // yyyy-mm-dd HH:MM:SS
    /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/,
    // Handle malformed dates like "10-12-12/10/2016 23:33:23"
    /^(\d{2})-(\d{2})-(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/
  ]
  
  for (const pattern of patterns) {
    const match = cleanedDate.match(pattern)
    if (match) {
      let dd, mm, yyyy, HH, MM, SS
      
      if (pattern.source.includes('\\d{4}-\\d{2}-\\d{2}')) {
        // yyyy-mm-dd format
        [, yyyy, mm, dd, HH, MM, SS] = match
      } else if (pattern.source.includes('\\d{2}-\\d{2}-\\d{2}\\/\\d{2}\\/\\d{4}')) {
        // Handle malformed format: dd-mm-dd/mm/yyyy
        [, dd, mm, , , yyyy, HH, MM, SS] = match
      } else {
        // dd/mm/yyyy or dd-mm-yyyy format
        [, dd, mm, yyyy, HH, MM, SS] = match
      }
      
      // Validate the date components
      const day = parseInt(dd, 10)
      const month = parseInt(mm, 10)
      const year = parseInt(yyyy, 10)
      
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
        return `${year}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T${HH}:${MM}:${SS}`
      }
    }
  }
  
  // If no pattern matches, try to parse as a JavaScript Date
  try {
    const date = new Date(s)
    if (!isNaN(date.getTime())) {
      return date.toISOString().replace('Z', '')
    }
  } catch (e) {
    // Ignore parsing errors
  }
  
  return null
}

function mapExcelRowToDb(row: ExcelRow, organizationId?: string): LeadsInsert {
  return {
    id: String(row['Id'] ?? '').trim(),
    title: row['Title'] ? String(row['Title']) : null,
    first_name: row['First Name'] ? String(row['First Name']) : null,
    last_name: row['Last Name'] ? String(row['Last Name']) : null,
    full_name: row['Full Name'] ? String(row['Full Name']) : null,
    company: row['Company'] ? String(row['Company']) : null,
    street: row['Street'] ? String(row['Street']) : null,
    city: row['City'] ? String(row['City']) : null,
    state: row['State'] ? String(row['State']) : null,
    postal_code: row['Postal Code'] ? String(row['Postal Code']) : null,
    country: row['Country'] ? String(row['Country']) : null,
    fax: row['Fax'] ? String(row['Fax']) : null,
    phone: row['Phone'] ? String(row['Phone']) : null,
    activity_time: row['Activity Time'] ? parseDateTime(row['Activity Time']) : null,
    currency: row['Currency'] ? String(row['Currency']) : null,
    date_of_birth: row['Date Of Birth'] ? parseDob(row['Date Of Birth']) : null,
    email: row['EMail'] ? String(row['EMail']) : null,
    priority: row['Priority'] ? (String(row['Priority']) as Database['public']['Enums']['crm_lead_priority']) : null,
    private: parseBoolean(row['Private']),
    web_page: row['Web Page'] ? String(row['Web Page']) : null,
    email_opt_out: parseBoolean(row['Email Opt Out']),
    // Add required fields for the current database schema
    status: 'Not Contacted', // Default status
    organization_id: organizationId || null, // Link to organization
    lead_source: 'Excel Import', // Mark as imported from Excel
    created_at: new Date().toISOString(), // Explicit creation timestamp
  }
}

export default function ImportLeads() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [selectedCrm, setSelectedCrm] = useState('')
  const [previewData, setPreviewData] = useState<ExcelRow[] | null>(null)
  const [isImporting, setIsImporting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      setSelectedFile(file)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) {
      setSelectedFile(file)
    }
  }

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
  }

  const handleCrmChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedCrm(event.target.value)
  }

  const showSuccessPopup = (importedCount: number) => {
    Swal.fire({
      title: 'Import Successful!',
      html: `
        <div class="text-center">
          <div class="mb-4">
            <i class="fas fa-check-circle text-success text-6xl"></i>
          </div>
          <p class="text-lg text-neutral-700 mb-2">
            Successfully imported <strong class="text-primary">${importedCount}</strong> leads
          </p>
          <p class="text-sm text-neutral-500">
            Your leads have been added to the system and are ready for management.
          </p>
        </div>
      `,
      icon: 'success',
      confirmButtonText: 'View Leads',
      confirmButtonColor: '#2d65bc',
      showCancelButton: true,
      cancelButtonText: 'Import More',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'rounded-lg',
        confirmButton: 'px-6 py-2 rounded-md font-medium',
        cancelButton: 'px-6 py-2 rounded-md font-medium'
      },
      buttonsStyling: false,
      allowOutsideClick: false,
      allowEscapeKey: false
    }).then((result) => {
      if (result.isConfirmed) {
        // Navigate to leads page
        navigate('/leads')
      } else if (result.dismiss === Swal.DismissReason.cancel) {
        // Reset form for new import
        setSelectedFile(null)
        setPreviewData(null)
        setMessage(null)
        // Clear file input
        const fileInput = document.getElementById('file-input') as HTMLInputElement
        if (fileInput) fileInput.value = ''
      }
    })
  }

  const showErrorPopup = (errorMessage: string) => {
    Swal.fire({
      title: 'Import Failed',
      html: `
        <div class="text-center">
          <div class="mb-4">
            <i class="fas fa-exclamation-triangle text-error text-6xl"></i>
          </div>
          <p class="text-lg text-neutral-700 mb-2">
            Import could not be completed
          </p>
          <div class="bg-error-light border border-error rounded-md p-3 mb-4">
            <p class="text-sm text-error font-medium">
              ${errorMessage}
            </p>
          </div>
          <p class="text-sm text-neutral-500">
            Please check your file format and try again.
          </p>
        </div>
      `,
      icon: 'error',
      confirmButtonText: 'Try Again',
      confirmButtonColor: '#d3322f',
      showCancelButton: true,
      cancelButtonText: 'Cancel',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'rounded-lg',
        confirmButton: 'px-6 py-2 rounded-md font-medium',
        cancelButton: 'px-6 py-2 rounded-md font-medium'
      },
      buttonsStyling: false,
      allowOutsideClick: false,
      allowEscapeKey: false
    }).then((result) => {
      if (result.isConfirmed) {
        // Reset form for retry
        setSelectedFile(null)
        setPreviewData(null)
        setMessage(null)
        // Clear file input
        const fileInput = document.getElementById('file-input') as HTMLInputElement
        if (fileInput) fileInput.value = ''
      } else if (result.dismiss === Swal.DismissReason.cancel) {
        // Navigate back to leads page
        navigate('/leads')
      }
    })
  }

  const handleDownloadSample = () => {
    // Create sample data based on the Excel format shown in the image
    const sampleData = [
      {
        'Id': 'zcrm_9398239832938',
        'Title': 'Developer',
        'First Name': 'Matthew',
        'Last Name': 'Adamson',
        'Full Name': 'Matthew Adamson',
        'Company': 'Shoppers',
        'Street': 'Reed',
        'City': 'Macquarie',
        'State': 'Australia 2000 Sydney',
        'Postal Code': '324',
        'Country': 'Australia',
        'Fax': '2834',
        'Phone': '8239228855',
        'Activity Time': '12/10/2016 23:33:23',
        'Currency': 'AUD',
        'Date Of Birth': '12/06/1987',
        'EMail': 'matta@mail.com',
        'Priority': 'Normal',
        'Private': 'FALSE',
        'Web Page': 'www.matta.au',
        'Email Opt Out': '1'
      },
      {
        'Id': 'zcrm_9398239832939',
        'Title': 'Tester',
        'First Name': 'Kevin',
        'Last Name': 'Agent',
        'Full Name': 'Kevin Agent',
        'Company': 'Truman Mortgages',
        'Street': 'Melbourne Mint Street Collins',
        'City': 'Windsor',
        'State': 'Alexandria',
        'Postal Code': '232',
        'Country': 'Australia',
        'Fax': '8373',
        'Phone': '9859658978',
        'Activity Time': '13/10/2016 14:22:15',
        'Currency': 'INR',
        'Date Of Birth': '15/08/1990',  
        'EMail': 'agentk@mail.com',
        'Priority': 'High',
        'Private': 'TRUE',
        'Web Page': 'www.agentk.com',
        'Email Opt Out': '0'
      },
      {
        'Id': 'zcrm_9398239832940',
        'Title': 'Manager',
        'First Name': 'Rod',
        'Last Name': 'Alderton',
        'Full Name': 'Rod Alderton',
        'Company': 'Command APT',
        'Street': '2753 Richmond',
        'City': 'Windsor',
        'State': 'NSW Suite',
        'Postal Code': '434',
        'Country': 'Australia',
        'Fax': '3454',
        'Phone': '9585959598',
        'Activity Time': '14/10/2016 09:45:30',
        'Currency': 'USD',
        'Date Of Birth': '22/03/1985',
        'EMail': 'ralderton@mail.com',
        'Priority': 'Urgent',
        'Private': 'FALSE',
        'Web Page': 'http://www.ralderton.co',
        'Email Opt Out': '1'
      }
    ]

    // Create a new workbook and worksheet
    const workbook = XLSX.utils.book_new()
    const worksheet = XLSX.utils.json_to_sheet(sampleData)

    // Add the worksheet to the workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads')

    // Generate Excel file buffer
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })

    // Create and download the file
    const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', 'sample_leads_import.xlsx')
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const parseSelectedFile = async () => {
    if (!selectedFile) return []
    const buffer = await selectedFile.arrayBuffer()
    const workbook = XLSX.read(buffer)
    const sheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[sheetName]
    const json = XLSX.utils.sheet_to_json<ExcelRow>(worksheet, { defval: '' })
    setPreviewData(json)
    return json
  }

  const handleImport = async () => {
    setMessage(null)
    if (!selectedFile) {
      setMessage('Please select a file first.')
      return
    }
    
    setIsImporting(true)
    try {
      const rows = await parseSelectedFile()
      if (rows.length === 0) {
        setIsImporting(false)
        showErrorPopup('No rows found in the file. Please check your Excel file and try again.')
        return
      }
      
      // Get organization ID from profile
      const organizationId = profile?.role === 'organization' ? profile.id : profile?.organization_id || undefined
      
      const mapped: LeadsInsert[] = rows
        .map(row => mapExcelRowToDb(row, organizationId))
        .filter((r) => r.id && r.id.length > 0)

      if (mapped.length === 0) {
        setIsImporting(false)
        showErrorPopup('No valid records found to import. Please check your data format.')
        return
      }

      const { data: insertData, error } = await supabase
        .from('leads')
        .upsert(mapped, { onConflict: 'id' })
        .select()

      if (error) {
        setIsImporting(false)
        showErrorPopup(`Database error: ${error.message}`)
      } else {
        setIsImporting(false)
        
        // Send notification for bulk import
        if (profile && mapped.length > 0) {
          const organizationId = profile.role === 'organization' ? profile.id : profile.organization_id;
          if (organizationId) {
            await sendBulkImportNotification({
              organizationId,
              organizationName: profile.role === 'organization' ? profile.name : 'Organization',
              leadCount: mapped.length
            })
          }
        }
        
        // Show success popup
        showSuccessPopup(mapped.length)
      }
    } catch (e) {
      const err = e as Error
      setIsImporting(false)
      showErrorPopup(`Import failed: ${err.message}`)
    }
  }

  return (
    <div className="min-h-screen bg-theme p-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-3xl font-bold text-theme-primary">Import Leads</h1>
        <a 
          href="#" 
          className="flex items-center gap-2 text-theme-secondary hover:text-theme-primary transition-colors"
        >
          <i className="fa-solid fa-question-circle"></i>
          Help
        </a>
      </div>

      {/* Main Content */}
      <div className="flex flex-col lg:flex-row gap-8 max-w-6xl mx-auto">
        {/* From File Card */}
        <div className="flex-1 bg-theme-secondary border border-neutral-200 rounded-lg p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 border-2 border-success rounded flex items-center justify-center">
              <i className="fa-solid fa-file-lines text-success text-sm"></i>
            </div>
            <h2 className="text-xl font-semibold text-theme-primary">From File</h2>
          </div>

          {/* Drag and Drop Area */}
          <div 
            className="border-2 border-dashed border-neutral-300 rounded-lg p-8 text-center mb-4 hover:border-neutral-400 transition-colors cursor-pointer"
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onClick={() => document.getElementById('file-input')?.click()}
          >
            <p className="text-theme-secondary mb-4">Drag and drop your file here.</p>
            <div className="text-neutral-400 text-sm mb-4">- or -</div>
            <button className="bg-primary text-white px-6 py-2 rounded-md hover:bg-primary-dark transition-colors">
              Browse
            </button>
            <input
              id="file-input"
              type="file"
              accept=".xls,.xlsx,.vcf,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Selected File Display */
          }
          {selectedFile && (
            <div className="mb-4 p-3 bg-theme rounded-md">
              <p className="text-sm text-theme-secondary">
                Selected: <span className="font-medium">{selectedFile.name}</span>
              </p>
            </div>
          )}

          {previewData && previewData.length > 0 && (
            <LeadsPreviewTable data={previewData as unknown as any[]} maxRows={5} />
          )}

          {/* Sample File Downloads */}
          <div className="mb-6">
            <p className="text-theme-secondary mb-2">Download sample file</p>
            <div className="flex gap-4">
              <button 
                onClick={handleDownloadSample}
                className="text-primary hover:text-primary-dark transition-colors cursor-pointer"
              >
                XLSX
              </button>
            </div>
          </div>

          {/* Import Instructions */}
          <p className="text-sm text-theme-secondary">
            You can import up to 5000 records through an .xls, .xlsx, .vcf or .csv file. 
            To import more than 5000 records at a time, use a .csv file.
          </p>
        </div>

        {/* Divider */}
        <div className="flex items-center justify-center lg:flex-col">
          <div className="w-px h-32 bg-neutral-300 lg:w-32 lg:h-px"></div>
          <div className="mx-4 lg:my-4">
            <span className="text-neutral-400 font-medium">or</span>
          </div>
          <div className="w-px h-32 bg-neutral-300 lg:w-32 lg:h-px"></div>
        </div>

        {/* From other CRMs Card */}
        <div className="flex-1 bg-theme-secondary border border-neutral-200 rounded-lg p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 border-2 border-success rounded flex items-center justify-center">
              <i className="fa-solid fa-users text-success text-sm"></i>
            </div>
            <h2 className="text-xl font-semibold text-theme-primary">From other CRMs</h2>
          </div>

          {/* CRM Selection */}
          <div className="mb-6">
            <label className="block text-primary font-medium mb-3">
              Which CRM are you coming from?
            </label>
            <select
              value={selectedCrm}
              onChange={handleCrmChange}
              className="w-full p-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            >
              <option value="">Select a CRM</option>
              <option value="salesforce">Salesforce</option>
              <option value="hubspot">HubSpot</option>
              <option value="pipedrive">Pipedrive</option>
              <option value="zoho">Zoho CRM</option>
              <option value="microsoft-dynamics">Microsoft Dynamics</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Description */}
          <p className="text-sm text-theme-secondary">
            Choose a CRM from which you would like to import. Importing data from other CRMs is made easy. 
            It is just a click away.
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex justify-end gap-4 mt-8 max-w-6xl mx-auto">
        <button className="px-6 py-2 border border-neutral-300 text-theme-secondary rounded-md hover:bg-theme transition-colors">
          Cancel
        </button>
        <div className="flex items-center gap-4">
          <button 
            className="px-6 py-2 bg-neutral-600 text-white rounded-md hover:bg-neutral-700 transition-colors"
            onClick={async () => { await parseSelectedFile() }}
            disabled={!selectedFile}
          >
            Preview
          </button>
          <button 
            className="px-6 py-2 bg-primary text-white rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50 cursor-pointer"
            onClick={handleImport}
            disabled={!selectedFile || isImporting}
          >
            {isImporting ? 'Importing...' : 'Import'}
          </button>
        </div>
      </div>
    </div>
  )
}