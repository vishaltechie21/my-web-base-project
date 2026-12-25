/**
 * React Query hooks for the IPD module, built on the shared factory.
 *
 * Wards and beds are ordinary CRUD. Admissions are not: a stay is created,
 * moved and closed, never edited or deleted, so only `list`, `getById` and
 * `create` are wired — `createCrudHooks` makes the rest optional precisely
 * for cases like this. Transfer and discharge are mutations of their own
 * below, because each needs to invalidate the bed lists too: moving a patient
 * changes which beds read as occupied.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createCrudHooks } from '@shared/hooks/createCrudHooks'
import {
  hospitalAdmissionApi,
  hospitalBedApi,
  hospitalWardApi,
} from '@shared/api/hospitalIpdApi'
import type {
  HmsAdmission,
  HmsAdmissionListQuery,
  HmsBed,
  HmsBedListQuery,
  HmsWard,
  HmsWardListQuery,
} from '@hospital/ipd/types'

export const wardQueries = createCrudHooks<HmsWard, HmsWardListQuery>(
  'hms-wards',
  hospitalWardApi
)

export const bedQueries = createCrudHooks<HmsBed, HmsBedListQuery>('hms-beds', hospitalBedApi)

export const admissionQueries = createCrudHooks<HmsAdmission, HmsAdmissionListQuery>(
  'hms-admissions',
  hospitalAdmissionApi
)

/**
 * Everything occupancy touches, invalidated together.
 *
 * An admission, transfer or discharge changes three things at once: the
 * admission, the bed it left and the bed it went to, and the ward totals that
 * count them. Invalidating only the admissions list would leave a bed board
 * on screen showing a patient in a bed they have just left.
 */
function useOccupancyInvalidation() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: admissionQueries.keys.all })
    void client.invalidateQueries({ queryKey: bedQueries.keys.all })
    void client.invalidateQueries({ queryKey: wardQueries.keys.all })
  }
}

export function useAdmitPatient() {
  const invalidate = useOccupancyInvalidation()
  return useMutation({
    mutationFn: (body: Partial<HmsAdmission>) => hospitalAdmissionApi.create(body),
    onSuccess: invalidate,
  })
}

export function useTransferPatient() {
  const invalidate = useOccupancyInvalidation()
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string
      to_bed_id: string
      reason?: string
    }) => hospitalAdmissionApi.transfer(id, body),
    onSuccess: invalidate,
  })
}

export function useAssignBed() {
  const invalidate = useOccupancyInvalidation()
  return useMutation({
    mutationFn: ({ id, bedId }: { id: string; bedId: string }) =>
      hospitalAdmissionApi.assignBed(id, bedId),
    onSuccess: invalidate,
  })
}

export function useDischargePatient() {
  const invalidate = useOccupancyInvalidation()
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string
      discharged_at?: string
      status?: string
      discharge_notes?: string
      diagnosis?: string
    }) => hospitalAdmissionApi.discharge(id, body),
    onSuccess: invalidate,
  })
}
