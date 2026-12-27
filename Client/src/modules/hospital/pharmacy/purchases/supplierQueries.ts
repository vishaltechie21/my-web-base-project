import { useQuery, type QueryClient } from '@tanstack/react-query';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import { stockChanged } from '../counter/useCounterCatalog';

export const SUPPLIERS_KEY = ['hms-suppliers'];
export const PURCHASES_KEY = ['hms-purchases'];

export const useSuppliers = () => useQuery({ queryKey: SUPPLIERS_KEY, queryFn: hospitalPharmacyApi.suppliers });

/** A bill or return changes the stock, the bill list and what the supplier is owed. */
export function refreshAfterPurchase(client: QueryClient) {
  stockChanged(client);
  void client.invalidateQueries({ queryKey: SUPPLIERS_KEY });
  void client.invalidateQueries({ queryKey: PURCHASES_KEY });
}
