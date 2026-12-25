/**
 * The modes a record page can be in, and how each is labelled.
 *
 * Kept out of `WorkbenchTabs.tsx` so that file exports only its component:
 * mixing constants into a component module breaks Vite's fast refresh, which
 * is the rule `react-refresh/only-export-components` enforces. The same
 * reason `module-context.ts` sits apart from `ModuleProvider.tsx`.
 */
export type WorkbenchMode = 'entry' | 'search' | 'settings';

export const MODE_META: Record<WorkbenchMode, { label: string; icon: string }> = {
  entry: { label: 'Entry', icon: 'fa-solid fa-pen-to-square' },
  search: { label: 'Search', icon: 'fa-solid fa-magnifying-glass' },
  settings: { label: 'Settings', icon: 'fa-solid fa-sliders' },
};
