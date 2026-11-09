import type { Database } from '../../../../types/db'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface DealModalsProps {
    lead: LeadRow
    showWon: boolean
    setShowWon: (show: boolean) => void
    showLost: boolean
    setShowLost: (show: boolean) => void
    showSiteVisit: boolean
    setShowSiteVisit: (show: boolean) => void
    onRefresh: () => void
}

export default function DealModals(_props: DealModalsProps) {
    return null
}
