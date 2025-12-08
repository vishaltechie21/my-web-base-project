import { useState, useEffect } from 'react'
import type { LeadUnitSummary, UnitReleaseRequestWithRelations } from '../../types/unitRelease'
import type { CrmUserProfile } from '../../types/user'
import type { Database } from '../../../supabase/types/database.types'
import { formatDate, formatDatePreserveInput } from '../../utils/dateFormat'
import { QuotationService } from '../../services/quotationService'
import { SaleService } from '../../services/saleService'

type LeadRow = Database['public']['Tables']['leads']['Row']

const STATUS_STYLES: Record<
  LeadUnitSummary['status'],
  { badge: string; text: string }
> = {
  available: {
    badge: 'bg-success text-white',
    text: 'text-success'
  },
  sold: {
    badge: 'bg-error text-white',
    text: 'text-error'
  },
  hold: {
    badge: 'bg-warning text-white',
    text: 'text-warning'
  },
  strong_hold: {
    badge: 'bg-chart-purple text-white',
    text: 'text-chart-purple'
  }
}

const STATUS_LABELS: Record<LeadUnitSummary['status'], string> = {
  available: 'Available',
  sold: 'Sold',
  hold: 'Hold',
  strong_hold: 'Strong Hold'
}

interface LeadUnitHoldCardProps {
  lead: LeadRow
  profile: CrmUserProfile | null
  hasInventoryFeature: boolean
  units: LeadUnitSummary[]
  requests: UnitReleaseRequestWithRelations[]
  loading: boolean
  onRequestRelease: (unit: LeadUnitSummary) => void
}

const STATUS_BADGE_MAP: Record<
  UnitReleaseRequestWithRelations['status'],
  { text: string; classes: string }
> = {
  requested: { text: 'Pending', classes: 'bg-warning-light text-warning font-semibold' },
  approved: { text: 'Approved', classes: 'bg-success-light text-success font-semibold' },
  rejected: { text: 'Rejected', classes: 'bg-error-light text-error font-semibold' },
  cancelled: { text: 'Cancelled', classes: 'bg-neutral-100 text-neutral-600 font-semibold' }
}

