import { useEffect, useRef } from 'react';
import { cn } from '@shared/utils/cn';

/**
 * The search box for a record list.
 *
 * Takes Ctrl+F (Cmd+F on a Mac) so the shortcut people already reach for
 * lands in this box instead of the browser's own find bar — which, on a
 * server-paged list, would only search the rows that happen to be on screen.
 */
export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Bind Ctrl+F / Cmd+F to focus this box. */
  captureShortcut?: boolean;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search',
  captureShortcut = true,
  className,
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!captureShortcut) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [captureShortcut]);

  return (
    <div className={cn('relative min-w-0 flex-1', className)}>
      <i
        className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400"
        aria-hidden
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-8 w-full rounded-lg border border-neutral-300 bg-white pl-8 pr-3 text-xs sm:pr-14 text-neutral-800 placeholder-neutral-400 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
      {captureShortcut && !value && (
        <kbd className="pointer-events-none absolute hidden sm:block right-2.5 top-1/2 -translate-y-1/2 rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-neutral-500">
          Ctrl+F
        </kbd>
      )}
    </div>
  );
}

export default SearchInput;
