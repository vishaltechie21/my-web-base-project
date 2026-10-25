import type { SalaryComponent } from '../../types/payroll';
import { extractFormulaVariables } from './expression';

export const SYSTEM_VARIABLES = new Set([
  'CTC',
  'GROSS',
  'BASIC',
  'PAID_DAYS',
  'DAYS_IN_MONTH',
  'LOP_DAYS',
  'OT_HOURS',
  'PRESENT_DAYS',
  'LEAVE_DAYS',
  'HOLIDAYS',
  'WEEKLY_OFFS',
]);

export interface ComponentDependencyItem {
  code: string;
  component: SalaryComponent;
  dependencies: string[];
}

/**
 * Extract dependencies for a salary component
 */
export function getComponentDependencies(comp: SalaryComponent, availableCodes: Set<string>): string[] {
  const deps = new Set<string>();
  const code = comp.code.toUpperCase();

  // Percentage of another component
  if (comp.calc_type === 'percentage' && comp.percentage_of) {
    const parent = comp.percentage_of.toUpperCase();
    if (parent !== 'CTC' && parent !== 'GROSS' && availableCodes.has(parent) && parent !== code) {
      deps.add(parent);
    }
  }

  // Formula dependencies
  if (comp.calc_type === 'formula' && comp.formula) {
    try {
      const vars = extractFormulaVariables(comp.formula);
      for (const v of vars) {
        const upper = v.toUpperCase();
        if (availableCodes.has(upper) && upper !== code) {
          deps.add(upper);
        }
      }
    } catch {
      // If formula syntax error during extraction, let runtime evaluation catch it
    }
  }

  return Array.from(deps);
}

/**
 * Topologically sort components based on calculation dependencies.
 * If circular dependencies exist, throws a descriptive error naming the cycle.
 */
export function resolveCalculationOrder(components: SalaryComponent[]): SalaryComponent[] {
  if (!components || components.length <= 1) {
    return components ? [...components] : [];
  }

  const codeMap = new Map<string, SalaryComponent>();
  const availableCodes = new Set<string>();

  for (const c of components) {
    const upper = c.code.toUpperCase();
    codeMap.set(upper, c);
    availableCodes.add(upper);
  }

  // Build adjacency list: depGraph.get(u) = list of components that depend on u
  const graph = new Map<string, string[]>(); // node -> depends on nodes
  const inDegree = new Map<string, number>();

  for (const code of availableCodes) {
    const comp = codeMap.get(code)!;
    const deps = getComponentDependencies(comp, availableCodes);
    graph.set(code, deps);
    inDegree.set(code, deps.length);
  }

  // Check circular dependencies explicitly using DFS to give exact cycle path
  const visited = new Map<string, 'unvisited' | 'visiting' | 'visited'>();
  for (const code of availableCodes) {
    visited.set(code, 'unvisited');
  }

  const path: string[] = [];
  function detectCycle(node: string): string[] | null {
    visited.set(node, 'visiting');
    path.push(node);

    const deps = graph.get(node) || [];
    for (const dep of deps) {
      if (visited.get(dep) === 'visiting') {
        const cycleStartIndex = path.indexOf(dep);
        const cyclePath = path.slice(cycleStartIndex).concat(dep);
        return cyclePath;
      }
      if (visited.get(dep) === 'unvisited') {
        const cycle = detectCycle(dep);
        if (cycle) return cycle;
      }
    }

    path.pop();
    visited.set(node, 'visited');
    return null;
  }

  for (const code of availableCodes) {
    if (visited.get(code) === 'unvisited') {
      const cycle = detectCycle(code);
      if (cycle) {
        throw new Error(`Circular dependency detected: ${cycle.join(' -> ')}`);
      }
    }
  }

  // Kahn's algorithm or reverse dependency resolution
  // We need components whose dependencies are resolved first!
  const sortedCodes: string[] = [];
  const ready: string[] = [];

  // Dependents map: dep -> components that need dep
  const dependents = new Map<string, string[]>();
  for (const code of availableCodes) {
    dependents.set(code, []);
  }

  for (const [code, deps] of graph.entries()) {
    for (const d of deps) {
      dependents.get(d)?.push(code);
    }
  }

  // Components with 0 dependencies can be evaluated first
  // Use original sort order as tie breaker
  const originalOrder = new Map<string, number>();
  components.forEach((c, idx) => {
    originalOrder.set(c.code.toUpperCase(), c.payslip_order ?? idx);
  });

  for (const [code, degree] of inDegree.entries()) {
    if (degree === 0) {
      ready.push(code);
    }
  }

  ready.sort((a, b) => (originalOrder.get(a) || 0) - (originalOrder.get(b) || 0));

  while (ready.length > 0) {
    const current = ready.shift()!;
    sortedCodes.push(current);

    const dependentList = dependents.get(current) || [];
    for (const dep of dependentList) {
      const currentDegree = (inDegree.get(dep) || 1) - 1;
      inDegree.set(dep, currentDegree);
      if (currentDegree === 0) {
        ready.push(dep);
        ready.sort((a, b) => (originalOrder.get(a) || 0) - (originalOrder.get(b) || 0));
      }
    }
  }

  if (sortedCodes.length !== components.length) {
    throw new Error('Could not resolve calculation order for all components');
  }

  return sortedCodes.map((code) => codeMap.get(code)!);
}
