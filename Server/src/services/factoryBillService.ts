/**
 * Bills. The goods have moved already; this is the second step, which writes the bill in
 * Accounts. If it cannot be done yet, the paper stays "to be billed" and nothing is lost.
 */

import { documentKind, type DocumentKindKey } from '../config/factoryKinds.js';
import { gstOf } from '../config/factoryTemplates.js';
import type { OrganizationScope } from '../utils/requestScope.js';
import { ServiceError } from '../utils/serviceHelpers.js';
import { planCreditNote, planSalesBill, planSupplierBill, type BillPaper, type BillPlan } from './factoryBillPlanner.js';
import { call, organizationOf, readSetup } from './factoryDatabase.js';
import { fail, text, type Row } from './factoryInput.js';
import { FactoryRecordService } from './factoryRecordService.js';

const PLANS = { sales_invoice: planSalesBill, credit_note: planCreditNote, purchase_invoice: planSupplierBill };

export class FactoryBillService {
  private static async plan(scope: OrganizationScope, kind: DocumentKindKey, id: string, input: Row): Promise<{ plan: BillPlan; document: Row }> {
    const { bill, label } = documentKind(kind);
    if (!bill) throw new ServiceError(`A ${label.toLowerCase()} has no bill`, 404);
    const [document, { settings }] = await Promise.all([FactoryRecordService.getDocument(scope, kind, id), readSetup(organizationOf(scope))]);
    if (!settings) fail('Set up the factory first, under Settings');
    if (document['status'] === 'cancelled') fail(`${String(document['doc_no'])} is cancelled`);
    if (document['bill']) fail(`${bill.label} already made`);
    return { plan: PLANS[bill.type](document as unknown as BillPaper, gstOf(settings!.data), input), document };
  }

  /** The bill as it would be, with what is still missing. Saves nothing. */
  static async preview(scope: OrganizationScope, kind: DocumentKindKey, id: string, input: Row) {
    const { plan: { date, reference_no, bill, problems } } = await this.plan(scope, kind, id, input);
    return { bill: { ...bill, date, ...(reference_no ? { reference_no } : {}) }, problems };
  }

  static async post(scope: OrganizationScope, kind: DocumentKindKey, id: string, input: Row) {
    const { plan: { problems, ...plan }, document } = await this.plan(scope, kind, id, input);
    if (problems.length > 0) fail(problems.join('. '));
    await call('fn_fac_post_bill', {
      p_org: organizationOf(scope),
      p_actor: scope.actorId,
      p_id: id,
      p_bill: { ...plan, seen_version: document['version'], narration: `${plan.bill.title} of ${String(document['doc_no'])}${plan.bill.against ? ` against ${plan.bill.against.no}` : ''}` },
    });
    return FactoryRecordService.getDocument(scope, kind, id);
  }

  /** The number stays used, as the law wants. */
  static async cancel(scope: OrganizationScope, kind: DocumentKindKey, id: string, reason: unknown) {
    const why = text(reason, 200) || fail('Say why it is cancelled');
    await FactoryRecordService.getDocument(scope, kind, id);
    await call('fn_fac_cancel_bill', { p_org: organizationOf(scope), p_actor: scope.actorId, p_id: id, p_reason: why });
    return FactoryRecordService.getDocument(scope, kind, id);
  }
}
