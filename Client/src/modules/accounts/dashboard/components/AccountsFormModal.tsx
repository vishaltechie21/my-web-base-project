import React, { useState, useEffect } from 'react';

export interface FormVoucherLine {
  id: string;
  dr_cr: 'DR' | 'CR';
  ledger_id: string;
  ledger_name: string;
  debit: number;
  credit: number;
  narration?: string;
}

export interface AccountsFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  voucherType: string;
  initialData?: {
    voucher_no?: string;
    voucher_date?: string;
    reference_no?: string;
    narration?: string;
    lines?: FormVoucherLine[];
  };
  availableLedgers: { id: string; name: string; category?: string }[];
  onSave: (payload: {
    voucher_no: string;
    voucher_date: string;
    reference_no: string;
    narration: string;
    lines: FormVoucherLine[];
    total_amount: number;
  }) => Promise<void>;
  isLoading?: boolean;
}

export const AccountsFormModal: React.FC<AccountsFormModalProps> = ({
  isOpen,
  onClose,
  title,
  voucherType,
  initialData,
  availableLedgers = [],
  onSave,
  isLoading = false
}) => {
  const [voucherNo, setVoucherNo] = useState(initialData?.voucher_no || '');
  const [voucherDate, setVoucherDate] = useState(
    initialData?.voucher_date || new Date().toISOString().split('T')[0]
  );
  const [referenceNo, setReferenceNo] = useState(initialData?.reference_no || '');
  const [narration, setNarration] = useState(initialData?.narration || '');

  const [lines, setLines] = useState<FormVoucherLine[]>(
    initialData?.lines && initialData.lines.length > 0
      ? initialData.lines
      : [
          { id: '1', dr_cr: 'DR', ledger_id: '', ledger_name: '', debit: 0, credit: 0 },
          { id: '2', dr_cr: 'CR', ledger_id: '', ledger_name: '', debit: 0, credit: 0 }
        ]
  );

  useEffect(() => {
    if (initialData) {
      setVoucherNo(initialData.voucher_no || '');
      setVoucherDate(initialData.voucher_date || new Date().toISOString().split('T')[0]);
      setReferenceNo(initialData.reference_no || '');
      setNarration(initialData.narration || '');
      if (initialData.lines && initialData.lines.length > 0) {
        setLines(initialData.lines);
      }
    }
  }, [initialData]);

  // Compute totals
  const totalDebits = lines.reduce((sum, line) => sum + (Number(line.debit) || 0), 0);
  const totalCredits = lines.reduce((sum, line) => sum + (Number(line.credit) || 0), 0);
  const diff = Math.abs(totalDebits - totalCredits);
  const isBalanced = diff < 0.01 && totalDebits > 0;

  const handleAddLine = () => {
    const nextDrCr: 'DR' | 'CR' = totalDebits > totalCredits ? 'CR' : 'DR';
    const nextAmount = Math.max(0, Math.abs(totalDebits - totalCredits));
    setLines((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        dr_cr: nextDrCr,
        ledger_id: '',
        ledger_name: '',
        debit: nextDrCr === 'DR' ? nextAmount : 0,
        credit: nextDrCr === 'CR' ? nextAmount : 0
      }
    ]);
  };

  const handleRemoveLine = (index: number) => {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleLineChange = (
    index: number,
    field: keyof FormVoucherLine,
    value: any
  ) => {
    setLines((prev) => {
      const copy = [...prev];
      const target = { ...copy[index] };

      if (field === 'dr_cr') {
        target.dr_cr = value;
        if (value === 'DR') {
          target.debit = target.credit || target.debit || 0;
          target.credit = 0;
        } else {
          target.credit = target.debit || target.credit || 0;
          target.debit = 0;
        }
      } else if (field === 'ledger_id') {
        target.ledger_id = value;
        const found = availableLedgers.find((l) => l.id === value);
        target.ledger_name = found?.name || '';
      } else {
        (target as any)[field] = value;
      }

      copy[index] = target;
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBalanced) return;

    await onSave({
      voucher_no: voucherNo || `AUTO-${Date.now().toString().slice(-5)}`,
      voucher_date: voucherDate,
      reference_no: referenceNo,
      narration,
      lines,
      total_amount: totalDebits
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4 bg-neutral-50/80">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary-700">
              <i className="fa-solid fa-receipt text-sm" />
            </span>
            <div>
              <h2 className="text-base font-bold text-neutral-900">{title}</h2>
              <span className="text-xs uppercase tracking-wider font-semibold text-primary">
                {voucherType.replace(/_/g, ' ')}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto p-6 space-y-6">
          {/* Header Fields Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700">Voucher No</label>
              <input
                type="text"
                value={voucherNo}
                onChange={(e) => setVoucherNo(e.target.value)}
                placeholder="Auto-generated if empty"
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700">Date</label>
              <input
                type="date"
                required
                value={voucherDate}
                onChange={(e) => setVoucherDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700">Ref / Cheque No / UTR</label>
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Optional"
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {/* Double-Entry Lines Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                Accounting Entries (Double-Entry)
              </span>
              <button
                type="button"
                onClick={handleAddLine}
                className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-200 cursor-pointer"
              >
                <i className="fa-solid fa-plus text-[10px]" />
                <span>Add Line</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-neutral-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-bold text-neutral-600">
                  <tr>
                    <th className="w-16 px-3 py-2 text-center">Dr/Cr</th>
                    <th className="px-3 py-2">Ledger Account</th>
                    <th className="w-32 px-3 py-2 text-right">Debit (₹)</th>
                    <th className="w-32 px-3 py-2 text-right">Credit (₹)</th>
                    <th className="w-10 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {lines.map((line, idx) => (
                    <tr key={line.id} className="hover:bg-neutral-50/50">
                      {/* Dr/Cr Selector */}
                      <td className="px-3 py-2 text-center">
                        <select
                          value={line.dr_cr}
                          onChange={(e) =>
                            handleLineChange(idx, 'dr_cr', e.target.value as 'DR' | 'CR')
                          }
                          className={`rounded px-1.5 py-1 text-xs font-bold ${
                            line.dr_cr === 'DR'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <option value="DR">Dr</option>
                          <option value="CR">Cr</option>
                        </select>
                      </td>

                      {/* Ledger Selection */}
                      <td className="px-3 py-2">
                        <select
                          value={line.ledger_id}
                          required
                          onChange={(e) => handleLineChange(idx, 'ledger_id', e.target.value)}
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-xs focus:border-primary focus:outline-none"
                        >
                          <option value="">Select Account / Ledger...</option>
                          {availableLedgers.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name} {l.category ? `(${l.category})` : ''}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Debit Column */}
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={line.dr_cr !== 'DR'}
                          value={line.dr_cr === 'DR' ? line.debit || '' : ''}
                          onChange={(e) =>
                            handleLineChange(idx, 'debit', parseFloat(e.target.value) || 0)
                          }
                          placeholder="0.00"
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-right text-xs font-semibold focus:border-primary focus:outline-none disabled:bg-neutral-50 disabled:text-neutral-300"
                        />
                      </td>

                      {/* Credit Column */}
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={line.dr_cr !== 'CR'}
                          value={line.dr_cr === 'CR' ? line.credit || '' : ''}
                          onChange={(e) =>
                            handleLineChange(idx, 'credit', parseFloat(e.target.value) || 0)
                          }
                          placeholder="0.00"
                          className="w-full rounded border border-neutral-200 px-2 py-1 text-right text-xs font-semibold focus:border-primary focus:outline-none disabled:bg-neutral-50 disabled:text-neutral-300"
                        />
                      </td>

                      {/* Action */}
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(idx)}
                          disabled={lines.length <= 2}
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

            {/* Balancing Verification Bar */}
            <div className="flex flex-col gap-2 rounded-xl bg-neutral-50 p-3 sm:flex-row sm:items-center sm:justify-between border border-neutral-200 text-xs">
              <div className="flex items-center gap-2">
                {isBalanced ? (
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600">
                    <i className="fa-solid fa-circle-check" />
                    <span>Balanced (Debits == Credits)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-bold text-amber-600">
                    <i className="fa-solid fa-circle-exclamation" />
                    <span>Difference: ₹{diff.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-6 font-bold text-neutral-800">
                <div>
                  <span className="text-neutral-500 font-normal mr-1.5">Total Dr:</span>
                  <span>₹{totalDebits.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div>
                  <span className="text-neutral-500 font-normal mr-1.5">Total Cr:</span>
                  <span>₹{totalCredits.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Narration */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700">Narration / Notes</label>
            <textarea
              rows={2}
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              placeholder="Enter explanation for this transaction..."
              className="mt-1 w-full rounded-lg border border-neutral-200 p-2.5 text-xs focus:border-primary focus:outline-none"
            />
          </div>

          {/* Footer Submit Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-neutral-100">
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
              disabled={!isBalanced || isLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-primary-dark disabled:opacity-50 cursor-pointer"
            >
              {isLoading && <i className="fa-solid fa-circle-notch fa-spin text-xs" />}
              <span>Save & Post Voucher</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AccountsFormModal;
