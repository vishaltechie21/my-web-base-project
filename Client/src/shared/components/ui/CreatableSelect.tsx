import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface CreatableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

export interface CreatableSelectProps {
  options: CreatableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  className?: string;
  /** Label shown on the Add New button (e.g. "Add department"). */
  addLabel?: string;
  /** Quick inline create: return newly created option value to auto-select it. */
  onCreateInline?: (name: string) => Promise<string | void>;
  /** Full modal/page create handler (used when inline creation isn't enough). */
  onAddNew?: () => void;
  /** Quick inline rename/edit for an option. */
  onEditInline?: (option: CreatableSelectOption, newLabel: string) => Promise<void>;
  /** Full modal/page edit handler for an option. */
  onEditOption?: (option: CreatableSelectOption) => void;
  /** Placeholder when search input is visible. */
  searchPlaceholder?: string;
  /** Ties a `<label htmlFor>` to the trigger. */
  id?: string;
  'aria-label'?: string;
  /** `md` matches the height and type size of the text inputs on a form. */
  size?: 'sm' | 'md';
}

export const CreatableSelect: React.FC<CreatableSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Select an option',
  emptyLabel,
  disabled = false,
  className = '',
  addLabel = 'Add new',
  onCreateInline,
  onAddNew,
  onEditInline,
  onEditOption,
  searchPlaceholder = 'Search...',
  id,
  'aria-label': ariaLabel,
  size = 'sm',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingValue, setEditingValue] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.value === value);
  const canCreate = Boolean(onCreateInline || onAddNew);
  const canEdit = Boolean(onEditInline || onEditOption);

  const filtered = options.filter((opt) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      opt.label.toLowerCase().includes(q) ||
      (opt.sublabel?.toLowerCase().includes(q) ?? false)
    );
  });

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setAdding(false);
        setEditingValue(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // The values the arrow keys walk, in the order they are drawn.
  const navigable = [...(emptyLabel ? [''] : []), ...filtered.map((opt) => opt.value)];
  const activeValue = isOpen ? navigable[activeIndex] : undefined;

  // Typing marks the first match, so Enter takes it. Past the "none" row, if any.
  useEffect(() => {
    setActiveIndex(!search.trim() ? -1 : emptyLabel ? 1 : 0);
  }, [isOpen, search, emptyLabel]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const close = () => {
    setIsOpen(false);
    setSearch('');
    setAdding(false);
    setEditingValue(null);
  };

  const pick = (next: string) => {
    onChange(next);
    close();
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const onTrigger = target === triggerRef.current;
    const onSearch = target.dataset.role === 'search';

    if (!isOpen) {
      if (onTrigger && !disabled && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (event.key === 'Escape') {
      // Stop here, or the same press also closes the modal around this field.
      event.preventDefault();
      event.stopPropagation();
      close();
      triggerRef.current?.focus();
    } else if (event.key === 'Tab') {
      close();
    } else if (onTrigger || onSearch) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (navigable.length === 0) return;
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex((index) =>
          index < 0 && step < 0
            ? navigable.length - 1
            : (index + step + navigable.length) % navigable.length
        );
      } else if (event.key === 'Enter') {
        // Never let Enter in the search box submit the surrounding form.
        if (activeValue !== undefined) {
          event.preventDefault();
          pick(activeValue);
        } else if (onSearch) {
          event.preventDefault();
        }
      }
    }
  };

  const handleSaveNew = async () => {
    const trimmed = newName.trim();
    if (!trimmed || !onCreateInline) return;
    setBusy(true);
    try {
      const createdId = await onCreateInline(trimmed);
      if (typeof createdId === 'string' && createdId) {
        onChange(createdId);
      }
      setNewName('');
      setAdding(false);
      setIsOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (option: CreatableSelectOption) => {
    const trimmed = editLabel.trim();
    if (!trimmed || !onEditInline) return;
    setBusy(true);
    try {
      await onEditInline(option, trimmed);
      setEditingValue(null);
      setEditLabel('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={rootRef} onKeyDown={handleKeyDown} className={`relative w-full ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        aria-label={ariaLabel}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setIsOpen((prev) => !prev);
        }}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-white px-3 text-left ${
          size === 'md' ? 'h-[38px] text-sm' : 'h-9 text-xs'
        } transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          isOpen
            ? 'border-primary ring-2 ring-primary/20'
            : 'border-neutral-300 hover:border-primary/50'
        }`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <span className={`truncate ${selected ? 'font-medium text-neutral-900' : 'text-neutral-600'}`}>
          {selected ? selected.label : emptyLabel || placeholder}
        </span>
        <i
          className={`fa-solid fa-chevron-down shrink-0 text-[10px] text-neutral-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-primary' : ''
          }`}
          aria-hidden
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 4, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute left-0 right-0 z-[100] mt-0.5 min-w-[220px] overflow-hidden rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl"
            role="listbox"
          >
            {/* Search box */}
            {(options.length > 4 || search.length > 0) && (
              <div className="mb-1 border-b border-neutral-100 p-1.5">
                <div className="relative">
                  <i className="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400" />
                  <input
                    // On a touch screen this would raise the keyboard over the options.
                    autoFocus={!window.matchMedia('(pointer: coarse)').matches}
                    data-role="search"
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full rounded-lg border border-neutral-200 py-1.5 pl-7 pr-2.5 text-xs outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            {/* Options list */}
            <div ref={listRef} className="max-h-56 overflow-y-auto space-y-0.5">
              {emptyLabel && (
                <button
                  type="button"
                  onClick={() => pick('')}
                  data-active={activeValue === ''}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition data-[active=true]:ring-1 data-[active=true]:ring-primary/40 ${
                    value === ''
                      ? 'bg-primary/10 font-semibold text-primary-700'
                      : 'text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  <span>{emptyLabel}</span>
                  {value === '' && <i className="fa-solid fa-check text-[10px]" />}
                </button>
              )}

              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-neutral-400">
                  No options found
                </div>
              ) : (
                filtered.map((opt) => {
                  const isSelected = opt.value === value;
                  const isEditing = editingValue === opt.value;

                  if (isEditing) {
                    return (
                      <div key={opt.value} className="flex items-center gap-1 rounded-lg bg-neutral-50 p-1">
                        <input
                          autoFocus
                          type="text"
                          value={editLabel}
                          disabled={busy}
                          onChange={(e) => setEditLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveEdit(opt);
                            } else if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingValue(null);
                            }
                          }}
                          className="min-w-0 flex-1 rounded border border-primary/50 bg-white px-2 py-1 text-xs outline-none"
                        />
                        <button
                          type="button"
                          disabled={busy || !editLabel.trim()}
                          onClick={() => void handleSaveEdit(opt)}
                          className="cursor-pointer rounded bg-primary px-2 py-1 text-[10px] font-bold text-white disabled:opacity-50"
                          title="Save"
                        >
                          {busy ? '...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingValue(null)}
                          className="cursor-pointer rounded p-1 text-neutral-400 hover:bg-neutral-200 hover:text-neutral-700"
                          title="Cancel"
                        >
                          <i className="fa-solid fa-xmark text-[10px]" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={opt.value}
                      data-active={activeValue === opt.value}
                      className={`group flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 transition data-[active=true]:ring-1 data-[active=true]:ring-primary/40 ${
                        isSelected
                          ? 'bg-primary/10 text-primary-700'
                          : 'text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => pick(opt.value)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div className={`truncate text-xs ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                          {opt.label}
                        </div>
                        {opt.sublabel && (
                          <div className="truncate text-[10px] text-neutral-400">{opt.sublabel}</div>
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {isSelected && <i className="fa-solid fa-check text-[10px] text-primary" />}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onEditInline) {
                                setEditingValue(opt.value);
                                setEditLabel(opt.label);
                              } else if (onEditOption) {
                                setIsOpen(false);
                                onEditOption(opt);
                              }
                            }}
                            className="cursor-pointer rounded p-1 text-neutral-400 opacity-70 transition hover:bg-white hover:text-primary hover:opacity-100"
                            title={`Edit ${opt.label}`}
                            aria-label={`Edit ${opt.label}`}
                          >
                            <i className="fa-solid fa-pen text-[10px]" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer: Add New */}
            {canCreate && (
              <div className="mt-1 border-t border-neutral-100 pt-1">
                {adding && onCreateInline ? (
                  <div className="flex items-center gap-1 p-1">
                    <input
                      autoFocus
                      type="text"
                      value={newName}
                      disabled={busy}
                      placeholder={`New ${addLabel.replace(/^add\s+/i, '')}...`}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveNew();
                        } else if (e.key === 'Escape') {
                          e.stopPropagation();
                          setAdding(false);
                        }
                      }}
                      className="min-w-0 flex-1 rounded-lg border border-primary/50 bg-white px-2.5 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy || !newName.trim()}
                      onClick={() => void handleSaveNew()}
                      className="cursor-pointer rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
                    >
                      {busy ? '...' : 'Add'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdding(false);
                        setNewName('');
                      }}
                      className="cursor-pointer rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100"
                      aria-label="Cancel add"
                    >
                      <i className="fa-solid fa-xmark text-[10px]" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (onCreateInline) {
                        setAdding(true);
                        setNewName(search.trim());
                      } else if (onAddNew) {
                        setIsOpen(false);
                        onAddNew();
                      }
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-primary-700 transition hover:bg-primary/10"
                  >
                    <i className="fa-solid fa-plus text-[10px]" />
                    <span>{addLabel}</span>
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CreatableSelect;
