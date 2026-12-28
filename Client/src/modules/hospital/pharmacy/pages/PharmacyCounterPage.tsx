/** Fast billing at the medicine counter: scan, take the money, print, next. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Alert, Button, EmptyState, PageHeader } from '@shared/components/ui';
import { hospitalPharmacyApi, hospitalPrescriptionApi } from '@shared/api/hospitalApi';
import { useBarcodeScanner } from '@shared/hooks/useBarcodeScanner';
import { beep } from '@shared/utils/beep';
import type { HmsCounterItem, HmsInvoice, HmsPrescription } from '@hospital/types';
import { errorMessage, formatMoney, toNumber } from '../components/pharmacyFormat';
import BuyerPanel from '../counter/BuyerPanel';
import CartRow from '../counter/CartRow';
import MedicineSearch from '../counter/MedicineSearch';
import PaymentPanel from '../counter/PaymentPanel';
import RecentBillsDialog from '../counter/RecentBillsDialog';
import SavedBillDialog from '../counter/SavedBillDialog';
import { billProblem, buyerName, toSale } from '../counter/bill';
import { addToCart, findByCode, matchPrescribed, newLine, pendingMedicines, priceCart, substitutesFor, type CartLine } from '../counter/cart';
import { useCounterBills } from '../counter/useCounterBills';
import { useCounterCatalog } from '../counter/useCounterCatalog';

const CameraScanner = lazy(() => import('@shared/components/CameraScanner'));
const AUTO_PRINT_KEY = 'hms-counter-auto-print';

export default function PharmacyCounterPage() {
  const { query: catalog, items, byId, applySale, refresh } = useCounterCatalog();
  const { bills, bill, active, setActive, change, clear, hold } = useCounterBills();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ invoice: HmsInvoice; change: number } | null>(null);
  const [dialog, setDialog] = useState<'camera' | 'recent' | null>(null);
  const [autoPrint, setAutoPrint] = useState(() => localStorage.getItem(AUTO_PRINT_KEY) === 'yes');
  const searchRef = useRef<HTMLInputElement>(null);
  const focusSearch = () => searchRef.current?.focus();

  const cart = useMemo(() => priceCart(bill.lines, byId, bill.discount), [bill.lines, byId, bill.discount]);
  const problem = catalog.data ? billProblem(bill, cart) : 'Loading medicines...';

  const add = (item: HmsCounterItem, batchId = '') => change(({ lines }) => ({ lines: addToCart(lines, item, batchId) }));

  const pickFromSearch = (item: HmsCounterItem, batchId = '') => {
    add(item, batchId);
    // Straight to the quantity, once the row is on the page.
    requestAnimationFrame(() => {
      const row = [...document.querySelectorAll<HTMLInputElement>('[data-quantity]')].find((input) => input.dataset.item === `${item.id}:${batchId}`);
      row?.focus();
    });
  };

  const scan = (code: string) => {
    const found = findByCode(items, code);
    beep(Boolean(found));
    if (found) add(found.item, found.batchId);
    else toast.error(`No medicine has the barcode ${code}. Add it in Medicines & Stock.`, { toastId: code });
  };
  useBarcodeScanner(scan, catalog.isSuccess && !saved && dialog === null);

  const loadPrescription = (prescription: HmsPrescription) => {
    const lines = pendingMedicines(prescription).flatMap(({ entry, quantity, prescribedAs, instructions }): CartLine[] => {
      const item = matchPrescribed(items, entry.drug_name, entry.inventory_item_id);
      if (!item) {
        toast.warn(`${entry.drug_name} is not in your medicine list. Add another brand by hand.`);
        return [];
      }
      return [newLine(item, { quantity: String(quantity || 1), prescribedAs: [prescribedAs, instructions].filter(Boolean).join(' · ') })];
    });
    if (lines.length === 0 && (prescription.items ?? []).every((entry) => entry.is_dispensed)) {
      toast.info('Every medicine on this prescription has already been given.');
    }
    change((current) => ({ buyer: 'prescription', prescription, lines: [...current.lines.filter((line) => !line.prescribedAs), ...lines] }));
  };

  // Opened from a prescription: /hospital/pharmacy/pos?prescription=<id>
  const [params, setParams] = useSearchParams();
  const wantedPrescription = params.get('prescription');
  useEffect(() => {
    if (!wantedPrescription || !catalog.isSuccess) return;
    setParams({}, { replace: true });
    hospitalPrescriptionApi.getById(wantedPrescription).then(loadPrescription, (err: unknown) => toast.error(errorMessage(err)));
    // Runs once per link; the loader only reads the medicine list, which has arrived.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedPrescription, catalog.isSuccess]);

  const save = async () => {
    if (saving) return;
    if (problem) {
      beep(false);
      toast.error(problem, { toastId: 'counter-problem' });
      return;
    }
    setSaving(true);
    try {
      const invoice = await hospitalPharmacyApi.sell(toSale(bill, cart));
      const change = bill.payMode === 'cash' && bill.tendered ? toNumber(bill.tendered) - toNumber(invoice.grand_total) : 0;
      if (toNumber(invoice.grand_total) !== cart.total) {
        toast.warn(`Saved as ${formatMoney(invoice.grand_total)}, not ${formatMoney(cart.total)}: the stock or price had changed. Check the bill.`, { autoClose: false });
        void refresh();
      } else {
        applySale(cart);
      }
      setSaved({ invoice, change: Math.max(0, change) });
      clear();
    } catch (err) {
      beep(false);
      toast.error(errorMessage(err));
      // Someone else may have sold the last strip.
      void refresh();
    } finally {
      setSaving(false);
    }
  };

  const holdBill = () => {
    if (bill.lines.length === 0) return;
    if (hold()) focusSearch();
    else toast.info('All three bills are in use. Finish one first.');
  };

  const closeSaved = () => {
    setSaved(null);
    requestAnimationFrame(focusSearch);
  };

  const keys = useRef<Record<string, () => void>>({});
  useEffect(() => {
    keys.current = saved || dialog ? {} : { F2: focusSearch, F4: holdBill, F9: () => void save() };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const run = keys.current[event.key];
      if (!run || event.altKey || event.ctrlKey) return;
      event.preventDefault();
      run();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="mx-auto w-full max-w-7xl pb-24 pt-2 lg:pb-6">
      <PageHeader
        title="Billing Counter"
        subtitle="F2 search · F4 hold · F9 save"
        icon="fa-solid fa-cash-register"
        actions={
          <>
            <Button variant="secondary" size="sm" icon="fa-solid fa-clock-rotate-left" onClick={() => setDialog('recent')}>Recent bills</Button>
            <Button variant="secondary" size="sm" icon="fa-solid fa-pause" disabled={bill.lines.length === 0} onClick={holdBill}>Hold</Button>
          </>
        }
      />
      {catalog.isError && (
        <Alert className="mb-3" action={<Button variant="secondary" size="xs" onClick={() => void catalog.refetch()}>Try again</Button>}>
          {errorMessage(catalog.error)}
        </Alert>
      )}

      <div role="tablist" aria-label="Open bills" className="mb-2 flex gap-1.5">
        {bills.map((entry, index) => (
          <button
            key={index}
            type="button"
            role="tab"
            aria-selected={index === active}
            onClick={() => {
              setActive(index);
              focusSearch();
            }}
            className={`min-w-0 cursor-pointer truncate rounded-lg border px-3 py-1.5 text-xs font-bold ${
              index === active ? 'border-primary bg-primary text-white' : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            {buyerName(entry) || `Bill ${index + 1}`}
            {entry.lines.length > 0 && ` (${entry.lines.length})`}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-3">
          <MedicineSearch items={items} loading={catalog.isPending} inputRef={searchRef} onPick={pickFromSearch} onCamera={() => setDialog('camera')} />
          <section aria-label="Medicines on this bill" className="rounded-xl border border-neutral-200 bg-white shadow-2xs">
            {cart.lines.length === 0 ? (
              <EmptyState icon="fa-barcode" title="Scan the first medicine" description="Or type its name or salt in the box above." />
            ) : (
              <ul className="divide-y divide-neutral-100">
                {cart.lines.map((priced) => (
                  <CartRow
                    key={priced.line.key}
                    priced={priced}
                    substitutes={priced.item ? substitutesFor(items, priced.item) : []}
                    onChange={(changes) => change(({ lines }) => ({ lines: lines.map((line) => (line.key === priced.line.key ? { ...line, ...changes } : line)) }))}
                    onRemove={() => change(({ lines }) => ({ lines: lines.filter((line) => line.key !== priced.line.key) }))}
                    onDone={focusSearch}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="space-y-3 lg:sticky lg:top-2">
          <BuyerPanel bill={bill} needsPrescriber={cart.needsPrescriber} onChange={change} onPrescription={loadPrescription} />
          <PaymentPanel bill={bill} cart={cart} problem={problem} saving={saving} onChange={change} onSave={() => void save()} />
        </div>
      </div>

      {saved && (
        <SavedBillDialog
          invoice={saved.invoice}
          change={saved.change}
          autoPrint={autoPrint}
          onAutoPrint={(on) => {
            setAutoPrint(on);
            localStorage.setItem(AUTO_PRINT_KEY, on ? 'yes' : 'no');
          }}
          onClose={closeSaved}
        />
      )}
      {dialog === 'recent' && <RecentBillsDialog onClose={() => setDialog(null)} />}
      {dialog === 'camera' && (
        <Suspense fallback={null}>
          <CameraScanner onScan={scan} onClose={() => setDialog(null)} />
        </Suspense>
      )}
    </div>
  );
}
