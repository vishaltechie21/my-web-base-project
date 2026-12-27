import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Editor from '@monaco-editor/react'
import * as XLSX from 'xlsx'
import Swal from 'sweetalert2'
import {
  DatabaseStudioService,
  type DatabaseStudioFilter,
} from '@admin/database-studio/api/databaseStudioService'

interface ColumnMetadata {
  column_name: string
  data_type: string
  column_default: string | null
  is_nullable: 'YES' | 'NO'
  constraint_type: 'PRIMARY KEY' | 'FOREIGN KEY' | 'UNIQUE' | null
}

interface TableSchema {
  estimated_count: number
  columns: ColumnMetadata[]
}

interface DbMetadata {
  tables: Array<{ table_name: string }>
  views: Array<{ view_name: string }>
  functions: Array<{ function_name: string; routine_definition: string | null }>
  enums: Array<{ enum_name: string; enum_values: string[] }>
  policies: Array<{ tablename: string; policyname: string; cmd: string; roles: string[]; qual: string | null; with_check: string | null }>
  extensions: Array<{ extname: string; extversion: string }>
}

const TEMPLATE_QUERIES = [
  {
    category: 'CRM & HRMS Info',
    title: 'Estimated Row Counts',
    sql: `SELECT \n  relname as table_name, \n  reltuples::bigint as estimated_rows \nFROM pg_class \nWHERE relnamespace = 'public'::regnamespace \n  AND relkind = 'r' \nORDER BY estimated_rows DESC;`,
  },
  {
    category: 'CRM & HRMS Info',
    title: 'Duplicate User Emails',
    sql: `SELECT email, COUNT(*)\nFROM public.profiles\nGROUP BY email\nHAVING COUNT(*) > 1;`,
  },
  {
    category: 'System Performance',
    title: 'Active Connections',
    sql: `SELECT pid, usename, state, query, query_start \nFROM pg_stat_activity \nWHERE state != 'idle';`,
  },
  {
    category: 'System Performance',
    title: 'Table Sizes (Total)',
    sql: `SELECT \n  table_name, \n  pg_size_pretty(pg_total_relation_size('public."' || table_name || '"')) as size\nFROM information_schema.tables\nWHERE table_schema = 'public'\nORDER BY pg_total_relation_size('public."' || table_name || '"') DESC;`,
  },
  {
    category: 'Database Maintenance',
    title: 'Unused Indexes',
    sql: `SELECT \n  relname as table_name,\n  indexrelname as index_name,\n  idx_scan as number_of_scans\nFROM pg_stat_user_indexes\nWHERE idx_scan = 0;\n`,
  },
  {
    category: 'Database Maintenance',
    title: 'Running Locks',
    sql: `SELECT \n  t.relname AS table_name, \n  l.mode AS lock_type, \n  l.granted, \n  a.query AS blocked_query\nFROM pg_locks l\nJOIN pg_class t ON l.relation = t.oid\nJOIN pg_stat_activity a ON l.pid = a.pid\nWHERE t.relnamespace = 'public'::regnamespace;`,
  },
]

