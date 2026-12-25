import { useState } from 'react'
import type { StageProgress } from '@hrms/recruitment/api/recruitmentService'
import { Button, FormField, Input, Modal, ModalActions, Select, Textarea } from '@shared/components/ui'

interface StageCompletionModalProps {
  stage: StageProgress
  onConfirm: (data: { notes: string; feedback: Record<string, unknown>; doj?: string }) => void
  onCancel: () => void
  loading?: boolean
  assignedHrName?: string
}

const RATING_OPTIONS = [1, 2, 3, 4, 5]

function RatingInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-neutral-100 last:border-0 group">
      <label className="text-sm font-medium text-neutral-700 group-hover:text-primary transition-colors">{label}</label>
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-1 bg-neutral-50/50 p-1 rounded-lg border border-neutral-100 shadow-sm">
          {RATING_OPTIONS.map(r => (
            <button
              key={r}
              type="button"
              onClick={() => onChange(r)}
              className="group/star focus:outline-none transition-all active:scale-90"
            >
              <i className={`fas fa-star text-lg transition-all ${
                r <= value 
                  ? 'text-primary drop-shadow-[0_0_3px_rgba(var(--color-primary-rgb),0.3)] scale-110' 
                  : 'text-neutral-200 hover:text-primary/30'
              }`}></i>
            </button>
          ))}
        </div>
        <span className="text-[11px] font-bold text-neutral-400 ml-2 w-8 text-right bg-neutral-100 px-1.5 py-0.5 rounded leading-none">{value}/5</span>
      </div>
    </div>
  )
}

function getStageType(stageName: string): 'interview' | 'verification' | 'salary' | 'offer' | 'generic' {
  const lower = stageName.toLowerCase()
  if (lower.includes('interview')) return 'interview'
  if (lower.includes('verification') || lower.includes('background')) return 'verification'
  if (lower.includes('salary') || lower.includes('negotiation')) return 'salary'
  if (lower.includes('offer')) return 'offer'
  return 'generic'
}

