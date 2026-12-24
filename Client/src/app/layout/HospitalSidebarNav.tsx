import React, { useState, useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

interface MenuItem {
  to: string;
  label: string;
  shortcut?: string;
  badge?: string;
  icon?: string;
}

interface MenuSection {
  id: string;
  title: string;
  icon: string;
  items: MenuItem[];
}

const HOSPITAL_SECTIONS: MenuSection[] = [
  {
    id: 'front_desk',
    title: 'FRONT DESK',
    icon: 'fa-solid fa-bell-concierge',
    items: [
      { to: '/hospital/dashboard', label: 'Dashboard', shortcut: 'F2', icon: 'fa-solid fa-gauge-high' },
      { to: '/hospital/appointments/today', label: "Today's Queue", shortcut: 'F3', icon: 'fa-solid fa-list-check' },
      { to: '/hospital/patients/new', label: 'Register Patient', shortcut: 'F4', icon: 'fa-solid fa-user-plus' },
      { to: '/hospital/appointments', label: 'Appointments', shortcut: 'F5', icon: 'fa-solid fa-calendar-check' },
      { to: '/hospital/appointments/calendar', label: 'Calendar View', icon: 'fa-solid fa-calendar-days' }
    ]
  },
  {
    id: 'patients',
    title: 'PATIENTS',
    icon: 'fa-solid fa-hospital-user',
    items: [
      { to: '/hospital/patients', label: 'All Patients', icon: 'fa-solid fa-users' },
      { to: '/hospital/prescriptions', label: 'Prescriptions', icon: 'fa-solid fa-file-prescription' },
      { to: '/hospital/prescriptions/follow-ups', label: 'Follow-ups Due', icon: 'fa-solid fa-calendar-plus' }
    ]
  },
  {
    id: 'clinical',
    title: 'DOCTORS & DEPARTMENTS',
    icon: 'fa-solid fa-user-doctor',
    items: [
      { to: '/hospital/doctors', label: 'Doctors', icon: 'fa-solid fa-stethoscope' },
      { to: '/hospital/departments', label: 'Departments', icon: 'fa-solid fa-sitemap' }
    ]
  },
  {
    id: 'laboratory',
    title: 'LABORATORY',
    icon: 'fa-solid fa-flask-vial',
    items: [
      { to: '/hospital/lab/worklist', label: 'Worklist', shortcut: 'F7', icon: 'fa-solid fa-microscope' },
      { to: '/hospital/lab/orders', label: 'Lab Orders', icon: 'fa-solid fa-vial-circle-check' },
      { to: '/hospital/lab/tests', label: 'Test Catalog', icon: 'fa-solid fa-list-ul' }
    ]
  },
  {
    id: 'pharmacy',
    title: 'PHARMACY & STOCK',
    icon: 'fa-solid fa-pills',
    items: [
      { to: '/hospital/pharmacy/dispense', label: 'Dispense', shortcut: 'F8', icon: 'fa-solid fa-prescription-bottle-medical' },
      { to: '/hospital/pharmacy/items', label: 'Item Master', icon: 'fa-solid fa-boxes-stacked' },
      { to: '/hospital/pharmacy/low-stock', label: 'Low Stock', icon: 'fa-solid fa-triangle-exclamation' },
      { to: '/hospital/pharmacy/expiring', label: 'Expiring Soon', icon: 'fa-solid fa-hourglass-end' },
      { to: '/hospital/pharmacy/movements', label: 'Stock Ledger', icon: 'fa-solid fa-right-left' }
    ]
  },
  {
    id: 'billing',
    title: 'BILLING',
    icon: 'fa-solid fa-file-invoice-dollar',
    items: [
      { to: '/hospital/billing/invoices', label: 'Invoices', shortcut: 'F9', icon: 'fa-solid fa-receipt' },
      { to: '/hospital/billing/outstanding', label: 'Outstanding', icon: 'fa-solid fa-hand-holding-dollar' },
      { to: '/hospital/billing/summary', label: 'Revenue Summary', icon: 'fa-solid fa-chart-line' }
    ]
  }
];

export interface HospitalSidebarNavProps {
  onNavigate?: () => void;
  isMobile?: boolean;
}

export const HospitalSidebarNav: React.FC<HospitalSidebarNavProps> = ({
  onNavigate,
  isMobile = false
}) => {
  const location = useLocation();
  const [filterText, setFilterText] = useState('');

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    front_desk: true,
    patients: true,
    clinical: false,
    laboratory: true,
    pharmacy: false,
    billing: true
  });

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const collapseAll = () => {
    setOpenSections({});
  };

  const expandAll = () => {
    const all: Record<string, boolean> = {};
    HOSPITAL_SECTIONS.forEach((s) => {
      all[s.id] = true;
    });
    setOpenSections(all);
  };

  const filteredSections = useMemo(() => {
    if (!filterText.trim()) return HOSPITAL_SECTIONS;
    const q = filterText.toLowerCase().trim();

    return HOSPITAL_SECTIONS.map((sec) => {
      const matchingItems = sec.items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.shortcut && item.shortcut.toLowerCase().includes(q))
      );
      if (matchingItems.length > 0 || sec.title.toLowerCase().includes(q)) {
        return {
          ...sec,
          items: matchingItems.length > 0 ? matchingItems : sec.items
        };
      }
      return null;
    }).filter(Boolean) as MenuSection[];
  }, [filterText]);

  return (
    <aside
      className={`flex flex-col h-full bg-white border-r border-neutral-200/80 select-none ${
        isMobile ? 'w-full' : 'w-72'
      }`}
    >
      {/* Workspace Header Badge */}
      <div className="shrink-0 border-b border-neutral-200/80 px-4 py-3 bg-gradient-to-r from-neutral-50 via-white to-neutral-50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <i className="fa-solid fa-house-medical text-xs" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Workspace
              </div>
              <div className="text-xs font-bold text-neutral-900">Hospital</div>
            </div>
          </div>
          <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-600">
            OPD
          </span>
        </div>

        {/* Quick Menu Filter Input */}
        <div className="relative mt-2.5">
          <i className="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter menu... (Press /)"
            className="w-full rounded-md border border-neutral-200 bg-white py-1 pl-7 pr-2 text-xs text-neutral-800 placeholder-neutral-400 focus:border-primary focus:outline-none"
          />
          {filterText && (
            <button
              onClick={() => setFilterText('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 hover:text-neutral-600"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          )}
        </div>

        {/* Collapse / Expand toggle button */}
        <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500">
          <button
            onClick={() => {
              const anyOpen = Object.values(openSections).some(Boolean);
              if (anyOpen) collapseAll();
              else expandAll();
            }}
            className="hover:text-primary transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-angles-up text-[9px] mr-1" />
            <span>Collapse / Expand all</span>
          </button>
        </div>
      </div>

      {/* Accordion Menu List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1 custom-scrollbar">
        {filteredSections.map((section) => {
          const isOpen = filterText.trim() ? true : !!openSections[section.id];
          return (
            <div key={section.id} className="rounded-lg overflow-hidden">
              {/* Section Header Button */}
              <button
                type="button"
                onClick={() => toggleSection(section.id)}
                className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-bold transition-colors cursor-pointer rounded-md ${
                  isOpen
                    ? 'text-neutral-900 bg-neutral-100/70'
                    : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <i className={`${section.icon} text-[11px] text-neutral-400 w-4 text-center`} />
                  <span className="truncate text-[11px] tracking-wider uppercase">
                    {section.title}
                  </span>
                </div>
                <i
                  className={`fa-solid fa-chevron-down text-[9px] text-neutral-400 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Sub-menu items */}
              {isOpen && (
                <div className="ml-3 border-l border-neutral-200/70 pl-2 py-1 space-y-0.5">
                  {section.items.map((item) => {
                    const isActive = location.pathname === item.to;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={onNavigate}
                        className={`flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-primary/10 text-primary font-bold'
                            : 'text-neutral-600 hover:bg-neutral-100/60 hover:text-neutral-900'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          {item.icon && (
                            <i
                              className={`${item.icon} text-[10px] ${
                                isActive ? 'text-primary' : 'text-neutral-400'
                              } w-3 text-center`}
                            />
                          )}
                          <span className="truncate">{item.label}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.badge && (
                            <span className="rounded bg-primary/10 px-1 py-0.2 text-[9px] font-bold text-primary">
                              {item.badge}
                            </span>
                          )}
                          {item.shortcut && (
                            <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[9px] font-mono text-neutral-500">
                              {item.shortcut}
                            </span>
                          )}
                        </div>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

export default HospitalSidebarNav;
