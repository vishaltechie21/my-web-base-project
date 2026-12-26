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
import { Input, Textarea } from '@shared/components/ui/Input'
import { Button } from '@shared/components/ui/Button'
import PatientPicker from '@hospital/shared/components/PatientPicker'
import { bedQueries, useAdmitPatient } from '@hospital/ipd/hooks/ipdQueries'
import { ADMISSION_TYPE_LABELS, isAssignable, type HmsAdmissionType } from '@hospital/ipd/types'
import type { HmsPatient } from '@hospital/types'
import { errorMessage } from '@shared/utils/formatters'
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import BedSelect from '@hospital/shared/components/selects/BedSelect';
import DoctorSelect from '@hospital/shared/components/selects/DoctorSelect';
import DepartmentSelect from '@hospital/shared/components/selects/DepartmentSelect';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { admitSchema } from '@hospital/shared/validation/schemas';
import { todayISO } from '@shared/validation/dates'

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

  const validation = useFormValidation(admitSchema, {
    'admit-patient': patient?.id ?? '',
    'admit-expected': expectedDischarge,
  });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validation.validate() || !patient) return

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
      <Form unstyled errors={validation.errors}
        id="admit-form"
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <FormField label="Patient" htmlFor="admit-patient" required className="sm:col-span-2">
          <PatientPicker inputId="admit-patient" value={patient} onChange={setPatient} />
        </FormField>

        <FormField label="Bed" htmlFor="admit-bed" hint={bedHint}>
          <BedSelect
            id="admit-bed"
            beds={freeBeds}
            value={bedId}
            onChange={setBedId}
            emptyLabel="Assign later"
          />
        </FormField>

        <FormField label="Admission type" htmlFor="admit-type">
          <CreatableSelect
            id="admit-type"
            size="md"
            value={admissionType}
            onChange={(value) => setAdmissionType(value as HmsAdmissionType)}
            options={Object.entries(ADMISSION_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </FormField>

        <FormField label="Admitting doctor" htmlFor="admit-doctor">
          <DoctorSelect
            id="admit-doctor"
            value={doctorId}
            onChange={setDoctorId}
            emptyLabel="Not assigned"
          />
        </FormField>

        <FormField label="Department" htmlFor="admit-department">
          <DepartmentSelect
            id="admit-department"
            value={departmentId}
            onChange={setDepartmentId}
            emptyLabel="Not assigned"
          />
        </FormField>

        <FormField label="Expected discharge" htmlFor="admit-expected" className="sm:col-span-2">
          <Input
            id="admit-expected"
            type="date"
            min={todayISO()}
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
      </Form>
    </Modal>
  )
}
