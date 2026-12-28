import { useQuery } from '@tanstack/react-query'
import { SubscriptionService } from './subscriptionService'

/** Active plans and add-ons, as offered when a subscription is set up. */
export function useSubscriptionCatalog() {
  return useQuery({
    queryKey: ['subscription-catalog', 'active'],
    queryFn: async () => {
      const [plans, addons] = await Promise.all([
        SubscriptionService.getPlanTemplates(false),
        SubscriptionService.getAddonModules(false),
      ])
      return { plans, addons: addons.filter((addon) => addon.is_active) }
    },
    staleTime: 30_000,
  })
}