export default function DatabaseStudio() {
  // Connection / Status
  const [connecting] = useState(false)
  const [metadata, setMetadata] = useState<DbMetadata>({
    tables: [],
    views: [],
    functions: [],
    enums: [],
    policies: [],
    extensions: [],
  })
  const [loadingMetadata, setLoadingMetadata] = useState(true)

  // Search & Navigation
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTable, setSelectedTable] = useState<string | null>(null)
  const [selectedView, setSelectedView] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'grid' | 'sql'>('grid')
  const [isReadOnly, setIsReadOnly] = useState(true)

  // Table Data / Schema Grid States
  const [tableSchema, setTableSchema] = useState<TableSchema>({ estimated_count: 0, columns: [] })
  const [tableData, setTableData] = useState<any[]>([])
  const [loadingData, setLoadingData] = useState(false)
  const [limit] = useState(100)
  const [offset, setOffset] = useState(0)
  const [sortColumn, setSortColumn] = useState<string | undefined>(undefined)
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC')
  const [filters, setFilters] = useState<DatabaseStudioFilter[]>([])
  const [colVisibility, setColVisibility] = useState<Record<string, boolean>>({})

  // Sidebar collapsibles
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    tables: false,
    views: true,
    functions: true,
    enums: true,
    policies: true,
    extensions: true,
  })

  // SQL Editor States
  const [sqlQuery, setSqlQuery] = useState('SELECT * FROM public.users LIMIT 10;\n')
  const [queryResult, setQueryResult] = useState<{ success: boolean; data?: any[]; rows_affected?: number; error?: string } | null>(null)
  const [executingQuery, setExecutingQuery] = useState(false)
  const [queryHistory, setQueryHistory] = useState<string[]>([])

  // JSON editor / Drawer Edit states
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false)
  const [editingRow, setEditingRow] = useState<any | null>(null) // null means Insert Row mode
  const [rowFormData, setRowFormData] = useState<Record<string, any>>({})
  const [jsonDrawerOpen, setJsonDrawerOpen] = useState(false)
  const [jsonTargetCol, setJsonTargetCol] = useState('')
  const [jsonRawContent, setJsonRawContent] = useState('')

  // Column Info side panel
  const [selectedColumnInfo, setSelectedColumnInfo] = useState<ColumnMetadata | null>(null)

  // Load initial schemas
  const fetchMetadata = useCallback(async (isRefresh = false) => {
    setLoadingMetadata(true)
    try {
      const data = await DatabaseStudioService.getMetadata()
      setMetadata(data)
      if (isRefresh) {
        Swal.fire({
          icon: 'success',
          title: 'Refreshed',
          text: 'Database schema metadata updated.',
          timer: 1500,
          showConfirmButton: false,
        })
      }
    } catch (err: any) {
      Swal.fire('Error', err.message || 'Failed to fetch database metadata', 'error')
    } finally {
      setLoadingMetadata(false)
    }
  }, [])

  useEffect(() => {
    fetchMetadata()
    // Load local SQL history
    const cachedHistory = localStorage.getItem('db_studio_sql_history')
    if (cachedHistory) {
      try {
        setQueryHistory(JSON.parse(cachedHistory))
      } catch (_) {}
    }
  }, [fetchMetadata])

  // Load table data and schemas
  const fetchTableDetails = useCallback(async (tableName: string) => {
    setLoadingData(true)
    try {
      const schema = await DatabaseStudioService.getTableSchema(tableName)
      setTableSchema(schema)
      
      // Initialize visibility for all columns
      const vis: Record<string, boolean> = {}
      schema.columns.forEach((c: ColumnMetadata) => {
        vis[c.column_name] = true
      })
      setColVisibility(vis)

      // Fetch table data
      const data = await DatabaseStudioService.getTableData(tableName, {
        limit,
        offset,
        sortColumn,
        sortOrder,
        filters,
      })
      setTableData(data)
    } catch (err: any) {
      Swal.fire('Error', err.message || 'Failed to load table details', 'error')
    } finally {
      setLoadingData(false)
    }
  }, [limit, offset, sortColumn, sortOrder, filters])

  useEffect(() => {
    if (selectedTable) {
      fetchTableDetails(selectedTable)
    }
  }, [selectedTable, fetchTableDetails])

  // Local Search filtering of DB Objects
  const filteredMetadata = useMemo(() => {
    const term = searchTerm.toLowerCase().trim()
    if (!term) return metadata

    return {
      tables: metadata.tables.filter((t) => t.table_name.toLowerCase().includes(term)),
      views: metadata.views.filter((v) => v.view_name.toLowerCase().includes(term)),
      functions: metadata.functions.filter((f) => f.function_name.toLowerCase().includes(term)),
      enums: metadata.enums.filter((e) => e.enum_name.toLowerCase().includes(term)),
      policies: metadata.policies.filter((p) => p.policyname.toLowerCase().includes(term) || p.tablename.toLowerCase().includes(term)),
      extensions: metadata.extensions.filter((ex) => ex.extname.toLowerCase().includes(term)),
    }
  }, [metadata, searchTerm])

  const toggleSection = (section: string) => {
    setCollapsedSections((prev) => ({ ...prev, [section]: !prev[section] }))
  }

  // Column sorting handlers
  const handleSort = (colName: string) => {
    if (sortColumn === colName) {
      setSortOrder((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'))
    } else {
      setSortColumn(colName)
      setSortOrder('ASC')
    }
    setOffset(0)
  }

  // Row selection & delete operations
  const handleDeleteRow = async (row: any) => {
    if (isReadOnly) {
      Swal.fire('Read-Only Mode', 'Please disable Read-Only mode to perform changes.', 'warning')
      return
    }

    const pkCol = tableSchema.columns.find((c) => c.constraint_type === 'PRIMARY KEY')?.column_name
    if (!pkCol) {
      Swal.fire('No Primary Key', 'Cannot delete rows from tables without a primary key constraint.', 'error')
      return
    }

    const result = await Swal.fire({
      title: 'Delete this row?',
      text: `You are about to delete record with ${pkCol} = "${row[pkCol]}"`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      confirmButtonText: 'Delete',
    })

    if (result.isConfirmed) {
      setLoadingData(true)
      try {
        const pkVal = typeof row[pkCol] === 'string' ? `'${row[pkCol].replace(/'/g, "''")}'` : row[pkCol]
        const query = `DELETE FROM public."${selectedTable}" WHERE "${pkCol}" = ${pkVal};`
        const res = await DatabaseStudioService.executeQuery(query)
        if (res.success === false) throw new Error(res.error)

        Swal.fire({
          icon: 'success',
          title: 'Deleted',
          text: 'Row deleted successfully.',
          timer: 1500,
          showConfirmButton: false,
        })
        fetchTableDetails(selectedTable!)
      } catch (err: any) {
        Swal.fire('Delete Failed', err.message || 'An error occurred', 'error')
        setLoadingData(false)
      }
    }
  }

  // Row insertion and editing logic
  const handleOpenEditDrawer = (row: any | null) => {
    if (isReadOnly) {
      Swal.fire('Read-Only Mode', 'Please disable Read-Only mode to perform changes.', 'warning')
      return
    }
    setEditingRow(row)
    if (row) {
      setRowFormData({ ...row })
    } else {
      // Setup default form keys
      const initialForm: Record<string, any> = {}
      tableSchema.columns.forEach((c) => {
        initialForm[c.column_name] = c.column_default ? '' : null
      })
      setRowFormData(initialForm)
    }
    setIsEditDrawerOpen(true)
  }

  const handleSaveRow = async () => {
    if (isReadOnly) return

    const pkCol = tableSchema.columns.find((c) => c.constraint_type === 'PRIMARY KEY')?.column_name
    setLoadingData(true)
    setIsEditDrawerOpen(false)

    try {
      let query = ''
      if (editingRow && pkCol) {
        // UPDATE
        const assignments: string[] = []
        Object.entries(rowFormData).forEach(([col, val]) => {
          if (col === pkCol) return
          const isColNullable = tableSchema.columns.find((c) => c.column_name === col)?.is_nullable === 'YES'
          if (val === null || val === '') {
            assignments.push(`"${col}" = ${isColNullable ? 'NULL' : "''"}`)
          } else if (typeof val === 'string') {
            assignments.push(`"${col}" = '${val.replace(/'/g, "''")}'`)
          } else if (typeof val === 'object') {
            assignments.push(`"${col}" = '${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`)
          } else {
            assignments.push(`"${col}" = ${val}`)
          }
        })

        const pkVal = typeof editingRow[pkCol] === 'string' ? `'${editingRow[pkCol].replace(/'/g, "''")}'` : editingRow[pkCol]
        query = `UPDATE public."${selectedTable}" SET ${assignments.join(', ')} WHERE "${pkCol}" = ${pkVal};`
      } else {
        // INSERT
        const cols: string[] = []
        const vals: string[] = []
        Object.entries(rowFormData).forEach(([col, val]) => {
          if (val === null || val === '') return // Let default values apply or insert null
          cols.push(`"${col}"`)
          if (typeof val === 'string') {
            vals.push(`'${val.replace(/'/g, "''")}'`)
          } else if (typeof val === 'object') {
            vals.push(`'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`)
          } else {
            vals.push(String(val))
          }
        })
        query = `INSERT INTO public."${selectedTable}" (${cols.join(', ')}) VALUES (${vals.join(', ')});`
      }

      const res = await DatabaseStudioService.executeQuery(query)
      if (res.success === false) throw new Error(res.error)

      Swal.fire({
        icon: 'success',
        title: 'Success',
        text: 'Record saved successfully.',
        timer: 1500,
        showConfirmButton: false,
      })
      fetchTableDetails(selectedTable!)
    } catch (err: any) {
      Swal.fire('Save Failed', err.message || 'An error occurred during save.', 'error')
      setLoadingData(false)
    }
  }

  // Filter builders
  const handleAddFilter = () => {
    if (tableSchema.columns.length === 0) return
    const defaultCol = tableSchema.columns[0].column_name
    setFilters((prev) => [...prev, { column: defaultCol, operator: 'contains', value: '' }])
  }

  const handleRemoveFilter = (index: number) => {
    setFilters((prev) => prev.filter((_, i) => i !== index))
  }

  const handleUpdateFilter = (index: number, key: keyof DatabaseStudioFilter, val: any) => {
    setFilters((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [key]: val } as DatabaseStudioFilter
      return next
    })
  }

  // SQL executions
  const handleRunSQL = async () => {
    if (!sqlQuery.trim()) return

    const queryUpper = sqlQuery.toUpperCase().trim()
    const isDestructive =
      queryUpper.includes('DELETE') ||
      queryUpper.includes('DROP') ||
      queryUpper.includes('ALTER') ||
      queryUpper.includes('TRUNCATE') ||
      queryUpper.includes('UPDATE')

    if (isDestructive && isReadOnly) {
      Swal.fire('Write Action Blocked', 'Please disable Read-Only mode to run destructive database queries.', 'warning')
      return
    }

    if (isDestructive) {
      const confirm = await Swal.fire({
        title: 'Run Destructive Query?',
        text: 'You are about to run a write/DDL query that changes structure or deletes data. Continue?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: 'var(--color-error)',
        confirmButtonText: 'Run Query',
      })
      if (!confirm.isConfirmed) return
    }

    setExecutingQuery(true)
    setQueryResult(null)
    try {
      const res = await DatabaseStudioService.executeQuery(sqlQuery)
      setQueryResult(res)
      
      // Update history list
      setQueryHistory((prev) => {
        const next = [sqlQuery, ...prev.filter((q) => q !== sqlQuery)].slice(0, 50)
        localStorage.setItem('db_studio_sql_history', JSON.stringify(next))
        return next
      })
    } catch (err: any) {
      setQueryResult({ success: false, error: err.message || 'Execution error' })
    } finally {
      setExecutingQuery(false)
    }
  }

  // Export CSV / Excel
  const handleExport = (format: 'csv' | 'xlsx' | 'json') => {
    if (tableData.length === 0) {
      Swal.fire('Empty dataset', 'There is no loaded data to export.', 'info')
      return
    }

    if (format === 'json') {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(tableData, null, 2))
      const downloadAnchor = document.createElement('a')
      downloadAnchor.setAttribute('href', dataStr)
      downloadAnchor.setAttribute('download', `${selectedTable || 'query_result'}.json`)
      document.body.appendChild(downloadAnchor)
      downloadAnchor.click()
      downloadAnchor.remove()
    } else {
      const worksheet = XLSX.utils.json_to_sheet(tableData)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Data')
      
      if (format === 'csv') {
        XLSX.writeFile(workbook, `${selectedTable || 'query_result'}.csv`, { bookType: 'csv' })
      } else {
        XLSX.writeFile(workbook, `${selectedTable || 'query_result'}.xlsx`)
      }
    }
  }

  // JSON cell editor
  const handleOpenJsonEditor = (col: string, content: any) => {
    setJsonTargetCol(col)
    setJsonRawContent(typeof content === 'object' ? JSON.stringify(content, null, 2) : String(content))
    setJsonDrawerOpen(true)
  }

  const handleSaveJsonContent = () => {
    try {
      const parsed = JSON.parse(jsonRawContent)
      setRowFormData((prev) => ({ ...prev, [jsonTargetCol]: parsed }))
      setJsonDrawerOpen(false)
    } catch (e) {
      Swal.fire('Format Error', 'Invalid JSON syntax. Please verify input.', 'error')
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-100px)] overflow-hidden bg-neutral-50 rounded-lg border border-neutral-200">
      
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between px-6 py-4 bg-white border-b border-neutral-200 gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
            <i className="fas fa-database text-lg"></i>
          </div>
          <div>
            <h1 className="text-xl font-bold text-neutral-800 tracking-tight">Database Studio</h1>
            <p className="text-xs text-neutral-500 font-medium">Studio management and raw queries sandbox</p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-3">
          {/* Read Only Toggle */}
          <label className="flex items-center gap-2 px-3 py-1.5 bg-neutral-100 rounded-lg cursor-pointer border border-neutral-200 text-xs font-semibold text-neutral-700 select-none">
            <input
              type="checkbox"
              checked={isReadOnly}
              onChange={() => setIsReadOnly(!isReadOnly)}
              className="accent-primary"
            />
            {isReadOnly ? 'Read Only 🔒' : 'Editable ⚠️'}
          </label>

          {/* Connection Status Badge */}
          <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-100 rounded-lg text-xs font-bold text-emerald-700">
            <span className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse"></span>
            Connected
          </div>

          <button
            onClick={() => fetchMetadata(true)}
            className="flex items-center gap-2 px-3 py-1.5 border border-neutral-300 rounded-lg text-xs font-semibold text-neutral-600 hover:bg-neutral-50 transition-colors"
            disabled={loadingMetadata}
          >
            <i className={`fas fa-sync ${loadingMetadata ? 'animate-spin' : ''}`}></i>
            Refresh
          </button>
        </div>
      </div>

      {/* Main Studio Body (Split Sidebar & Content Grid) */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* Left Explorer Sidebar */}
        <div className="w-72 bg-white border-r border-neutral-200 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-neutral-100">
            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search database schema..."
                className="w-full pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs outline-none focus:border-primary transition-colors"
              />
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs"></i>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 select-none">
            {loadingMetadata ? (
              <div className="flex flex-col items-center justify-center py-10 space-y-3">
                <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full"></div>
                <span className="text-xs text-neutral-400 font-medium">Querying schema...</span>
              </div>
            ) : (
              <>
                {/* Tables Group */}
                <div>
                  <button
                    onClick={() => toggleSection('tables')}
                    className="flex items-center justify-between w-full text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-800 py-1"
                  >
                    <span>Tables ({filteredMetadata.tables.length})</span>
                    <i className={`fas ${collapsedSections.tables ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px]`}></i>
                  </button>
                  {!collapsedSections.tables && (
                    <div className="mt-1.5 space-y-0.5">
                      {filteredMetadata.tables.map((t) => (
                        <button
                          key={t.table_name}
                          onClick={() => {
                            setSelectedTable(t.table_name)
                            setSelectedView(null)
                            setActiveTab('grid')
                          }}
                          className={`flex items-center gap-2 w-full text-left px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                            selectedTable === t.table_name
                              ? 'bg-primary/10 text-primary-700'
                              : 'text-neutral-600 hover:bg-neutral-50'
                          }`}
                        >
                          <i className="fas fa-table text-[10px] text-neutral-400"></i>
                          <span className="truncate">{t.table_name}</span>
                        </button>
                      ))}
                      {filteredMetadata.tables.length === 0 && (
                        <div className="text-[10px] text-neutral-400 italic pl-3">No tables found</div>
                      )}
                    </div>
                  )}
                </div>

                {/* Views Group */}
                <div>
                  <button
                    onClick={() => toggleSection('views')}
                    className="flex items-center justify-between w-full text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-800 py-1"
                  >
                    <span>Views ({filteredMetadata.views.length})</span>
                    <i className={`fas ${collapsedSections.views ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px]`}></i>
                  </button>
                  {!collapsedSections.views && (
                    <div className="mt-1.5 space-y-0.5">
                      {filteredMetadata.views.map((v) => (
                        <button
                          key={v.view_name}
                          onClick={() => {
                            setSelectedTable(null)
                            setSelectedView(v.view_name)
                            setActiveTab('grid')
                          }}
                          className={`flex items-center gap-2 w-full text-left px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                            selectedView === v.view_name
                              ? 'bg-primary/10 text-primary-700'
                              : 'text-neutral-600 hover:bg-neutral-50'
                          }`}
                        >
                          <i className="fas fa-eye text-[10px] text-neutral-400"></i>
                          <span className="truncate">{v.view_name}</span>
                        </button>
                      ))}
                      {filteredMetadata.views.length === 0 && (
                        <div className="text-[10px] text-neutral-400 italic pl-3">No views found</div>
                      )}
                    </div>
                  )}
                </div>

                {/* Functions */}
                <div>
                  <button
                    onClick={() => toggleSection('functions')}
                    className="flex items-center justify-between w-full text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-800 py-1"
                  >
                    <span>Functions ({filteredMetadata.functions.length})</span>
                    <i className={`fas ${collapsedSections.functions ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px]`}></i>
                  </button>
                  {!collapsedSections.functions && (
                    <div className="mt-1.5 space-y-0.5">
                      {filteredMetadata.functions.map((f) => (
                        <div
                          key={f.function_name}
                          onClick={() => {
                            setSqlQuery(f.routine_definition || `SELECT * FROM public.exec_sql('...');`)
                            setActiveTab('sql')
                          }}
                          className="flex items-center gap-2 w-full text-left px-3 py-1.5 rounded-md text-xs text-neutral-600 hover:bg-neutral-50 cursor-pointer transition-colors"
                        >
                          <i className="fas fa-code text-[10px] text-amber-500"></i>
                          <span className="truncate font-mono">{f.function_name}()</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Enums */}
                <div>
                  <button
                    onClick={() => toggleSection('enums')}
                    className="flex items-center justify-between w-full text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-800 py-1"
                  >
                    <span>Enums ({filteredMetadata.enums.length})</span>
                    <i className={`fas ${collapsedSections.enums ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px]`}></i>
                  </button>
                  {!collapsedSections.enums && (
                    <div className="mt-1.5 space-y-0.5 pl-2">
                      {filteredMetadata.enums.map((e) => (
                        <div key={e.enum_name} className="px-3 py-1.5 border-l-2 border-neutral-200">
                          <div className="text-xs font-bold text-neutral-700">{e.enum_name}</div>
                          <div className="text-[10px] text-neutral-400 font-mono mt-0.5">
                            {e.enum_values.join(' | ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Policies */}
                <div>
                  <button
                    onClick={() => toggleSection('policies')}
                    className="flex items-center justify-between w-full text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-800 py-1"
                  >
                    <span>Policies ({filteredMetadata.policies.length})</span>
                    <i className={`fas ${collapsedSections.policies ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px]`}></i>
                  </button>
                  {!collapsedSections.policies && (
                    <div className="mt-1.5 space-y-1">
                      {filteredMetadata.policies.map((p) => (
                        <div key={p.policyname} className="p-2 bg-neutral-50 border border-neutral-100 rounded-md text-[10px]">
                          <div className="font-bold text-neutral-700">{p.policyname}</div>
                          <div className="text-neutral-400">table: {p.tablename}</div>
                          <div className="font-mono text-neutral-500 mt-1">cmd: {p.cmd}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Extensions */}
                <div>
                  <button
                    onClick={() => toggleSection('extensions')}
                    className="flex items-center justify-between w-full text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-800 py-1"
                  >
                    <span>Extensions ({filteredMetadata.extensions.length})</span>
                    <i className={`fas ${collapsedSections.extensions ? 'fa-chevron-right' : 'fa-chevron-down'} text-[10px]`}></i>
                  </button>
                  {!collapsedSections.extensions && (
                    <div className="mt-1.5 space-y-0.5">
                      {filteredMetadata.extensions.map((ex) => (
                        <div key={ex.extname} className="flex justify-between items-center px-3 py-1 text-xs text-neutral-600">
                          <span>{ex.extname}</span>
                          <span className="text-[10px] text-neutral-400 font-mono">v{ex.extversion}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Content Panels */}
        <div className="flex-1 flex flex-col overflow-hidden">
          
          {/* Tab Selection Row */}
          <div className="flex items-center justify-between bg-white border-b border-neutral-200 px-6">
            <div className="flex gap-4">
              <button
                onClick={() => setActiveTab('grid')}
                className={`py-3.5 text-sm font-bold border-b-2 transition-colors ${
                  activeTab === 'grid'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                Table Data Grid
              </button>
              <button
                onClick={() => setActiveTab('sql')}
                className={`py-3.5 text-sm font-bold border-b-2 transition-colors ${
                  activeTab === 'sql'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                SQL Query Editor
              </button>
            </div>

            {/* Selection indicators */}
            <div className="text-xs text-neutral-400 font-semibold font-mono">
              {selectedTable && `Table: public."${selectedTable}"`}
              {selectedView && `View: public."${selectedView}"`}
              {!selectedTable && !selectedView && activeTab === 'grid' && 'Select a table on the left'}
            </div>
          </div>

          {/* Core Panel Content */}
          <div className="flex-1 overflow-hidden relative">
            
            {/* GRID VIEW */}
            {activeTab === 'grid' && (
              <div className="h-full flex flex-col overflow-hidden">
                {!selectedTable && !selectedView ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white">
                    <div className="p-4 bg-neutral-50 text-neutral-400 rounded-full mb-3">
                      <i className="fas fa-table-list text-3xl"></i>
                    </div>
                    <h3 className="text-sm font-bold text-neutral-800">No Database Object Selected</h3>
                    <p className="text-xs text-neutral-400 mt-1 max-w-sm">
                      Select a table or database view from the sidebar to inspect schema metadata and execute queries.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 flex overflow-hidden">
                    {/* Primary Grid Layout */}
                    <div className="flex-1 flex flex-col overflow-hidden">
                      {/* Grid toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white border-b border-neutral-100">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleOpenEditDrawer(null)}
                            disabled={isReadOnly || !selectedTable}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary-hover disabled:opacity-50 transition-colors"
                          >
                            <i className="fas fa-plus"></i>
                            Insert Row
                          </button>

                          <div className="h-5 w-[1px] bg-neutral-200"></div>

                          {/* Export Selector */}
                          <div className="flex items-center border border-neutral-200 rounded-lg overflow-hidden bg-white">
                            <button
                              onClick={() => handleExport('csv')}
                              className="px-2.5 py-1.5 text-xs font-bold text-neutral-600 hover:bg-neutral-50 border-r border-neutral-200"
                            >
                              CSV
                            </button>
                            <button
                              onClick={() => handleExport('xlsx')}
                              className="px-2.5 py-1.5 text-xs font-bold text-neutral-600 hover:bg-neutral-50 border-r border-neutral-200"
                            >
                              Excel
                            </button>
                            <button
                              onClick={() => handleExport('json')}
                              className="px-2.5 py-1.5 text-xs font-bold text-neutral-600 hover:bg-neutral-50"
                            >
                              JSON
                            </button>
                          </div>
                        </div>

                        {/* Estimated row badge */}
                        <div className="flex items-center gap-2">
                          <div className="px-2.5 py-1 bg-neutral-100 rounded text-neutral-500 font-mono text-[10px] font-bold">
                            Estimate: {tableSchema.estimated_count.toLocaleString()} rows
                          </div>
                          <button
                            onClick={() => fetchTableDetails(selectedTable || selectedView!)}
                            className="p-1.5 border border-neutral-200 rounded hover:bg-neutral-50 text-neutral-500"
                          >
                            <i className="fas fa-arrows-rotate text-xs"></i>
                          </button>
                        </div>
                      </div>

                      {/* Filters Sub-Toolbar */}
                      <div className="px-4 py-2 bg-neutral-50 border-b border-neutral-200 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                            Active Query Filters ({filters.length})
                          </span>
                          <button
                            onClick={handleAddFilter}
                            className="text-[10px] font-bold text-primary hover:underline"
                          >
                            + Add Filter
                          </button>
                        </div>
                        {filters.map((f, idx) => (
                          <div key={idx} className="flex items-center gap-2 py-1">
                            <select
                              value={f.column}
                              onChange={(e) => handleUpdateFilter(idx, 'column', e.target.value)}
                              className="px-2 py-1 bg-white border border-neutral-200 rounded text-xs"
                            >
                              {tableSchema.columns.map((c) => (
                                <option key={c.column_name} value={c.column_name}>
                                  {c.column_name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={f.operator}
                              onChange={(e) => handleUpdateFilter(idx, 'operator', e.target.value)}
                              className="px-2 py-1 bg-white border border-neutral-200 rounded text-xs"
                            >
                              <option value="contains">contains</option>
                              <option value="eq">equals</option>
                              <option value="neq">not equals</option>
                              <option value="gt">&gt; greater than</option>
                              <option value="lt">&lt; less than</option>
                              <option value="is_null">is null</option>
                              <option value="is_not_null">is not null</option>
                            </select>
                            {!['is_null', 'is_not_null'].includes(f.operator) && (
                              <input
                                type="text"
                                value={f.value}
                                onChange={(e) => handleUpdateFilter(idx, 'value', e.target.value)}
                                placeholder="Filter value..."
                                className="px-2 py-1 bg-white border border-neutral-200 rounded text-xs flex-1 max-w-[200px]"
                              />
                            )}
                            <button
                              onClick={() => handleRemoveFilter(idx)}
                              className="p-1 hover:text-red-500 text-neutral-400"
                            >
                              <i className="fas fa-trash-can text-xs"></i>
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Data table representation */}
                      <div className="flex-1 overflow-auto bg-white relative">
                        {loadingData ? (
                          <div className="absolute inset-0 bg-white/70 flex items-center justify-center z-10">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent"></div>
                          </div>
                        ) : null}

                        <table className="w-full border-collapse text-left text-xs text-neutral-600">
                          <thead className="bg-neutral-50 sticky top-0 border-b border-neutral-200 z-10">
                            <tr>
                              <th className="px-4 py-2.5 font-bold text-neutral-700 w-16">Actions</th>
                              {tableSchema.columns
                                .filter((c) => colVisibility[c.column_name] !== false)
                                .map((col) => (
                                  <th
                                    key={col.column_name}
                                    onClick={() => handleSort(col.column_name)}
                                    className="px-4 py-2.5 font-bold text-neutral-700 cursor-pointer hover:bg-neutral-100 select-none"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span>{col.column_name}</span>
                                      {sortColumn === col.column_name ? (
                                        <i className={`fas ${sortOrder === 'ASC' ? 'fa-arrow-up' : 'fa-arrow-down'} text-[10px] text-primary`}></i>
                                      ) : null}
                                      {col.constraint_type === 'PRIMARY KEY' && (
                                        <i className="fas fa-key text-[10px] text-amber-500" title="Primary Key"></i>
                                      )}
                                    </div>
                                  </th>
                                ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100">
                            {tableData.map((row, rowIdx) => (
                              <tr
                                key={rowIdx}
                                className="hover:bg-neutral-50/70 transition-colors"
                              >
                                <td className="px-4 py-2 flex items-center gap-1">
                                  <button
                                    onClick={() => handleOpenEditDrawer(row)}
                                    className="p-1 text-neutral-400 hover:text-primary"
                                    title="Edit Row"
                                    disabled={isReadOnly}
                                  >
                                    <i className="fas fa-pen-to-square"></i>
                                  </button>
                                  <button
                                    onClick={() => handleDeleteRow(row)}
                                    className="p-1 text-neutral-400 hover:text-red-500"
                                    title="Delete Row"
                                    disabled={isReadOnly}
                                  >
                                    <i className="fas fa-trash-can"></i>
                                  </button>
                                </td>
                                {tableSchema.columns
                                  .filter((c) => colVisibility[c.column_name] !== false)
                                  .map((col) => {
                                    const cellVal = row[col.column_name]
                                    const displayVal =
                                      cellVal === null
                                        ? 'NULL'
                                        : typeof cellVal === 'object'
                                          ? JSON.stringify(cellVal)
                                          : String(cellVal)
                                    return (
                                      <td
                                        key={col.column_name}
                                        onDoubleClick={() => {
                                          if (typeof cellVal === 'object') {
                                            handleOpenJsonEditor(col.column_name, cellVal)
                                          } else {
                                            handleOpenEditDrawer(row)
                                          }
                                        }}
                                        className={`px-4 py-2.5 font-mono truncate max-w-xs cursor-pointer ${
                                          cellVal === null ? 'text-neutral-300 italic' : 'text-neutral-700'
                                        }`}
                                      >
                                        {displayVal}
                                      </td>
                                    )
                                  })}
                              </tr>
                            ))}
                            {tableData.length === 0 && (
                              <tr>
                                <td
                                  colSpan={tableSchema.columns.length + 1}
                                  className="px-6 py-12 text-center text-neutral-400 italic bg-white"
                                >
                                  No rows loaded. Try editing filters or refresh.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Pagination Footer */}
                      <div className="flex items-center justify-between px-6 py-3 bg-white border-t border-neutral-200">
                        <span className="text-xs text-neutral-500 font-semibold">
                          Showing rows {offset + 1} - {offset + tableData.length}
                        </span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
                            disabled={offset === 0}
                            className="px-3 py-1.5 border border-neutral-300 rounded-lg text-xs font-semibold text-neutral-600 hover:bg-neutral-50 disabled:opacity-40"
                          >
                            Previous
                          </button>
                          <button
                            onClick={() => setOffset((prev) => prev + limit)}
                            disabled={tableData.length < limit}
                            className="px-3 py-1.5 border border-neutral-300 rounded-lg text-xs font-semibold text-neutral-600 hover:bg-neutral-50 disabled:opacity-40"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Column Details Side Panel */}
                    <div className="w-64 border-l border-neutral-200 bg-white overflow-y-auto p-4 select-none">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">Columns schema</h4>
                      <div className="space-y-2">
                        {tableSchema.columns.map((c) => (
                          <div
                            key={c.column_name}
                            onClick={() => setSelectedColumnInfo(c)}
                            className={`p-2 border rounded-md cursor-pointer transition-colors ${
                              selectedColumnInfo?.column_name === c.column_name
                                ? 'border-primary bg-primary/5'
                                : 'border-neutral-200 hover:bg-neutral-50'
                            }`}
                          >
                            <div className="flex justify-between items-start">
                              <span className="text-xs font-bold text-neutral-700 truncate">{c.column_name}</span>
                              {c.constraint_type && (
                                <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded ${
                                  c.constraint_type === 'PRIMARY KEY' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                                }`}>
                                  {c.constraint_type === 'PRIMARY KEY' ? 'PK' : 'FK'}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-neutral-400 font-mono mt-0.5">{c.data_type}</div>
                          </div>
                        ))}
                      </div>

                      {/* Display Selected Column Info details */}
                      {selectedColumnInfo && (
                        <div className="mt-4 pt-4 border-t border-neutral-100">
                          <h5 className="text-[10px] font-bold uppercase text-neutral-400 mb-2">Column details</h5>
                          <div className="space-y-1.5 text-xs text-neutral-600 font-medium">
                            <div>Name: <span className="font-bold text-neutral-800 font-mono">{selectedColumnInfo.column_name}</span></div>
                            <div>Type: <span className="font-mono">{selectedColumnInfo.data_type}</span></div>
                            <div>Nullable: <span>{selectedColumnInfo.is_nullable}</span></div>
                            <div>Default: <span className="font-mono text-neutral-500">{selectedColumnInfo.column_default || 'NULL'}</span></div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SQL EDITOR VIEW */}
            {activeTab === 'sql' && (
              <div className="h-full flex flex-col overflow-hidden">
                <div className="flex-1 flex overflow-hidden">
                  
                  {/* SQL editor panels */}
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {/* Editor header */}
                    <div className="flex items-center justify-between px-4 py-2 bg-neutral-100 border-b border-neutral-200">
                      <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">SQL query panel</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setSqlQuery('')}
                          className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800 font-semibold"
                        >
                          Clear
                        </button>
                        <button
                          onClick={handleRunSQL}
                          disabled={executingQuery}
                          className="flex items-center gap-1 px-3 py-1 bg-primary text-white text-xs font-bold rounded hover:bg-primary-hover disabled:opacity-50 transition-colors"
                        >
                          <i className={`fas ${executingQuery ? 'fa-spinner animate-spin' : 'fa-play'}`}></i>
                          Execute
                        </button>
                      </div>
                    </div>

                    {/* Monaco Editor Wrapper */}
                    <div className="flex-1 min-h-[300px] border-b border-neutral-200">
                      <Editor
                        height="100%"
                        defaultLanguage="sql"
                        theme="vs-light"
                        value={sqlQuery}
                        onChange={(val) => setSqlQuery(val || '')}
                        options={{
                          minimap: { enabled: false },
                          fontSize: 13,
                          fontWeight: '500',
                          lineNumbers: 'on',
                          fontFamily: 'monospace',
                        }}
                      />
                    </div>

                    {/* Results data panel */}
                    <div className="h-[250px] overflow-auto bg-white flex flex-col">
                      <div className="sticky top-0 bg-neutral-50 px-4 py-2 border-b border-neutral-200 flex justify-between items-center text-xs font-bold text-neutral-500 uppercase">
                        <span>Results</span>
                        {queryResult && (
                          <span className={`text-[10px] px-2 py-0.5 rounded font-extrabold ${queryResult.success ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                            {queryResult.success ? 'Success' : 'Error'}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 p-4 font-mono text-xs">
                        {executingQuery && (
                          <div className="flex items-center justify-center h-full gap-2 text-neutral-400">
                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-neutral-400 border-t-transparent"></div>
                            <span>Executing query...</span>
                          </div>
                        )}

                        {!executingQuery && !queryResult && (
                          <span className="text-neutral-400 italic">No query has been executed yet. Click Execute above.</span>
                        )}

                        {queryResult && !queryResult.success && (
                          <div className="text-red-500 p-2 bg-red-50 border border-red-100 rounded-md">
                            Error: {queryResult.error}
                          </div>
                        )}

                        {queryResult && queryResult.success && (
                          <div>
                            {queryResult.rows_affected !== undefined ? (
                              <div className="text-green-600 font-bold p-2 bg-green-50 border border-green-100 rounded-md">
                                Query executed successfully. Rows affected: {queryResult.rows_affected}
                              </div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse border border-neutral-200">
                                  <thead className="bg-neutral-50">
                                    <tr>
                                      {Object.keys(queryResult.data?.[0] || {}).map((k) => (
                                        <th key={k} className="p-2 border border-neutral-200 font-bold text-neutral-700">
                                          {k}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(queryResult.data || []).map((row, idx) => (
                                      <tr key={idx} className="hover:bg-neutral-50">
                                        {Object.values(row).map((val: any, cellIdx) => (
                                          <td key={cellIdx} className="p-2 border border-neutral-200 max-w-sm truncate text-neutral-700">
                                            {val === null ? 'NULL' : typeof val === 'object' ? JSON.stringify(val) : String(val)}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                    {(queryResult.data || []).length === 0 && (
                                      <tr>
                                        <td className="p-4 text-center text-neutral-400 italic">No rows returned.</td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* SQL Side Library templates / History */}
                  <div className="w-80 border-l border-neutral-200 bg-white overflow-y-auto flex flex-col select-none">
                    
                    {/* Template Section */}
                    <div className="p-4 border-b border-neutral-200">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2.5 flex items-center gap-1.5">
                        <i className="fas fa-book-bookmark text-amber-500"></i>
                        📚 Query Library
                      </h4>
                      <div className="space-y-2">
                        {TEMPLATE_QUERIES.map((q) => (
                          <div
                            key={q.title}
                            onClick={() => setSqlQuery(q.sql)}
                            className="p-2 border border-neutral-100 hover:border-primary hover:bg-primary/5 rounded-lg cursor-pointer transition-all"
                          >
                            <div className="text-xs font-bold text-neutral-700">{q.title}</div>
                            <div className="text-[9px] text-neutral-400 font-semibold uppercase mt-0.5">{q.category}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* SQL execution history section */}
                    <div className="p-4 flex-1 overflow-y-auto">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2.5 flex items-center gap-1.5">
                        <i className="fas fa-clock-rotate-left"></i>
                        SQL History
                      </h4>
                      <div className="space-y-1.5">
                        {queryHistory.map((q, idx) => (
                          <div
                            key={idx}
                            onClick={() => setSqlQuery(q)}
                            className="p-2 bg-neutral-50 border border-neutral-100 hover:border-primary hover:bg-white rounded-md cursor-pointer transition-all font-mono text-[10px] text-neutral-600 truncate"
                            title={q}
                          >
                            {q}
                          </div>
                        ))}
                        {queryHistory.length === 0 && (
                          <div className="text-[10px] text-neutral-400 italic">No SQL history recorded.</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row Edit / Insert side drawer */}
      {isEditDrawerOpen && (
        <div className="fixed inset-0 bg-black/40 flex justify-end z-[100] animate-fade-in select-none">
          <div className="w-[500px] h-full bg-white shadow-2xl flex flex-col overflow-hidden animate-slide-in">
            {/* Drawer Header */}
            <div className="px-6 py-4 bg-neutral-50 border-b border-neutral-200 flex justify-between items-center">
              <h3 className="text-sm font-bold text-neutral-800">
                {editingRow ? 'Edit Record Row' : 'Insert Record Row'}
              </h3>
              <button
                onClick={() => setIsEditDrawerOpen(false)}
                className="p-1.5 text-neutral-400 hover:text-neutral-700"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Dynamic Form fields list */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {tableSchema.columns.map((c) => {
                const val = rowFormData[c.column_name]
                const isPk = c.constraint_type === 'PRIMARY KEY'
                const isJson = c.data_type === 'jsonb' || c.data_type === 'json'
                
                return (
                  <div key={c.column_name} className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-neutral-700 flex items-center gap-1.5">
                      <span>{c.column_name}</span>
                      <span className="text-[10px] text-neutral-400 font-mono font-medium">({c.data_type})</span>
                      {isPk && (
                        <span className="text-[8px] bg-amber-100 text-amber-800 font-extrabold px-1 rounded">PK</span>
                      )}
                    </label>

                    {isPk && editingRow ? (
                      <div className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-mono font-bold text-neutral-500">
                        {val === null ? 'NULL' : String(val)}
                      </div>
                    ) : isJson ? (
                      <div className="flex gap-2">
                        <div className="flex-1 px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-mono truncate text-neutral-500">
                          {val === null ? 'NULL' : JSON.stringify(val)}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenJsonEditor(c.column_name, val)}
                          className="px-3 py-1.5 border border-neutral-300 rounded-lg text-xs font-semibold text-neutral-600 hover:bg-neutral-50"
                        >
                          Edit JSON
                        </button>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={val === null ? '' : String(val)}
                        onChange={(e) => setRowFormData((prev) => ({ ...prev, [c.column_name]: e.target.value || null }))}
                        className="px-3 py-2 border border-neutral-200 rounded-lg text-xs outline-none focus:border-primary font-mono"
                        placeholder={c.is_nullable === 'YES' ? 'NULL (optional)' : 'Required field'}
                      />
                    )}
                  </div>
                )
              })}
            </div>

            {/* Save controls */}
            <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditDrawerOpen(false)}
                className="px-4 py-2 border border-neutral-300 rounded-lg text-xs font-semibold text-neutral-600 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRow}
                className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary-hover"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* JSON Monaco Editor Drawer overlay popup */}
      {jsonDrawerOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[110] select-none">
          <div className="w-[600px] h-[500px] bg-white rounded-xl shadow-2xl flex flex-col overflow-hidden animate-zoom-in">
            <div className="px-6 py-4 bg-neutral-50 border-b border-neutral-200 flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold text-neutral-800">Edit JSON content</h3>
                <p className="text-[10px] text-neutral-400 font-mono">Column: {jsonTargetCol}</p>
              </div>
              <button
                onClick={() => setJsonDrawerOpen(false)}
                className="p-1.5 text-neutral-400 hover:text-neutral-700"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Monaco instance for JSON */}
            <div className="flex-1 border-b border-neutral-200">
              <Editor
                height="100%"
                defaultLanguage="json"
                theme="vs-light"
                value={jsonRawContent}
                onChange={(val) => setJsonRawContent(val || '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontWeight: '500',
                  lineNumbers: 'on',
                  fontFamily: 'monospace',
                }}
              />
            </div>

            <div className="px-6 py-4 bg-neutral-50 flex justify-end gap-2">
              <button
                onClick={() => setJsonDrawerOpen(false)}
                className="px-4 py-2 border border-neutral-300 rounded-lg text-xs font-semibold text-neutral-600 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveJsonContent}
                className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary-hover"
              >
                Apply JSON
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
