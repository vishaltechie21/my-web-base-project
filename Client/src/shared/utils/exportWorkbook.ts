export interface WorkbookSheet {
  /** At most 31 characters, which is Excel's limit. */
  name: string
  /** One object per row; the keys become the headings. */
  rows: Array<Record<string, string | number>>
}

/** Downloads one Excel file, with a tab for each sheet. */
export async function exportWorkbook(filename: string, sheets: WorkbookSheet[]): Promise<void> {
  const XLSX = await import('xlsx')
  const book = XLSX.utils.book_new()
  for (const { name, rows } of sheets) {
    const sheet = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Note: 'Nothing in this period' }])
    sheet['!cols'] = Object.keys(rows[0] ?? { Note: '' }).map((key) => ({
      wch: Math.min(40, Math.max(key.length, ...rows.slice(0, 200).map((row) => String(row[key] ?? '').length)) + 2),
    }))
    XLSX.utils.book_append_sheet(book, sheet, name.slice(0, 31))
  }
  XLSX.writeFile(book, `${filename}.xlsx`)
}
