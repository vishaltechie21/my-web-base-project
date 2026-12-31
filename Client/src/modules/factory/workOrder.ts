/** Works out where the pieces of a work order are, from what the server sends. */

import type { FactoryDocument, FactoryDocumentLine, Recipe, UsedMaterial } from './factoryTypes';
import type { SizeRow } from './components/SizeTable';

/** The recipe a work order was made with. `data` is typed for plain fields only. */
export const recipeOf = ({ data }: { data: unknown }): Recipe => {
  const { route = [], bom = [] } = (data as { recipe?: Partial<Recipe> }).recipe ?? {};
  return { route, bom };
};

export const usedMaterials = ({ data }: FactoryDocument) => (data as unknown as { materials?: UsedMaterial[] }).materials ?? [];

export type BySize = Record<string, number>;

/** How many of each size lie at a place now. */
function waitingAt({ flow = [] }: FactoryDocument, placeId: string): BySize {
  return Object.fromEntries(flow.filter(({ place_id }) => place_id === placeId).map(({ size, waiting }) => [size, waiting]));
}

/** How many of each size are with job workers, or only the ones on one challan. */
function awayFrom({ away = [] }: FactoryDocument, documentId?: string): BySize {
  const total: BySize = {};
  for (const { document_id, size, qty } of away) if (!documentId || document_id === documentId) total[size] = (total[size] ?? 0) + qty;
  return total;
}

/** What was ordered less what is somewhere already. A rejected piece has to be started again. */
export function notStarted(order: FactoryDocument): BySize {
  const away = awayFrom(order);
  return Object.fromEntries(
    order.lines.map(({ size = '', qty }) => {
      const somewhere = (order.flow ?? []).filter((entry) => entry.size === size).reduce((sum, { waiting }) => sum + waiting, away[size] ?? 0);
      return [size, Math.max(0, Number((qty - somewhere).toFixed(3)))];
    }),
  );
}

/** How many of each size can be worked on at a stage: what the stage before has ready. */
export function readyFor(order: FactoryDocument, stageId: string): BySize {
  const { route } = recipeOf(order);
  const index = route.findIndex(({ stage_id }) => stage_id === stageId);
  return index > 0 ? waitingAt(order, route[index - 1].stage_id) : notStarted(order);
}

export const totalOf = (bySize: BySize) => Object.values(bySize).reduce((sum, qty) => sum + qty, 0);

/** The first stage that has something to work on. */
export function firstReadyStage(order: FactoryDocument | null): string {
  if (!order) return '';
  const { route } = recipeOf(order);
  return (route.find(({ stage_id }) => totalOf(readyFor(order, stage_id)) > 0) ?? route[0])?.stage_id ?? '';
}

/** The rows of the work order's progress table. Together they add up to what was ordered. */
export function whereThePiecesAre(order: FactoryDocument) {
  const { route } = recipeOf(order);
  const stages = route.slice(0, -1).map(({ stage_id, name }, index) => ({
    key: stage_id,
    label: `${name} done`,
    note: `Waiting for ${route[index + 1].name}`,
    bySize: waitingAt(order, stage_id),
  }));
  const jobs = [...new Map((order.away ?? []).map((entry) => [entry.document_id, entry])).values()].map(({ document_id, doc_no, job_worker, stage }) => ({
    key: document_id,
    label: `With ${job_worker}`,
    note: `${stage}, ${doc_no}`,
    bySize: awayFrom(order, document_id),
  }));
  return [
    { key: 'none', label: 'Not started', note: route[0] && `Waiting for ${route[0].name}`, bySize: notStarted(order) },
    ...stages,
    ...jobs,
    { key: 'finished', label: 'Finished', note: undefined, bySize: Object.fromEntries(order.lines.map(({ size = '', done = 0 }) => [size, done])) },
  ];
}

/** Rejected pieces of all stages together, by size. */
export function rejectedPieces({ rejects = [] }: FactoryDocument): BySize {
  const total: BySize = {};
  for (const { size, rejected } of rejects) total[size] = (total[size] ?? 0) + rejected;
  return total;
}

/** The sizes used by some lines, in the order the lines have them. */
export const sizesUsed = (lines: Array<{ size?: string }>) => [...new Set(lines.map(({ size }) => size ?? ''))];

type QuantityKey = 'qty' | 'done' | 'planned' | 'rework' | 'rejected';
export function quantityBySize(lines: FactoryDocumentLine[], key: QuantityKey): BySize {
  const total: BySize = {};
  for (const line of lines) total[line.size ?? ''] = (total[line.size ?? ''] ?? 0) + (line[key] ?? 0);
  return total;
}

/** Good, to do again and rejected of one entry. */
export function producedRows(lines: FactoryDocumentLine[]): SizeRow[] {
  const reasons = [...new Set(lines.map(({ reject_reason }) => reject_reason).filter(Boolean))].join(', ');
  const rows = ([['qty', 'Good'], ['rework', 'Do again'], ['rejected', 'Rejected']] as const).map(([key, label]) => ({
    key,
    label,
    note: key === 'qty' ? undefined : reasons,
    bySize: quantityBySize(lines, key),
    isStrong: key === 'qty',
  }));
  return rows.filter(({ key, bySize }) => key === 'qty' || totalOf(bySize) > 0);
}
