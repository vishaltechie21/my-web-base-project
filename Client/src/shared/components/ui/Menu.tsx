import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@shared/utils/cn';
import { Button, type ButtonProps, type ButtonVariant } from './Button';

/**
 * A dropdown: a trigger button and a panel that closes on Escape, on a click
 * outside, and when an item inside is chosen.
 *
 * Extracted because that same close-handling had already been written by hand
 * in the toolbar overflow, the column chooser, the export menu and the patient
 * lookup — four copies, and the two that forgot the Escape handler were the
 * reason this exists.
 */
export interface MenuProps {
  /** Text on the trigger. Omit with `icon` for an icon-only trigger. */
  label?: string;
  icon?: string;
  variant?: ButtonVariant;
  size?: ButtonProps['size'];
  align?: 'left' | 'right';
  disabled?: boolean;
  /** Accessible name, required when there is no label. */
  ariaLabel?: string;
  /** Rendered inside the panel. `close` dismisses the menu. */
  children: (close: () => void) => ReactNode;
  className?: string;
  panelClassName?: string;
}

export function Menu({
  label,
  icon,
  variant = 'outline',
  size = 'sm',
  align = 'right',
  disabled = false,
  ariaLabel,
  children,
  className,
  panelClassName,
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={cn('relative', className)} ref={rootRef}>
      <Button
        variant={variant}
        size={size}
        icon={icon}
        iconOnly={!label}
        trailingIcon={label ? 'fa-solid fa-chevron-down' : undefined}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </Button>

      {open && (
        <div
          role="menu"
          className={cn(
            'absolute top-full z-40 mt-1 min-w-44 overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 shadow-xl',
            align === 'right' ? 'right-0' : 'left-0',
            panelClassName
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export interface MenuItemProps {
  label: ReactNode;
  icon?: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}

export function MenuItem({ label, icon, onClick, disabled, destructive }: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        destructive ? 'text-rose-600 hover:bg-rose-50' : 'text-neutral-700 hover:bg-neutral-50'
      )}
    >
      {icon && <i className={cn(icon, 'w-3.5 text-[11px]')} aria-hidden />}
      {label}
    </button>
  );
}

export default Menu;
