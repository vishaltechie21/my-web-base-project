import { useQuery } from '@tanstack/react-query';
import { usePermissions } from '@core/auth/permissions-context';
import { DynamicSelect } from '@shared/components/ui/DynamicSelect';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import InventoryItemFormModal from '@hospital/pharmacy/components/InventoryItemFormModal';
import type { HmsInventoryItem } from '@hospital/types';
import type { RecordSelectProps } from './types';

const ITEMS_KEY = ['hms-inventory-items'] as const;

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
    queryFn: hospitalPharmacyApi.allItems,
  });
  const loaded = query.data ?? [];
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
      renderForm={({ record, ...form }) => <InventoryItemFormModal open item={record} {...form} />}
    />
  );
}
