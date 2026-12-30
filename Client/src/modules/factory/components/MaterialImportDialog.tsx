/** Loads a whole list of materials with opening stock from Excel. */
import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Button, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import { exportWorkbook } from '@shared/utils/exportWorkbook';
import { todayInputValue } from '@shared/utils/formatters';
import { readWorkbookRows } from '@shared/utils/readWorkbook';
import { useFactorySetup, useRefreshFactory } from '../factoryQueries';
import { materialRows, sheetHeadings, type MaterialRow } from '../materialSheet';

export default function MaterialImportDialog({ onClose }: { onClose: () => void }) {
  const { settings, places, masters } = useFactorySetup();
  const fields = [...masters.material.fields, ...(settings?.fields.material ?? [])];
  const refresh = useRefreshFactory();
  const fileRef = useRef<HTMLInputElement>(null);
  const [placeId, setPlaceId] = useState(places[0]?.id ?? '');
  const [docDate, setDocDate] = useState(todayInputValue());
  const [file, setFile] = useState<{ name: string; rows: MaterialRow[]; key: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useMutation({
    mutationFn: () => factoryApi.importMaterials({ request_key: file?.key, place_id: placeId, doc_date: docDate, rows: file?.rows }),
    onSuccess: ({ created, updated }) => {
      toast.success(`${created} materials added, ${updated} updated`);
      void refresh();
      onClose();
    },
    onError: (error) => setProblem(errorMessage(error)),
  });

  const read = async (chosen: File) => {
    setProblem(null);
    setFile(null);
    try {
      const rows = materialRows(await readWorkbookRows(chosen), fields);
      if (rows.length === 0) setProblem('No materials were found. The sheet needs a heading row with at least "Name".');
      else setFile({ name: chosen.name, rows, key: crypto.randomUUID() });
    } catch {
      setProblem('This file could not be read. Use an Excel or CSV file.');
    }
  };

  const sample = () => {
    const example: Record<string, string> = { Name: 'Sample material', Unit: settings?.units[0] ?? 'pcs', 'Reorder level': '50', 'Opening quantity': '200', Rate: '120' };
    void exportWorkbook('materials-sample', [{ name: 'Materials', rows: [Object.fromEntries(sheetHeadings(fields).map((heading) => [heading, example[heading] ?? '']))] }]);
  };

  const withStock = file?.rows.filter((row) => Number(row.opening_qty)).length ?? 0;
  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Load materials from Excel"
      icon="fa-solid fa-file-excel"
      disableDismiss={load.isPending}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" className="sm:mr-auto" icon="fa-solid fa-download" onClick={sample}>Sample file</Button>
          <Button variant="secondary" size="sm" disabled={load.isPending} onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!file} loading={load.isPending} onClick={() => load.mutate()}>{file ? `Load ${file.rows.length} rows` : 'Load'}</Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        {problem && <Alert>{problem}</Alert>}
        <p className="text-neutral-600">A name that is already in your list is updated, not added again. Opening quantity sets the stock to that number.</p>
        <FormGrid columns={2}>
          <FormField label="Opening stock is in">
            <Select value={placeId} options={places.map(({ id, name }) => ({ value: id, label: name }))} onChange={(event) => setPlaceId(event.target.value)} />
          </FormField>
          <FormField label="Counted on">
            <Input type="date" max={todayInputValue()} value={docDate} onChange={(event) => setDocDate(event.target.value)} />
          </FormField>
        </FormGrid>
        <Button variant="secondary" size="sm" icon="fa-solid fa-file-arrow-up" onClick={() => fileRef.current?.click()}>{file ? 'Choose another file' : 'Choose file'}</Button>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept=".csv,.xlsx,.xls"
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = '';
            if (chosen) void read(chosen);
          }}
        />
        {file && <Alert tone="info">{file.name}: {file.rows.length} materials, {withStock} with opening stock. First: {file.rows.slice(0, 3).map(({ name }) => name).join(', ')}.</Alert>}
      </div>
    </Modal>
  );
}
