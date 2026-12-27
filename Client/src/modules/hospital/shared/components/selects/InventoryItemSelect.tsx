import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import { DynamicSelect, type DynamicSelectFormProps } from '@shared/components/ui/DynamicSelect';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import InventoryItemFormModal from '@hospital/pharmacy/components/InventoryItemFormModal';
import type { HmsInventoryItem } from '@hospital/types';
import type { RecordSelectProps } from './types';

const ITEMS_KEY = ['hms-inventory-items'] as const;

function ItemForm({ record, onClose, onSaved }: DynamicSelectFormProps<HmsInventoryItem>) {
  const client = useQueryClient();
  return (
    <InventoryItemFormModal
      open
      item={record}
      onClose={onClose}
      onSaved={(saved) => {
        void client.invalidateQueries({ queryKey: ITEMS_KEY });
        onSaved(saved);
      }}
    />
  );
}

export default function InventoryItemSelect({
  initialItem,
  onChange,
  ...props
}: RecordSelectProps & {
  /** Offered even when it is past the first page of items. */
  initialItem?: HmsInventoryItem | null;
  onChange: (itemId: string, item: HmsInventoryItem | null) => void;
}) {
  const canManage = usePermissions().hasPermission('manage_hospital_pharmacy');
  const query = useQuery({
    queryKey: ITEMS_KEY,
    queryFn: () => hospitalPharmacyApi.listItems({ limit: 500, sortBy: 'name', sortOrder: 'asc' }),
  });
  const loaded = query.data?.data ?? [];
  const items =
    initialItem && !loaded.some((row) => row.id === initialItem.id)
      ? [initialItem, ...loaded]
      : loaded;

  return (
    <DynamicSelect<HmsInventoryItem>
      placeholder={query.isPending ? 'Loading items...' : 'Select an item'}
      addLabel="Add item"
      {...props}
      items={items}
      toOption={(item) => ({ label: item.name, sublabel: item.manufacturer ?? undefined })}
      onChange={onChange}
      canManage={canManage}
      renderForm={(form) => <ItemForm {...form} />}
    />
  );
}
