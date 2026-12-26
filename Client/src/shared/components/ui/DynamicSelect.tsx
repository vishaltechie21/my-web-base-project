import { useState, type ReactNode } from 'react';
import {
  CreatableSelect,
  type CreatableSelectOption,
  type CreatableSelectProps,
} from './CreatableSelect';
import { FormSurfaceContext } from './form-surface';

/** What the add / edit modal is handed. */
export interface DynamicSelectFormProps<T> {
  /** Null while adding, the record being changed while editing. */
  record: T | null;
  onClose: () => void;
  /** Call with what the server returned; the field selects it and closes. */
  onSaved: (saved: T) => void;
}

export interface DynamicSelectProps<T extends { id: string }>
  extends Omit<
    CreatableSelectProps,
    'options' | 'onChange' | 'onAddNew' | 'onEditOption' | 'onCreateInline' | 'onEditInline'
  > {
  items: T[];
  toOption: (item: T) => Omit<CreatableSelectOption, 'value'>;
  /** What `value` holds. Defaults to the record id. */
  getValue?: (item: T) => string;
  /** `item` is null when the field is cleared. */
  onChange: (value: string, item: T | null) => void;
  /** Hides "Add new" and the pencils from someone who may not save. */
  canManage?: boolean;
  renderForm: (props: DynamicSelectFormProps<T>) => ReactNode;
  /** A new record that fails this is saved but not selected. */
  canSelect?: (item: T) => boolean;
}

/**
 * A dropdown over records that can be added to and edited in place: the list,
 * an "Add new" button, a pencil on every row, and a modal for both.
 *
 * It knows nothing about any entity. Give it the rows and the form; see the
 * hospital `selects/` folder for one-screen examples.
 */
export function DynamicSelect<T extends { id: string }>({
  items,
  toOption,
  getValue = (item) => item.id,
  onChange,
  canManage = true,
  renderForm,
  canSelect,
  ...rest
}: DynamicSelectProps<T>) {
  const [editing, setEditing] = useState<{ record: T | null } | null>(null);
  // Shown at once, without waiting for the list to be fetched again.
  const [saved, setSaved] = useState<T | null>(null);

  const rows = saved && !items.some((item) => item.id === saved.id) ? [...items, saved] : items;

  const handleSaved = (record: T) => {
    const isNew = !editing?.record;
    setEditing(null);
    if (canSelect && !canSelect(record)) return;
    setSaved(record);
    if (isNew) onChange(getValue(record), record);
  };

  return (
    <>
      <CreatableSelect
        size="md"
        {...rest}
        options={rows.map((item) => ({ ...toOption(item), value: getValue(item) }))}
        onChange={(value) => onChange(value, rows.find((item) => getValue(item) === value) ?? null)}
        onAddNew={canManage ? () => setEditing({ record: null }) : undefined}
        onEditOption={
          canManage
            ? (option) => {
                const record = rows.find((item) => getValue(item) === option.value);
                if (record) setEditing({ record });
              }
            : undefined
        }
      />

      {editing && (
        // React bubbles events out of a portal, so without this the modal's
        // submit would also submit the form this field sits in.
        <div className="contents" onSubmit={(event) => event.stopPropagation()}>
          <FormSurfaceContext.Provider value="dialog">
            {renderForm({
              record: editing.record,
              onClose: () => setEditing(null),
              onSaved: handleSaved,
            })}
          </FormSurfaceContext.Provider>
        </div>
      )}
    </>
  );
}

export default DynamicSelect;
