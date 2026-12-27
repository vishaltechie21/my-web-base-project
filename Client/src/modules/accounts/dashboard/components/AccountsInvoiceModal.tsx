import React, { useState } from 'react';

export interface InvoiceItemLine {
  id: string;
  item_name: string;
  hsn_sac: string;
  quantity: number;
  unit: string;
  rate: number;
  gst_rate: number;
}

export interface AccountsInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoiceType: 'sales_invoice' | 'purchase_invoice' | 'credit_note' | 'debit_note' | string;
  availableParties: { id: string; name: string; gstin?: string; state?: string }[];
  onSave: (invoice: {
    party_id: string;
    party_name: string;
    invoice_no: string;
    invoice_date: string;
    due_date: string;
    reference_no?: string;
    place_of_supply: string;
    items: InvoiceItemLine[];
    taxable_amount: number;
    cgst: number;
    sgst: number;
    igst: number;
    round_off: number;
    total_amount: number;
    narration: string;
  }) => Promise<void>;
  isLoading?: boolean;
}

export const AccountsInvoiceModal: React.FC<AccountsInvoiceModalProps> = ({
  isOpen,
  onClose,
  invoiceType,
  availableParties = [],
  onSave,
  isLoading = false
}) => {
  const isSales = invoiceType.includes('sales') || invoiceType === 'credit_note';
  const title = isSales ? 'Sales Invoice' : 'Purchase Invoice';

  const [partyId, setPartyId] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  );
  const [referenceNo, setReferenceNo] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('27-Maharashtra');
  const [narration, setNarration] = useState('');

  const [items, setItems] = useState<InvoiceItemLine[]>([
    {
      id: '1',
      item_name: 'Software Consultancy Services',
      hsn_sac: '998311',
      quantity: 1,
      unit: 'HRS',
      rate: 100000,
      gst_rate: 18
    }
  ]);

  const selectedParty = availableParties.find((p) => p.id === partyId);

  // Calculations
  const isInterState = placeOfSupply && !placeOfSupply.startsWith('27'); // Assume company state is 27

  const taxableAmount = items.reduce((sum, item) => sum + (item.quantity * item.rate || 0), 0);

  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  items.forEach((item) => {
    const lineTaxable = item.quantity * item.rate;
    const taxVal = (lineTaxable * item.gst_rate) / 100;
    if (isInterState) {
      igst += taxVal;
    } else {
      cgst += taxVal / 2;
      sgst += taxVal / 2;
    }
  });

  const totalBeforeRound = taxableAmount + cgst + sgst + igst;
  const netTotal = Math.round(totalBeforeRound);
  const roundOff = Number((netTotal - totalBeforeRound).toFixed(2));

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        item_name: '',
        hsn_sac: '',
        quantity: 1,
        unit: 'NOS',
        rate: 0,
        gst_rate: 18
      }
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleItemChange = (index: number, field: keyof InvoiceItemLine, value: any) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyId) return;

    await onSave({
      party_id: partyId,
      party_name: selectedParty?.name || 'Party',
      invoice_no: invoiceNo || `INV-${Date.now().toString().slice(-5)}`,
      invoice_date: invoiceDate,
      due_date: dueDate,
      reference_no: referenceNo,
      place_of_supply: placeOfSupply,
      items,
      taxable_amount: taxableAmount,
      cgst,
      sgst,
      igst,
      round_off: roundOff,
      total_amount: netTotal,
      narration
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[95vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4 bg-neutral-50/80">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary-700">
              <i className="fa-solid fa-file-invoice-dollar text-sm" />
            </span>
            <div>
              <h2 className="text-base font-bold text-neutral-900">{title}</h2>
              <span className="text-xs uppercase tracking-wider font-semibold text-primary">
                Itemised Trade Voucher
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
          >
            <i className="fa-solid fa-xmark text-sm" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto p-6 space-y-5">
          {/* Party and Date Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700">
                {isSales ? 'Customer / Bill To' : 'Supplier / Vendor'} *
              </label>
              <select
                required
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              >
                <option value="">Select party...</option>
                {availableParties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.gstin ? `(${p.gstin})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">Invoice No</label>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="Auto-generated"
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">Invoice Date</label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">Payment Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700">Place of Supply</label>
              <select
                value={placeOfSupply}
                onChange={(e) => setPlaceOfSupply(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              >
                <option value="27-Maharashtra">27 - Maharashtra (Intra-State: CGST+SGST)</option>
                <option value="29-Karnataka">29 - Karnataka (Inter-State: IGST)</option>
                <option value="07-Delhi">07 - Delhi (Inter-State: IGST)</option>
                <option value="33-Tamil Nadu">33 - Tamil Nadu (Inter-State: IGST)</option>
                <option value="06-Haryana">06 - Haryana (Inter-State: IGST)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700">
                P.O. Ref / E-Way Bill No
              </label>
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Optional PO or dispatch tracking number"
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {/* Itemized Line Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                Item & Service Details
              </span>
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-200 cursor-pointer"
              >
                <i className="fa-solid fa-plus text-[10px]" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-neutral-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-bold text-neutral-600">
                  <tr>
                    <th className="px-3 py-2">Item / Description</th>
                    <th className="w-24 px-3 py-2">HSN / SAC</th>
                    <th className="w-20 px-3 py-2 text-right">Qty</th>
                    <th className="w-20 px-3 py-2">Unit</th>
                    <th className="w-28 px-3 py-2 text-right">Rate (₹)</th>
                    <th className="w-24 px-3 py-2 text-center">GST %</th>
                    <th className="w-28 px-3 py-2 text-right">Total (₹)</th>
                    <th className="w-8 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {items.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-neutral-50/50">
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          required
                          value={item.item_name}
                          onChange={(e) => handleItemChange(idx, 'item_name', e.target.value)}
                          placeholder="Item or service name"
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-xs focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={item.hsn_sac}
                          onChange={(e) => handleItemChange(idx, 'hsn_sac', e.target.value)}
                          placeholder="HSN/SAC"
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-xs font-mono focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="1"
                          min="1"
                          value={item.quantity}
                          onChange={(e) =>
                            handleItemChange(idx, 'quantity', parseFloat(e.target.value) || 0)
                          }
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-right text-xs focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={item.unit}
                          onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-xs focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.rate}
                          onChange={(e) =>
                            handleItemChange(idx, 'rate', parseFloat(e.target.value) || 0)
                          }
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-right text-xs font-semibold focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={item.gst_rate}
                          onChange={(e) =>
                            handleItemChange(idx, 'gst_rate', parseFloat(e.target.value) || 0)
                          }
                          className="w-full rounded border border-neutral-200 px-1 py-1 text-xs focus:border-primary focus:outline-none"
                        >
                          <option value="0">0%</option>
                          <option value="5">5%</option>
                          <option value="12">12%</option>
                          <option value="18">18%</option>
                          <option value="28">28%</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-neutral-800">
                        ₹{(item.quantity * item.rate).toLocaleString('en-IN', {
                          minimumFractionDigits: 2
                        })}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          disabled={items.length <= 1}
                          className="text-neutral-400 hover:text-rose-600 disabled:opacity-20 cursor-pointer"
                        >
                          <i className="fa-solid fa-trash-can text-xs" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tax Summary & Net Calculation */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between pt-2">
            <div className="flex-1 max-w-md">
              <label className="block text-xs font-semibold text-neutral-700">Narration / Terms</label>
              <textarea
                rows={3}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Payment terms, bank details for transfer, warranty note..."
                className="mt-1 w-full rounded-lg border border-neutral-200 p-2 text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <div className="w-full sm:w-80 rounded-xl bg-neutral-50 p-4 border border-neutral-200/90 text-xs space-y-2">
              <div className="flex justify-between text-neutral-600">
                <span>Taxable Value:</span>
                <span className="font-mono font-semibold">
                  ₹{taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {!isInterState ? (
                <>
                  <div className="flex justify-between text-neutral-600">
                    <span>CGST:</span>
                    <span className="font-mono font-semibold">
                      ₹{cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-600">
                    <span>SGST:</span>
                    <span className="font-mono font-semibold">
                      ₹{sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-neutral-600">
                  <span>IGST (Inter-State):</span>
                  <span className="font-mono font-semibold">
                    ₹{igst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {roundOff !== 0 && (
                <div className="flex justify-between text-neutral-500 text-[11px]">
                  <span>Round Off:</span>
                  <span className="font-mono">{roundOff > 0 ? `+${roundOff}` : roundOff}</span>
                </div>
              )}

              <div className="border-t border-neutral-200 pt-2 flex justify-between font-bold text-neutral-900 text-sm">
                <span>Invoice Total:</span>
                <span className="text-primary font-mono">
                  ₹{netTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!partyId || taxableAmount <= 0 || isLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-primary-dark disabled:opacity-50 cursor-pointer"
            >
              {isLoading && <i className="fa-solid fa-circle-notch fa-spin text-xs" />}
              <span>Save & Generate Invoice</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AccountsInvoiceModal;
