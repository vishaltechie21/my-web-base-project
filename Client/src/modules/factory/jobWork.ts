/** Sums for job work papers, the same way the server does them. */

import { toNumber } from '@shared/utils/formatters';
import type { FactoryDocument, FactoryDocumentLine } from './factoryTypes';
import { recipeOf } from './workOrder';

const round3 = (value: number) => Number(value.toFixed(3));

/** A paper of job work has pieces of one product, materials, or both. */
export function splitLines({ lines, data }: FactoryDocument) {
  const isPiece = ({ item_id }: FactoryDocumentLine) => item_id === data.article_id;
  return { pieces: lines.filter(isPiece), materials: lines.filter((line) => !isPiece(line)) };
}

/** What the job worker still has of a line. */
export const leftWith = ({ qty, done = 0 }: FactoryDocumentLine) => Math.max(0, round3(qty - done));

/**
 * How much of each material line was used for so many pieces, by the recipe. The
 * lines of one material are used up one after another, never more than is there.
 */
export function expectedUse(challan: FactoryDocument, worked: number, cameBack: Record<number, string | undefined>): Record<number, number> {
  const standard = new Map(recipeOf(challan).bom.map(({ item_id, qty }) => [item_id, round3(qty * worked)]));
  return Object.fromEntries(
    splitLines(challan).materials.map((line) => {
      const left = Math.max(0, round3(leftWith(line) - toNumber(cameBack[line.line])));
      const used = Math.min(left, standard.get(line.item_id) ?? 0);
      standard.set(line.item_id, round3((standard.get(line.item_id) ?? 0) - used));
      return [line.line, used];
    }),
  );
}

/** What was sent is worth, for the challan. Nothing when the person may not see costs. */
export function valueSent({ movements }: FactoryDocument): number | undefined {
  const sent = movements.filter(({ qty, is_reversal }) => qty > 0 && !is_reversal);
  if (sent.length === 0 || sent.some(({ value }) => value === undefined)) return undefined;
  return sent.reduce((sum, { value = 0 }) => sum + value, 0);
}
