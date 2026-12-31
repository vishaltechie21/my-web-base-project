import type { OrganizationPermission } from '@shared/types/user'
import { REPORT_MENUS } from './reportMenus'

/**
 * Every factory screen: its name, where it is, and who may open it. The
 * sidebar, quick search, tab titles, route guard and landing page read this.
 */
export interface FactoryNavItem {
  to: string
  label: string
  icon: string
  /** Any one of these opens the screen. */
  permissions: OrganizationPermission[]
  shortcut?: string
  end?: boolean
  keywords?: string
}

export interface FactoryNavSection {
  id: string
  title: string
  shortLabel: string
  icon: string
  items: FactoryNavItem[]
}

type PermissionCheck = (permission: OrganizationPermission) => boolean

const VIEW: OrganizationPermission[] = ['access_factory', 'manage_factory_store', 'manage_factory_production', 'manage_factory_orders', 'manage_factory_dispatch', 'manage_factory_wages', 'manage_factory']
const DISPATCH: OrganizationPermission[] = ['manage_factory_dispatch', 'manage_factory']
const WAGES: OrganizationPermission[] = ['manage_factory_wages', 'manage_factory']
const MANAGE: OrganizationPermission[] = ['manage_factory']

export const FACTORY_NAV: FactoryNavSection[] = [
  {
    id: 'stock',
    title: 'STOCK & BUYING',
    shortLabel: 'Stock',
    icon: 'fa-solid fa-boxes-stacked',
    items: [
      { to: '/factory/dashboard', label: 'Factory Dashboard', shortcut: 'F2', icon: 'fa-solid fa-gauge-high', end: true, permissions: VIEW, keywords: 'home overview' },
      { to: '/factory/stock', label: 'Stock', shortcut: 'F3', icon: 'fa-solid fa-boxes-stacked', end: true, permissions: VIEW, keywords: 'inventory balance low ledger' },
      { to: '/factory/purchase-orders', label: 'Purchase Orders', shortcut: 'F4', icon: 'fa-solid fa-cart-shopping', end: true, permissions: VIEW, keywords: 'po buy supplier vendor' },
      { to: '/factory/goods-receipts', label: 'Goods Receipts', shortcut: 'F5', icon: 'fa-solid fa-truck-ramp-box', end: true, permissions: VIEW, keywords: 'grn receive inward' },
      { to: '/factory/material-issues', label: 'Material Issues', shortcut: 'F6', icon: 'fa-solid fa-dolly', end: true, permissions: VIEW, keywords: 'outward department consume' },
      { to: '/factory/stock-counts', label: 'Stock Counts', icon: 'fa-solid fa-clipboard-check', end: true, permissions: VIEW, keywords: 'physical verification adjust' },
      { to: '/factory/product-counts', label: 'Product Counts', icon: 'fa-solid fa-list-check', end: true, permissions: VIEW, keywords: 'finished goods opening stock physical' },
    ],
  },
  {
    id: 'production',
    title: 'PRODUCTION',
    shortLabel: 'Making',
    icon: 'fa-solid fa-industry',
    items: [
      { to: '/factory/work-orders', label: 'Work Orders', icon: 'fa-solid fa-clipboard-list', end: true, permissions: VIEW, keywords: 'job card wip plan' },
      { to: '/factory/production', label: 'Work Done', icon: 'fa-solid fa-hammer', end: true, permissions: VIEW, keywords: 'production entry cutting stitching stage reject rework' },
    ],
  },
  {
    id: 'selling',
    title: 'SELLING',
    shortLabel: 'Selling',
    icon: 'fa-solid fa-file-invoice',
    items: [
      { to: '/factory/customer-orders', label: 'Customer Orders', icon: 'fa-solid fa-file-signature', end: true, permissions: VIEW, keywords: 'sales order so buyer' },
      { to: '/factory/dispatches', label: 'Dispatches and Bills', icon: 'fa-solid fa-truck', end: true, permissions: VIEW, keywords: 'send goods gst invoice tax bill delivery challan packing carton label eway e-way transport' },
      { to: '/factory/sales-returns', label: 'Sales Returns', icon: 'fa-solid fa-rotate-left', end: true, permissions: VIEW, keywords: 'credit note came back damaged' },
    ],
  },
  {
    id: 'people',
    title: 'JOB WORK & WAGES',
    shortLabel: 'Wages',
    icon: 'fa-solid fa-people-carry-box',
    items: [
      { to: '/factory/job-work', label: 'Job Work Challans', icon: 'fa-solid fa-truck-fast', end: true, permissions: VIEW, keywords: 'job worker outside send gate pass delivery challan' },
      { to: '/factory/job-work-receipts', label: 'Job Work Receipts', icon: 'fa-solid fa-truck-arrow-right', end: true, permissions: VIEW, keywords: 'job worker return receive back' },
      { to: '/factory/wages', label: 'Wages', icon: 'fa-solid fa-hand-holding-dollar', end: true, permissions: WAGES, keywords: 'payment piece rate salary advance hisab majdoori' },
    ],
  },
  {
    id: 'reports',
    title: 'REPORTS',
    shortLabel: 'Reports',
    icon: 'fa-solid fa-chart-column',
    items: [
      ...REPORT_MENUS.factory,
      { to: '/factory/reports', label: 'Factory Reports', icon: 'fa-solid fa-file-export', end: true, permissions: DISPATCH, keywords: 'tally export gst hsn gstr ca cost per pair profit' },
    ],
  },
  {
    id: 'setup',
    title: 'LISTS & SETTINGS',
    shortLabel: 'Setup',
    icon: 'fa-solid fa-sliders',
    items: [
      { to: '/factory/materials', label: 'Materials', icon: 'fa-solid fa-layer-group', end: true, permissions: VIEW, keywords: 'items leather sole import excel' },
      { to: '/factory/products', label: 'Products', icon: 'fa-solid fa-cubes', end: true, permissions: VIEW, keywords: 'style article colour size recipe bom' },
      { to: '/factory/workers', label: 'Workers', icon: 'fa-solid fa-user-gear', end: true, permissions: VIEW, keywords: 'karigar labour' },
      { to: '/factory/job-workers', label: 'Job Workers', icon: 'fa-solid fa-people-carry-box', end: true, permissions: VIEW, keywords: 'contractor outside fabricator' },
      { to: '/factory/stages', label: 'Stages', icon: 'fa-solid fa-diagram-next', end: true, permissions: VIEW, keywords: 'process department route' },
      { to: '/factory/stores', label: 'Stores', icon: 'fa-solid fa-warehouse', end: true, permissions: VIEW, keywords: 'godown location place' },
      { to: '/factory/staff', label: 'Staff Logins', icon: 'fa-solid fa-id-badge', end: true, permissions: MANAGE, keywords: 'user password role permission access supervisor' },
      { to: '/factory/settings', label: 'Factory Settings', icon: 'fa-solid fa-gear', end: true, permissions: MANAGE, keywords: 'units categories fields' },
      { to: '/factory/tutorials', label: 'Tutorials', icon: 'fa-solid fa-circle-play', end: true, permissions: VIEW, keywords: 'help video learn training' },
    ],
  },
]

const ALL_ITEMS = FACTORY_NAV.flatMap((section) => section.items)

export const findFactoryPage = (pathname: string) => ALL_ITEMS.find(({ to }) => to === pathname)

export function visibleFactoryNav(hasPermission: PermissionCheck): FactoryNavSection[] {
  return FACTORY_NAV.map((section) => ({
    ...section,
    items: section.items.filter((item) => item.permissions.some(hasPermission)),
  })).filter((section) => section.items.length > 0)
}

export function canOpenFactoryPath(pathname: string, hasPermission: PermissionCheck): boolean {
  return findFactoryPage(pathname)?.permissions.some(hasPermission) ?? false
}

/** The first factory screen this person can use, or null if there is none. */
export function resolveFactoryHome(hasPermission: PermissionCheck): string | null {
  return ALL_ITEMS.find((item) => item.permissions.some(hasPermission))?.to ?? null
}