export default function LeadUnitHoldCard({
  lead,
  profile,
  hasInventoryFeature,
  units,
  requests,
  loading,
  onRequestRelease
}: LeadUnitHoldCardProps) {
  const [quotationData, setQuotationData] = useState<{
    unitPrices: Map<string, number> // Map<plotId, unitPrice>
    expiryDate: string | null
  }>({ unitPrices: new Map(), expiryDate: null })
  const [saleData, setSaleData] = useState<{
    unitSoldPrices: Map<string, number> // Map<plotId, soldPrice>
  }>({ unitSoldPrices: new Map() })
  const [loadingQuotation, setLoadingQuotation] = useState(false)
  const [loadingSale, setLoadingSale] = useState(false)

  useEffect(() => {
    const loadQuotationData = async () => {
      if (!hasInventoryFeature || !lead.id) return

      setLoadingQuotation(true)
      try {
        const latestQuotation = await QuotationService.getLatestQuotation(lead.id)
        if (latestQuotation && latestQuotation.items) {
          // Map quotation items to unit prices
          const unitPricesMap = new Map<string, number>()
          latestQuotation.items.forEach(item => {
            if (item.plot_id && item.unit_price) {
              unitPricesMap.set(item.plot_id, Number(item.unit_price))
            }
          })
          setQuotationData({
            unitPrices: unitPricesMap,
            expiryDate: latestQuotation.expiry_date
          })
        } else {
          // No quotation found
          setQuotationData({ unitPrices: new Map(), expiryDate: null })
        }
      } catch (error) {
        console.error('Error loading quotation data:', error)
        setQuotationData({ unitPrices: new Map(), expiryDate: null })
      } finally {
        setLoadingQuotation(false)
      }
    }

    void loadQuotationData()
  }, [lead.id, hasInventoryFeature])

  useEffect(() => {
    const loadSaleData = async () => {
      if (!hasInventoryFeature || !lead.id) return

      setLoadingSale(true)
      try {
        const leadSale = await SaleService.getLeadSale(lead.id)
        if (leadSale && leadSale.items) {
          // Map sale items to unit sold prices
          const unitSoldPricesMap = new Map<string, number>()
          leadSale.items.forEach(item => {
            if (item.plot_id && item.sold_price) {
              unitSoldPricesMap.set(item.plot_id, Number(item.sold_price))
            }
          })
          setSaleData({
            unitSoldPrices: unitSoldPricesMap
          })
        } else {
          // No sale found
          setSaleData({ unitSoldPrices: new Map() })
        }
      } catch (error) {
        console.error('Error loading sale data:', error)
        setSaleData({ unitSoldPrices: new Map() })
      } finally {
        setLoadingSale(false)
      }
    }

    void loadSaleData()
  }, [lead.id, hasInventoryFeature])

  if (!hasInventoryFeature) {
    return null
  }

  const canRequestRelease = profile?.role === 'agent' && lead.assigned_to === profile?.id

  const requestsByPlot = requests.reduce<Record<string, UnitReleaseRequestWithRelations[]>>(
    (map, request) => {
      if (!map[request.plot_id]) {
        map[request.plot_id] = []
      }
      map[request.plot_id].push(request)
      return map
    },
    {}
  )

  const renderUnitCard = (unit: LeadUnitSummary) => {
    const statusStyle = STATUS_STYLES[unit.status]
    const unitRequests = requestsByPlot[unit.id] ?? []
    const hasPendingRequest = unitRequests.some(request => request.status === 'requested')
    const disableRequestButton = !canRequestRelease || unit.status === 'available' || hasPendingRequest || unit.status === 'sold'
    
    // Check if unit is sold - show sold price instead of quotation amount
    const isSold = unit.status === 'sold'
    const soldPrice = saleData.unitSoldPrices.get(unit.id)
    const quotationPrice = quotationData.unitPrices.get(unit.id)
    const quotationExpiry = quotationData.expiryDate
    const isExpired = quotationExpiry ? new Date(quotationExpiry) < new Date() : false

    return (
      <div key={unit.id} className="border border-neutral-200 rounded-lg p-4 bg-white shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-lg font-semibold text-neutral-900">{unit.plotNumber}</p>
            <span className={`inline-flex mt-1 px-3 py-1 rounded-full text-xs font-semibold ${statusStyle.badge}`}>
              {STATUS_LABELS[unit.status]}
            </span>
          </div>
          <div className="text-right text-sm text-neutral-500">
            {unit.projectName && <p className="font-medium text-neutral-700">{unit.projectName}</p>}
            {unit.blockName && <p>{unit.blockName}</p>}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 text-sm text-neutral-600">
          <p>
            Hold By:{' '}
            <span className="font-semibold text-neutral-800">{unit.holdBy || 'Not Assigned'}</span>
          </p>
          <p>
            Hold Till:{' '}
            <span className="font-semibold text-neutral-800">
              {unit.holdValidTill ? formatDatePreserveInput(unit.holdValidTill) : 'Not Set'}
            </span>
          </p>
          {/* Show sold price if unit is sold, otherwise show quotation amount */}
          {isSold && soldPrice !== undefined && (
            <p>
              Sold Price:{' '}
              <span className="font-semibold text-success">
                ₹{soldPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </p>
          )}
          {!isSold && quotationPrice !== undefined && (
            <>
              <p>
                Quotation Amount:{' '}
                <span className="font-semibold text-primary">
                  ₹{quotationPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </p>
              {quotationExpiry && (
                <p className={isExpired ? 'text-error' : ''}>
                  Quotation Expiry:{' '}
                  <span className="font-semibold">
                    {formatDatePreserveInput(quotationExpiry)} {isExpired && '(Expired)'}
                  </span>
                </p>
              )}
            </>
          )}
        </div>
        {hasPendingRequest && (
          <div className="mt-3 rounded-lg bg-warning-light/60 border border-warning-light px-3 py-2 text-warning text-xs font-semibold">
            Pending release request awaiting manager approval
          </div>
        )}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => onRequestRelease(unit)}
            disabled={disableRequestButton}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              disableRequestButton
                ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
                : 'bg-primary text-white hover:bg-primary-dark'
            }`}
          >
            Request Release
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-neutral-800 flex items-center">
          <i className="fas fa-unlock text-primary mr-3"></i>
          Unit Holds
        </h2>
        {loading && (
          <div className="flex items-center text-sm text-neutral-500">
            <i className="fas fa-spinner fa-spin mr-2" />
            Loading
          </div>
        )}
      </div>
      {units.length === 0 ? (
        <div className="text-center py-6 text-neutral-500 text-sm">
          This lead has no associated units yet.
        </div>
      ) : (
        <div className="space-y-4">{units.map(renderUnitCard)}</div>
      )}
      {!canRequestRelease && (
        <p className="mt-4 text-xs text-neutral-500">
          Only the assigned agent can create unit release requests.
        </p>
      )}
    </div>
  )
}

