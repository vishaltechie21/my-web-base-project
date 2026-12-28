/** Shaping of the sales report for the chart and the Excel file. No screen in it. */
import { format, parseISO, startOfWeek } from 'date-fns';
import type { HmsSalesReport } from '@hospital/types';
import type { WorkbookSheet } from '@shared/utils/exportWorkbook';
import { itemTypeLabel, paymentMethodLabel, round2, toNumber } from '../components/billingFormat';

export interface PeriodTotal {
  key: string;
  label: string;
  billed: number;
  collected: number;
  bills: number;
}

/** Days for a short period, weeks for a few months, months beyond that. */
export function groupDaily(daily: HmsSalesReport['daily']): { unit: 'day' | 'week' | 'month'; rows: PeriodTotal[] } {
  const unit = daily.length <= 31 ? 'day' : daily.length <= 120 ? 'week' : 'month';
  const groups = new Map<string, PeriodTotal>();
  for (const row of daily) {
    const date = parseISO(row.day);
    const start = unit === 'week' ? startOfWeek(date, { weekStartsOn: 1 }) : date;
    const key = format(start, unit === 'month' ? 'yyyy-MM' : 'yyyy-MM-dd');
    const group = groups.get(key) ?? { key, label: format(start, unit === 'month' ? 'MMM yy' : 'd MMM'), billed: 0, collected: 0, bills: 0 };
    group.billed = round2(group.billed + toNumber(row.billed));
    group.collected = round2(group.collected + toNumber(row.collected));
    group.bills += toNumber(row.bills);
    groups.set(key, group);
  }
  return { unit, rows: [...groups.values()] };
}

/** One row per tax rate, split into the two halves a GST return asks for. */
export function gstByRate(gst: HmsSalesReport['gst']) {
  const rates = new Map<number, { rate: number; taxable: number; tax: number }>();
  for (const row of gst) {
    const rate = toNumber(row.gst_rate);
    const total = rates.get(rate) ?? { rate, taxable: 0, tax: 0 };
    total.taxable = round2(total.taxable + toNumber(row.taxable));
    total.tax = round2(total.tax + toNumber(row.tax));
    rates.set(rate, total);
  }
  return [...rates.values()]
    .sort((a, b) => a.rate - b.rate)
    .map((row) => {
      const cgst = round2(row.tax / 2);
      return { ...row, cgst, sgst: round2(row.tax - cgst) };
    });
}

export function reportSheets(report: HmsSalesReport): WorkbookSheet[] {
  const n = toNumber;
  const { totals, purchases, pharmacy } = report;
  const inputTax = n(purchases.tax);
  return [
    {
      name: 'Summary',
      rows: [
        ['Bills', n(totals.bills)],
        ['Billed', n(totals.billed)],
        ['Discount given', n(totals.discount)],
        ['Collected in this period', n(report.collected)],
        ['Still pending on these bills', n(totals.due)],
        ['Medicine sales, without tax', n(pharmacy.sales)],
        ['Cost of medicine sold', n(pharmacy.cost)],
        ['Medicine profit', round2(n(pharmacy.sales) - n(pharmacy.cost))],
      ].map(([Item, Amount]) => ({ Item, Amount })),
    },
    { name: 'Day by day', rows: report.daily.map((row) => ({ Date: row.day, Bills: n(row.bills), Billed: n(row.billed), Collected: n(row.collected) })) },
    {
      name: 'Day closing',
      rows: report.closing.map((row) => ({
        Staff: row.staff,
        'Paid by': paymentMethodLabel(row.payment_method),
        Receipts: n(row.receipts),
        Collected: n(row.collected),
        Refunded: n(row.refunded),
        Net: round2(n(row.collected) - n(row.refunded)),
      })),
    },
    { name: 'By type', rows: report.types.map((row) => ({ Type: itemTypeLabel(row.item_type), Bills: n(row.bills), Amount: n(row.amount) })) },
    {
      name: 'Doctors',
      rows: report.doctors.map((row) => ({
        Doctor: row.doctor_name, Bills: n(row.bills), Billed: n(row.billed), Consultation: n(row.consultation), Lab: n(row.lab),
        Medicine: n(row.medicine), Prescriptions: n(row.prescriptions), 'Prescriptions filled here': n(row.filled),
      })),
    },
    {
      name: 'Medicines',
      rows: report.medicines.map((row) => ({
        Medicine: row.name, Quantity: n(row.quantity), Unit: row.unit, 'Sales without tax': n(row.sales), Cost: n(row.cost), Profit: n(row.profit),
      })),
    },
    {
      name: 'GST by HSN',
      rows: report.gst.map((row) => {
        const cgst = round2(n(row.tax) / 2);
        return { HSN: row.hsn_code || 'Not entered', 'GST %': n(row.gst_rate), Quantity: n(row.quantity), Taxable: n(row.taxable), CGST: cgst, SGST: round2(n(row.tax) - cgst), 'Total tax': n(row.tax) };
      }),
    },
    {
      name: 'GST summary',
      rows: [
        ...gstByRate(report.gst).map((row) => ({ Item: `Sales at ${row.rate}%`, Taxable: row.taxable, CGST: row.cgst, SGST: row.sgst, IGST: 0, 'Total tax': row.tax })),
        {
          Item: 'Purchases (input tax)', Taxable: n(purchases.taxable), CGST: round2((inputTax - n(purchases.igst)) / 2),
          SGST: round2((inputTax - n(purchases.igst)) / 2), IGST: n(purchases.igst), 'Total tax': inputTax,
        },
      ],
    },
  ];
}