export default function StageCompletionModal({ stage, onConfirm, onCancel, loading, assignedHrName }: StageCompletionModalProps) {
  const stageName = stage.stage?.stage_name || 'Stage'
  const stageType = getStageType(stageName)

  const [notes, setNotes] = useState('')
  // Interview fields
  const [interviewer, setInterviewer] = useState(assignedHrName || '')
  const [interviewMode, setInterviewMode] = useState('in_person')
  const [confidenceRating, setConfidenceRating] = useState(3)
  const [communicationRating, setCommunicationRating] = useState(3)
  const [professionalismRating, setProfessionalismRating] = useState(3)
  const [culturalFitRating, setCulturalFitRating] = useState(3)
  // Verification fields
  const [verificationStatus, setVerificationStatus] = useState('clear')
  const [verifiedBy, setVerifiedBy] = useState('')
  const [verificationMethod, setVerificationMethod] = useState('internal')
  // Salary fields
  const [currentCTC, setCurrentCTC] = useState('')
  const [expectedCTC, setExpectedCTC] = useState('')
  const [offeredCTC, setOfferedCTC] = useState('')
  const [negotiationOutcome, setNegotiationOutcome] = useState('agreed')
  // Offer fields
  const [doj, setDoj] = useState('')
  const [offerCTC, setOfferCTC] = useState('')
  const [probationPeriod, setProbationPeriod] = useState('3 months')
  const [designation, setDesignation] = useState('')

  const handleSubmit = () => {
    let feedback: Record<string, unknown> = {}
    let finalDoj: string | undefined

    if (stageType === 'interview') {
      const avg = +((confidenceRating + communicationRating + professionalismRating + culturalFitRating) / 4).toFixed(1)
      feedback = {
        type: 'interview',
        interviewer_name: interviewer,
        interview_mode: interviewMode,
        overall_rating: avg,
        scorecard: {
          confidence: confidenceRating,
          communication: communicationRating,
          professionalism: professionalismRating,
          cultural_fit: culturalFitRating,
        },
      }
    } else if (stageType === 'verification') {
      feedback = {
        type: 'verification',
        verification_status: verificationStatus,
        verified_by: verifiedBy,
        verification_method: verificationMethod,
      }
    } else if (stageType === 'salary') {
      feedback = {
        type: 'salary_negotiation',
        current_ctc: currentCTC,
        expected_ctc: expectedCTC,
        offered_ctc: offeredCTC,
        outcome: negotiationOutcome,
      }
    } else if (stageType === 'offer') {
      finalDoj = doj || undefined
      feedback = {
        type: 'offer_letter',
        offered_ctc: offerCTC,
        designation,
        probation_period: probationPeriod,
        date_of_joining: doj,
      }
    } else {
      feedback = { type: 'generic' }
    }

    onConfirm({ notes, feedback, doj: finalDoj })
  }


  return (
    <Modal
      isOpen
      onClose={onCancel}
      title={<>Complete: {stageName}</>}
      subtitle={<>{stageType.replace('_', ' ')} round</>}
      size="md"
      footer={
        <ModalActions>
          <Button type="button" onClick={onCancel} disabled={loading} variant="secondary" size="sm">Cancel</Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={loading || (stageType === 'offer' && !doj)}
          >
            {loading ? <><i className="fas fa-spinner fa-spin"></i> Processing...</> : <><i className="fas fa-check"></i> Complete Stage</>}
          </Button>
        </ModalActions>
      }
    >
      <div className="space-y-3">
        {/* ── Interview Fields ── */}
        {stageType === 'interview' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Interviewer Name">
                <Input
                  value={interviewer}
                  onChange={e => setInterviewer(e.target.value)}
                  placeholder="e.g. John Doe"
                />
              </FormField>
              <FormField label="Interview Mode">
                <Select value={interviewMode} onChange={e => setInterviewMode(e.target.value)}>
                  <option value="in_person">In Person</option>
                  <option value="video_call">Video Call</option>
                  <option value="phone_call">Phone Call</option>
                </Select>
              </FormField>
            </div>
            <div className="p-3 bg-white rounded-lg border border-neutral-200 shadow-sm space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2 flex items-center gap-2">
                <i className="fas fa-star-half-alt text-primary"></i>
                Interview Scorecard
              </p>
              <RatingInput label="Confidence" value={confidenceRating} onChange={setConfidenceRating} />
              <RatingInput label="Communication" value={communicationRating} onChange={setCommunicationRating} />
              <RatingInput label="Professionalism" value={professionalismRating} onChange={setProfessionalismRating} />
              <RatingInput label="Cultural Fit" value={culturalFitRating} onChange={setCulturalFitRating} />
            </div>

          </>
        )}

        {/* ── Verification Fields ── */}
        {stageType === 'verification' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Verification Status">
                <Select
                  value={verificationStatus}
                  onChange={e => setVerificationStatus(e.target.value)}
                >
                  <option value="clear">Clear</option>
                  <option value="discrepancy">Discrepancy Found</option>
                  <option value="pending_docs">Pending Documents</option>
                </Select>
              </FormField>
              <FormField label="Verification Method">
                <Select
                  value={verificationMethod}
                  onChange={e => setVerificationMethod(e.target.value)}
                >
                  <option value="internal">Internal</option>
                  <option value="third_party">Third-Party Agency</option>
                  <option value="self_declared">Self Declared</option>
                </Select>
              </FormField>
            </div>
            <FormField label="Verified By">
              <Input
                value={verifiedBy}
                onChange={e => setVerifiedBy(e.target.value)}
                placeholder="Name of verifier or agency"
              />
            </FormField>
          </>
        )}

        {/* ── Salary Negotiation Fields ── */}
        {stageType === 'salary' && (
          <>
            <div className="grid grid-cols-3 gap-3">
              <FormField label="Current CTC">
                <Input
                  value={currentCTC}
                  onChange={e => setCurrentCTC(e.target.value)}
                  placeholder="e.g. 8 LPA"
                />
              </FormField>
              <FormField label="Expected CTC">
                <Input
                  value={expectedCTC}
                  onChange={e => setExpectedCTC(e.target.value)}
                  placeholder="e.g. 12 LPA"
                />
              </FormField>
              <FormField label="Offered CTC">
                <Input
                  value={offeredCTC}
                  onChange={e => setOfferedCTC(e.target.value)}
                  placeholder="e.g. 10 LPA"
                />
              </FormField>
            </div>
            <FormField label="Negotiation Outcome">
              <Select
                value={negotiationOutcome}
                onChange={e => setNegotiationOutcome(e.target.value)}
              >
                <option value="agreed">Candidate Agreed</option>
                <option value="counter_offered">Counter Offered</option>
                <option value="declined">Candidate Declined</option>
              </Select>
            </FormField>
          </>
        )}

        {/* ── Offer Letter Fields ── */}
        {stageType === 'offer' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Date of Joining" required>
                <Input type="date" value={doj} onChange={e => setDoj(e.target.value)} />
              </FormField>
              <FormField label="Designation">
                <Input
                  value={designation}
                  onChange={e => setDesignation(e.target.value)}
                  placeholder="e.g. SDE-2"
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Final Offered CTC">
                <Input
                  value={offerCTC}
                  onChange={e => setOfferCTC(e.target.value)}
                  placeholder="e.g. 10 LPA"
                />
              </FormField>
              <FormField label="Probation Period">
                <Select value={probationPeriod} onChange={e => setProbationPeriod(e.target.value)}>
                  <option value="1 month">1 Month</option>
                  <option value="3 months">3 Months</option>
                  <option value="6 months">6 Months</option>
                </Select>
              </FormField>
            </div>
          </>
        )}

        {/* ── Generic / Notes ── */}
        <FormField label="Notes / Remarks">
          <Textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={3}
            placeholder="Any observations or feedback..."
          />
        </FormField>
      </div>
    </Modal>
  )
}
