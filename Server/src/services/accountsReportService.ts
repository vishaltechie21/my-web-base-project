/** The entries behind the Accounts reports. Only posted vouchers count. */
import { supabase } from '../config/database.js';
import { readDay, readPeriod } from '../utils/reportPeriod.js';
import { ServiceError, readAllRows } from '../utils/serviceHelpers.js';
import type { AccLedgerType } from '../types/accounts.js';
import { ageParty, type PartyAge, type PartyEntry } from './accountsAgeing.js';
import type { AccountsScope } from './accountsService.js';

type Query = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const VOUCHER_COLUMNS =
  'id, voucher_date, voucher_type, voucher_no, reference_no, narration, lines:acc_voucher_lines(line_no, dr_cr, amount, ledger:acc_ledgers(id, name, type))';

export interface AccReportVoucher {
  id: string;
  voucher_date: string;
  voucher_type: string;
  voucher_no: string;
  reference_no: string | null;
  narration: string | null;
  lines: Array<{ line_no: number; dr_cr: 'DR' | 'CR'; amount: number; ledger: { id: string; name: string; type: AccLedgerType } }>;
}

export type AccPartyAgeRow = PartyAge & { ledger_id: string; name: string };

export class AccountsReportService {
  /** Every voucher of a period with its lines, oldest first; or only those that touch one ledger. */
  static async vouchers(scope: AccountsScope, query: Query): Promise<AccReportVoucher[]> {
    const { from, to } = readPeriod(query);
    const ledgerId = query['ledger_id'];
    if (ledgerId !== undefined && !(typeof ledgerId === 'string' && UUID.test(ledgerId))) throw new ServiceError('Choose a ledger');

    const rows = await readAllRows<AccReportVoucher>((first, last) => {
      let request = supabase
        .from('acc_vouchers')
        .select(ledgerId ? `${VOUCHER_COLUMNS}, match:acc_voucher_lines!inner(ledger_id)` : VOUCHER_COLUMNS)
        .eq('organization_id', scope.organizationId)
        .eq('status', 'posted')
        .eq('is_cancelled', false)
        .gte('voucher_date', from)
        .lte('voucher_date', to);
      if (ledgerId) request = request.eq('match.ledger_id', ledgerId);
      return request.order('voucher_date').order('created_at').order('id').range(first, last);
    });
    return rows.map(({ lines, ...row }) => ({
      id: row.id,
      voucher_date: row.voucher_date,
      voucher_type: row.voucher_type,
      voucher_no: row.voucher_no,
      reference_no: row.reference_no,
      narration: row.narration,
      lines: lines.map((line) => ({ ...line, amount: Number(line.amount) })).sort((a, b) => a.line_no - b.line_no),
    }));
  }

  /** What each customer owes, or each supplier is owed, by the age of the bills. */
  static async ageing(scope: AccountsScope, query: Query): Promise<AccPartyAgeRow[]> {
    const type = query['type'];
    if (type !== 'customer' && type !== 'vendor') throw new ServiceError('Choose customers or suppliers');
    const to = readDay(query['to'], 'The last day');
    const billSide = type === 'customer' ? 'DR' : 'CR';
    const signed = (side: string, amount: unknown) => (side === billSide ? Number(amount) : -Number(amount));

    const [ledgers, lines] = await Promise.all([
      readAllRows<{ id: string; name: string; opening_balance: number; opening_balance_type: string }>((first, last) =>
        supabase
          .from('acc_ledgers')
          .select('id, name, opening_balance, opening_balance_type')
          .eq('organization_id', scope.organizationId)
          .eq('type', type)
          .order('name')
          .order('id')
          .range(first, last)
      ),
      readAllRows<{ ledger_id: string; dr_cr: string; amount: number; voucher: { voucher_date: string } }>((first, last) =>
        supabase
          .from('acc_voucher_lines')
          .select('ledger_id, dr_cr, amount, voucher:acc_vouchers!inner(voucher_date), ledger:acc_ledgers!inner(type)')
          .eq('voucher.organization_id', scope.organizationId)
          .eq('voucher.status', 'posted')
          .eq('voucher.is_cancelled', false)
          .lte('voucher.voucher_date', to)
          .eq('ledger.type', type)
          .order('id')
          .range(first, last)
      ),
    ]);

    const entries = new Map<string, PartyEntry[]>(
      ledgers.map((ledger) => [ledger.id, [{ date: null, amount: signed(ledger.opening_balance_type, ledger.opening_balance) }]])
    );
    for (const line of lines) {
      entries.get(line.ledger_id)?.push({ date: line.voucher.voucher_date, amount: signed(line.dr_cr, line.amount) });
    }
    return ledgers
      .map(({ id, name }) => ({ ledger_id: id, name, ...ageParty(entries.get(id) ?? [], to) }))
      .filter((row) => row.balance !== 0 || row.advance !== 0);
  }
}
