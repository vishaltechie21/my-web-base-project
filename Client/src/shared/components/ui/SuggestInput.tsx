import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { InputHTMLAttributes, KeyboardEvent } from 'react';
import { cn } from '@shared/utils/cn';
import { searchSuggestions, type SuggestIndex } from '@shared/utils/suggestSearch';

interface SuggestInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'list'> {
  value: string;
  onChange: (value: string) => void;
  /** From `buildSuggestIndex`. */
  index: SuggestIndex;
  /** Several entries separated by commas; each one is completed on its own. */
  multiple?: boolean;
}

/** The comma-separated entry the cursor is in. */
function entryAt(value: string, caret: number, multiple: boolean) {
  if (!multiple) return { start: 0, end: value.length, text: value };
  const start = value.lastIndexOf(',', caret - 1) + 1;
  const comma = value.indexOf(',', caret);
  const end = comma === -1 ? value.length : comma;
  return { start, end, text: value.slice(start, end) };
}

/**
 * A text box that completes what is typed. Anything can still be written:
 * the list only offers, and Enter takes the highlighted name.
 *
 * Enter never submits the form from here, so picking a name cannot save a
 * half-filled record. Tab only takes a name chosen with the arrow keys, so
 * moving to the next field never changes what was typed.
 */
export function SuggestInput({
  value,
  onChange,
  index,
  multiple = false,
  className,
  onBlur,
  ...inputProps
}: SuggestInputProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [moved, setMoved] = useState(false);
  const [caret, setCaret] = useState(0);
  /** Where to put the cursor after a pick; a new object each time. */
  const [placed, setPlaced] = useState<{ position: number } | null>(null);

  const entry = entryAt(value, Math.min(caret, value.length), multiple);
  const matches = useMemo(
    () => (open ? searchSuggestions(index, entry.text) : []),
    [open, index, entry.text]
  );
  const showList = matches.length > 0;
  const activeIndex = Math.min(active, matches.length - 1);

  // Runs as the new value is written, before the next key can land.
  useLayoutEffect(() => {
    if (!placed) return;
    inputRef.current?.setSelectionRange(placed.position, placed.position);
  }, [placed]);

  const place = (next: string, position: number) => {
    onChange(next);
    setCaret(position);
    setPlaced({ position });
  };

  const pick = (name: string) => {
    const before = value.slice(0, entry.start) + (entry.start > 0 ? ' ' : '');
    const after = value.slice(entry.end);
    const separator = multiple && !after ? ', ' : '';
    place(before + name + separator + after, before.length + name.length + separator.length);
    setOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // The Enter that confirms a word in a Hindi or other input tool.
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Enter') {
      event.preventDefault();
      if (showList) pick(matches[activeIndex]);
      else if (multiple && entry.text.trim() && entry.end === value.length) {
        const next = `${value.trimEnd()}, `;
        place(next, next.length);
      }
    } else if (event.key === 'Tab') {
      if (showList && moved && !event.shiftKey) pick(matches[activeIndex]);
    } else if (event.key === 'Escape') {
      if (!showList) return;
      // Close the list, not the dialog around it.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!showList) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + matches.length) % matches.length);
      setMoved(true);
    }
  };

  return (
    <div className="relative min-w-0">
      <input
        type="text"
        autoComplete="off"
        {...inputProps}
        ref={inputRef}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={showList ? `${listId}-${activeIndex}` : undefined}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setCaret(event.target.selectionStart ?? event.target.value.length);
          setActive(0);
          setMoved(false);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        onBlur={(event) => {
          setOpen(false);
          onBlur?.(event);
        }}
        className={className}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-lg"
        >
          {matches.map((name, position) => (
            <li
              key={name}
              id={`${listId}-${position}`}
              role="option"
              aria-selected={position === activeIndex}
              // Keeps the focus in the box, so the click lands before it closes.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(name)}
              className={cn(
                'flex cursor-pointer items-center px-2.5 py-1.5 text-xs text-neutral-800 hover:bg-neutral-50 pointer-coarse:min-h-11',
                position === activeIndex && 'bg-primary-50 font-semibold text-primary-800'
              )}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default SuggestInput;
