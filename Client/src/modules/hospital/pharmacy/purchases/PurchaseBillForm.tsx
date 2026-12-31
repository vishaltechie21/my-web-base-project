/** Enter a supplier's bill: type it, scan the packs, or upload the supplier's file. */
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Button, Checkbox, Form, FormField, FormGrid, Input, Modal, Select } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import { useBarcodeScanner } from '@shared/hooks/useBarcodeScanner';
import { comparableBarcode, parseBarcode } from '@shared/utils/barcode';
import { beep } from '@shared/utils/beep';
import { readWorkbookRows } from '@shared/utils/readWorkbook';
import type { HmsPurchase } from '@hospital/types';
import { errorMessage, formatMoney, todayInputValue, toNumber } from '../components/pharmacyFormat';
import { LINE_GRID, LINE_HEADINGS } from './lineLayout';
import PurchaseLineRow from './PurchaseLineRow';
import { itemDefaults, linesFromRows, newPurchaseLine, pricePurchase, purchaseItems, type PurchaseLine } from './purchaseLines';
import { SUPPLIER_PAYMENT_METHODS } from './supplierPayment';
import { refreshAfterPurchase } from './supplierQueries';
import SupplierSelect from './SupplierSelect';

const isBlank = (line: PurchaseLine) => !line.itemId && !line.importedName && !line.batch && !line.quantity;

