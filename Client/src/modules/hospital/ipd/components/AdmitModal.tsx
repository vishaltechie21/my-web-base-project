/**
 * Admit a patient.
 *
 * The bed is optional: a patient can be admitted while every bed is full and
 * given one later from the bed board. The server rejects a bed that was taken
 * between this list loading and the form being submitted, so the list below
 * is a convenience, not a guarantee.
 */
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import { Modal, ModalActions } from '@shared/components/ui/Modal'
import FormField from '@shared/components/ui/FormField'
import { Input, Select, Textarea } from '@shared/components/ui/Input'
import { Button } from '@shared/components/ui/Button'
import PatientPicker from '@hospital/shared/components/PatientPicker'
import { departmentQueries, doctorQueries } from '@hospital/shared/hooks/hospitalQueries'
import { bedQueries, useAdmitPatient } from '@hospital/ipd/hooks/ipdQueries'
import { ADMISSION_TYPE_LABELS, isAssignable, type HmsAdmissionType } from '@hospital/ipd/types'
import type { HmsPatient } from '@hospital/types'
import { doctorIdentity } from '@hospital/doctors/components/doctorFormat'
import { errorMessage } from '@shared/utils/formatters'

interface AdmitModalProps {
  isOpen: boolean
  onClose: () => void
  onAdmitted?: () => void
}

export default function AdmitModal({ isOpen, onClose, onAdmitted }: AdmitModalProps) {
  const [patient, setPatient] = useState<HmsPatient | null>(null)
  const [bedId, setBedId] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [admissionType, setAdmissionType] = useState<HmsAdmissionType>('planned')
  const [expectedDischarge, setExpectedDischarge] = useState('')
  const [reason, setReason] = useState('')
  const [diagnosis, setDiagnosis] = useState('')

  const admit = useAdmitPatient()

  // Only beds nobody is in. `occupied: false` is resolved on the server from
  // the admissions table, so this cannot offer a bed that is actually taken.
  const bedsQuery = bedQueries.useList({ limit: 500, occupied: false, is_active: true })
  const freeBeds = useMemo(
    () => (bedsQuery.data?.data ?? []).filter(isAssignable),
    [bedsQuery.data]
  )

  const doctorsQuery = doctorQueries.useList({ limit: 100 })
  const doctors = doctorsQuery.data?.data ?? []
  const departmentsQuery = departmentQueries.useList({ limit: 100 })
  const departments = departmentsQuery.data?.data ?? []

  useEffect(() => {
    if (isOpen) return
    setPatient(null)
    setBedId('')
    setDoctorId('')
    setDepartmentId('')
    setAdmissionType('planned')
    setExpectedDischarge('')
    setReason('')
    setDiagnosis('')
  }, [isOpen])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!patient) {
      toast.error('Choose a patient')
      return
    }

    try {
      await admit.mutateAsync({
        patient_id: patient.id,
        bed_id: bedId || null,
        admitting_doctor_id: doctorId || null,
        department_id: departmentId || null,
        admission_type: admissionType,
        expected_discharge_at: expectedDischarge
          ? new Date(expectedDischarge).toISOString()
          : null,
        reason: reason.trim() || null,
        diagnosis: diagnosis.trim() || null,
      })
      toast.success(`${patient.full_name} admitted`)
      onAdmitted?.()
      onClose()
    } catch (err) {
      // 409 here means the patient already has an open stay, or the bed was
      // taken while this form was open. Both read clearly from the server.
      toast.error(errorMessage(err))
    }
  }

  const bedHint = bedsQuery.isPending
    ? 'Loading free beds...'
    : `${freeBeds.length} bed${freeBeds.length === 1 ? '' : 's'} free`

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Admit patient"
      subtitle="A bed can be assigned now or later"
      icon="fa-solid fa-bed-pulse"
      size="lg"
      disableDismiss={admit.isPending}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={admit.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            form="admit-form"
            loading={admit.isPending}
          >
            Admit
          </Button>
        </ModalActions>
      }
    >
      <form
        id="admit-form"
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <FormField label="Patient" htmlFor="admit-patient" required className="sm:col-span-2">
          <PatientPicker inputId="admit-patient" value={patient} onChange={setPatient} />
        </FormField>

        <FormField label="Bed" htmlFor="admit-bed" hint={bedHint}>
          <Select id="admit-bed" value={bedId} onChange={(e) => setBedId(e.target.value)}>
            <option value="">Assign later</option>
            {freeBeds.map((bed) => (
              <option key={bed.id} value={bed.id}>
                {bed.ward_name ? bed.ward_name + ' / ' : ''}
                {bed.bed_number}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Admission type" htmlFor="admit-type">
          <Select
            id="admit-type"
            value={admissionType}
            onChange={(e) => setAdmissionType(e.target.value as HmsAdmissionType)}
          >
            {Object.entries(ADMISSION_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Admitting doctor" htmlFor="admit-doctor">
          <Select id="admit-doctor" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">Not assigned</option>
            {doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctorIdentity(doctor).name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Department" htmlFor="admit-department">
          <Select
            id="admit-department"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">Not assigned</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Expected discharge" htmlFor="admit-expected" className="sm:col-span-2">
          <Input
            id="admit-expected"
            type="date"
            value={expectedDischarge}
            onChange={(e) => setExpectedDischarge(e.target.value)}
          />
        </FormField>

        <FormField label="Reason" htmlFor="admit-reason" className="sm:col-span-2">
          <Input
            id="admit-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why the patient is being admitted"
          />
        </FormField>

        <FormField
          label="Provisional diagnosis"
          htmlFor="admit-diagnosis"
          className="sm:col-span-2"
        >
          <Textarea
            id="admit-diagnosis"
            rows={2}
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
          />
        </FormField>
      </form>
    </Modal>
  )
}
