/** Reads a CSV or Excel file into rows of plain text. */
export async function readWorkbookRows(file: File): Promise<unknown[][]> {
  const XLSX = await import('xlsx');
  // Raw keeps a CSV's 12/27 as it is written instead of turning it into a date.
  const book = XLSX.read(await file.arrayBuffer(), { raw: true });
  return XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: '' });
}
