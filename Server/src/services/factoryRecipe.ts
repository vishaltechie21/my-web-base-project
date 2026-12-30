/**
 * How a product is made: its sizes, the stages it goes through and the material
 * each piece needs. A work order keeps its own copy, so changing the product later
 * never changes what was already planned, used or paid.
 */

import { round2 } from '../utils/serviceHelpers.js';
import { amount, asRow, fail, isUuid, text, type Row } from './factoryInput.js';

export interface RecipeStage {
  stage_id: string;
  name: string;
  /** Paid to the worker for each good piece. */
  rate: number;
}

export interface RecipeMaterial {
  item_id: string;
  name: string;
  unit: string;
  /** For one piece. */
  qty: number;
  stage_id: string;
}

export interface Recipe {
  route: RecipeStage[];
  bom: RecipeMaterial[];
}

export interface NamedItem {
  id: string;
  name: string;
  unit: string;
}

const MAX_STAGES = 20;
const MAX_MATERIALS = 60;
const MAX_COLOURS = 40;

/** "6, 7, 8" as it is kept on the product. A product without sizes has one, called "". */
export function sizesOf(value: unknown): string[] {
  const sizes = text(value, 500).split(',').map((size) => size.trim().slice(0, 20)).filter(Boolean);
  return sizes.length > 0 ? [...new Set(sizes)] : [''];
}

const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.map(asRow) : []);

/** The materials a form names, so the service can look them up in one query. */
export const recipeItemIds = (input: Row): string[] => [
  ...new Set(rowsOf(input['bom']).map((row) => row['item_id']).filter(isUuid)),
];

export function recipeFrom(input: Row, stages: Map<string, string>, materials: Map<string, NamedItem>): Recipe {
  const route = rowsOf(input['route']);
  const bom = rowsOf(input['bom']);
  if (route.length > MAX_STAGES) fail(`Use at most ${MAX_STAGES} stages`);
  if (bom.length > MAX_MATERIALS) fail(`Use at most ${MAX_MATERIALS} materials`);

  const steps = route.map((row, index): RecipeStage => {
    const stageId = String(row['stage_id']);
    const name = stages.get(stageId) ?? fail(`Stage ${index + 1}: choose the stage`);
    return { stage_id: stageId, name, rate: round2(amount(row['rate'], `${name}: rate`)) };
  });
  const stageIds = new Set(steps.map(({ stage_id }) => stage_id));
  if (stageIds.size < steps.length) fail('Each stage can be used only once');

  const seen = new Set<string>();
  const needs = bom.map((row, index): RecipeMaterial => {
    const item = materials.get(String(row['item_id'])) ?? fail(`Material ${index + 1}: choose the material`);
    const stageId = String(row['stage_id']);
    if (!stageIds.has(stageId)) fail(`${item.name}: choose the stage that uses it`);
    const key = `${item.id}|${stageId}`;
    if (seen.has(key)) fail(`${item.name} is listed twice for the same stage`);
    seen.add(key);
    const qty = amount(row['qty'], `${item.name}: quantity`, 4);
    if (qty === 0) fail(`${item.name}: enter how much one piece needs`);
    return { item_id: item.id, name: item.name, unit: item.unit, qty, stage_id: stageId };
  });
  return { route: steps, bom: needs };
}

/** Colours of a product. An id is a colour that exists already and may be renamed. */
export function coloursFrom(value: unknown): Array<{ id?: string; name: string }> {
  const rows = rowsOf(value)
    .map((row) => ({ name: text(row['name'], 40), ...(isUuid(row['id']) ? { id: row['id'] } : {}) }))
    .filter(({ name }) => name);
  if (rows.length > MAX_COLOURS) fail(`Use at most ${MAX_COLOURS} colours`);
  const names = new Set<string>();
  for (const { name } of rows) {
    if (names.has(name.toLowerCase())) fail(`${name} is listed twice`);
    names.add(name.toLowerCase());
  }
  return rows;
}