export default function PurchaseBillForm({ active, onClose, onSaved }: { active: boolean; onClose: () => void; onSaved: (purchase: HmsPurchase) => void }) {
  const client = useQueryClient();
  const itemsQuery = useQuery({ queryKey: ['hms-inventory-items'], queryFn: hospitalPharmacyApi.allItems });
  const items = useMemo(() => new Map((itemsQuery.data ?? []).map((item) => [item.id, item])), [itemsQuery.data]);

  const [supplierId, setSupplierId] = useState('');
  const [billNo, setBillNo] = useState('');
  const [billDate, setBillDate] = useState(todayInputValue());
  const [isInterstate, setIsInterstate] = useState(false);
  const [paid, setPaid] = useState('');
  const [method, setMethod] = useState('cash');
  const [lines, setLines] = useState<PurchaseLine[]>(() => [newPurchaseLine()]);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  // The same reference on a retry, so a slow save is never entered twice.
  const [clientRef] = useState(() => crypto.randomUUID());
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const filled = lines.filter((line) => !isBlank(line));
  const bill = pricePurchase(lines, items);

  const change = (key: string, changes: Partial<PurchaseLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...changes } : line)));

  /** Fills the empty line at the foot of the bill before adding another. */
  const append = (added: PurchaseLine[]) => setLines((current) => [...current.filter((line) => !isBlank(line)), ...added]);

  const focusLine = (key: string) =>
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-line="${key}"] button, [data-line="${key}"] input`)?.focus());

  const addLine = () => {
    const line = newPurchaseLine();
    append([line]);
    focusLine(line.key);
  };

  useBarcodeScanner((raw) => {
    const { code, batch, expiry } = parseBarcode(raw);
    const item = [...items.values()].find((row) => row.barcode && comparableBarcode(row.barcode) === comparableBarcode(code));
    beep(Boolean(item));
    if (!item) {
      toast.error(`No medicine has the barcode ${code}. Choose it from the list, or add the barcode to the medicine.`);
      return;
    }
    const line = newPurchaseLine({ ...itemDefaults(item), batch: batch ?? '', expiry: expiry ?? '' });
    append([line]);
    requestAnimationFrame(() => {
      const boxes = listRef.current?.querySelectorAll<HTMLInputElement>(`[data-line="${line.key}"] input[type="${batch ? 'number' : 'text'}"]`);
      boxes?.[0]?.focus();
    });
  }, active);

  const upload = async (file: File) => {
    try {
      const added = linesFromRows(await readWorkbookRows(file), [...items.values()]);
      if (added.length === 0) {
        toast.error('No medicines were found in this file. It needs a heading row with at least the product name and quantity.');
        return;
      }
      append(added);
      setChecked(true);
      const unknown = added.filter((line) => !line.itemId).length;
      toast.info(`${added.length} lines added. Check them against the paper bill${unknown ? `; ${unknown} need a medicine chosen` : ''}.`);
    } catch {
      toast.error('This file could not be read. Use a CSV or Excel file.');
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (!supplierId) return setProblem('Choose the supplier');
    if (!billNo.trim()) return setProblem('Enter the bill number printed on the supplier\'s bill');
    if (filled.length === 0) return setProblem('Add at least one medicine');
    const wrong = pricePurchase(filled, items).lines.findIndex((row) => row.problem);
    if (wrong >= 0) return setProblem(`Line ${wrong + 1} needs a correction`);
    if (toNumber(paid) > bill.total) return setProblem('The payment is more than the bill');
    setProblem(null);
    setSaving(true);
    try {
      const saved = await hospitalPharmacyApi.savePurchase({
        client_ref: clientRef,
        kind: 'purchase',
        supplier_id: supplierId,
        bill_no: billNo.trim(),
        bill_date: billDate,
        is_interstate: isInterstate,
        items: purchaseItems(filled, items),
        paid: toNumber(paid) > 0 ? { method, amount: toNumber(paid) } : undefined,
      });
      toast.success(`Bill ${billNo.trim()} saved and the stock is added`);
      refreshAfterPurchase(client);
      onSaved(saved);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="New purchase bill"
      subtitle="Scan each pack, type the lines, or upload the supplier's file"
      icon="fa-solid fa-truck-ramp-box"
      size="full"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="purchase-form"
          submitLabel="Save bill"
          onCancel={onClose}
          saving={saving}
          summary={
            <span className="tabular-nums">
              {filled.length} items · Taxable {formatMoney(bill.taxable)} · GST {formatMoney(bill.tax)} · <strong className="text-sm text-neutral-900">Total {formatMoney(bill.total)}</strong>
            </span>
          }
        />
      }
    >
      <Form id="purchase-form" onSubmit={submit}>
        {problem && <Alert className="mb-2">{problem}</Alert>}
        <FormGrid columns={2}>
          <FormField label="Supplier" required><SupplierSelect aria-label="Supplier" value={supplierId} onChange={setSupplierId} /></FormField>
          <FormField label="Bill no." required htmlFor="purchase-bill-no">
            <Input id="purchase-bill-no" maxLength={60} value={billNo} onChange={(event) => setBillNo(event.target.value)} />
          </FormField>
          <FormField label="Bill date" htmlFor="purchase-bill-date">
            <Input id="purchase-bill-date" type="date" max={todayInputValue()} value={billDate} onChange={(event) => setBillDate(event.target.value)} />
          </FormField>
          <FormField label="Paid now" htmlFor="purchase-paid" hint="Leave empty if it is on credit">
            <div className="flex gap-1.5">
              <Input id="purchase-paid" type="number" min={0} step="0.01" value={paid} onChange={(event) => setPaid(event.target.value)} />
              <Select aria-label="Paid by" value={method} options={SUPPLIER_PAYMENT_METHODS} onChange={(event) => setMethod(event.target.value)} />
            </div>
          </FormField>
        </FormGrid>

        <div className="@container mt-3 rounded-lg border border-neutral-200">
          <div className={`hidden gap-1 rounded-t-lg bg-neutral-50 px-2 py-1.5 text-[11px] font-semibold text-neutral-600 @min-[54rem]:grid ${LINE_GRID}`}>
            {LINE_HEADINGS.map((heading) => <span key={heading} className={heading === 'Amount' ? 'text-right' : ''}>{heading}</span>)}
          </div>
          <ul ref={listRef}>
            {bill.lines.map((priced) => (
              <PurchaseLineRow
                key={priced.line.key}
                priced={priced}
                item={items.get(priced.line.itemId)}
                showProblem={checked && !isBlank(priced.line)}
                onChange={(changes) => change(priced.line.key, changes)}
                onRemove={() => setLines((current) => (current.length > 1 ? current.filter((line) => line.key !== priced.line.key) : [newPurchaseLine()]))}
                onLastField={addLine}
              />
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 p-2">
            <Button variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={addLine}>Add line</Button>
            <Button variant="secondary" size="sm" icon="fa-solid fa-file-arrow-up" disabled={!itemsQuery.data} onClick={() => fileRef.current?.click()}>Upload CSV or Excel</Button>
            <Checkbox label="Supplier is in another state (IGST)" checked={isInterstate} onChange={(event) => setIsInterstate(event.target.checked)} />
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept=".csv,.xlsx,.xls"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(file);
          }}
        />
      </Form>
    </Modal>
  );
}
