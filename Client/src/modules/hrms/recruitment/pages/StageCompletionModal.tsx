import { useState } from 'react'
import type { StageProgress } from '@hrms/recruitment/api/recruitmentService'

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

  const inputCls = 'w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-all'
  const selectCls = inputCls
  const labelCls = 'block text-xs font-semibold text-neutral-600 mb-1.5'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onCancel}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
              <i className={`fas ${stageType === 'interview' ? 'fa-comments' : stageType === 'verification' ? 'fa-shield-alt' : stageType === 'salary' ? 'fa-rupee-sign' : stageType === 'offer' ? 'fa-file-signature' : 'fa-check-circle'} text-blue-600`}></i>
            </div>
            <div>
              <h2 className="text-lg font-bold text-neutral-800">Complete: {stageName}</h2>
              <p className="text-xs text-neutral-400 capitalize">{stageType.replace('_', ' ')} round</p>
            </div>
          </div>
          <button onClick={onCancel} className="w-8 h-8 rounded-lg hover:bg-neutral-100 flex items-center justify-center text-neutral-400 hover:text-neutral-600 transition-colors cursor-pointer">
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto flex-1 space-y-4">
          {/* ── Interview Fields ── */}
          {stageType === 'interview' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Interviewer Name</label>
                  <input value={interviewer} onChange={e => setInterviewer(e.target.value)} className={inputCls} placeholder="e.g. John Doe" />
                </div>
                <div>
                  <label className={labelCls}>Interview Mode</label>
                  <select value={interviewMode} onChange={e => setInterviewMode(e.target.value)} className={selectCls}>
                    <option value="in_person">In Person</option>
                    <option value="video_call">Video Call</option>
                    <option value="phone_call">Phone Call</option>
                  </select>
                </div>
              </div>
              <div className="p-4 bg-white rounded-xl border border-neutral-200 shadow-sm space-y-1">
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
                <div>
                  <label className={labelCls}>Verification Status</label>
                  <select value={verificationStatus} onChange={e => setVerificationStatus(e.target.value)} className={selectCls}>
                    <option value="clear">Clear</option>
                    <option value="discrepancy">Discrepancy Found</option>
                    <option value="pending_docs">Pending Documents</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Verification Method</label>
                  <select value={verificationMethod} onChange={e => setVerificationMethod(e.target.value)} className={selectCls}>
                    <option value="internal">Internal</option>
                    <option value="third_party">Third-Party Agency</option>
                    <option value="self_declared">Self Declared</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Verified By</label>
                <input value={verifiedBy} onChange={e => setVerifiedBy(e.target.value)} className={inputCls} placeholder="Name of verifier or agency" />
              </div>
            </>
          )}

          {/* ── Salary Negotiation Fields ── */}
          {stageType === 'salary' && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Current CTC</label>
                  <input value={currentCTC} onChange={e => setCurrentCTC(e.target.value)} className={inputCls} placeholder="e.g. 8 LPA" />
                </div>
                <div>
                  <label className={labelCls}>Expected CTC</label>
                  <input value={expectedCTC} onChange={e => setExpectedCTC(e.target.value)} className={inputCls} placeholder="e.g. 12 LPA" />
                </div>
                <div>
                  <label className={labelCls}>Offered CTC</label>
                  <input value={offeredCTC} onChange={e => setOfferedCTC(e.target.value)} className={inputCls} placeholder="e.g. 10 LPA" />
                </div>
              </div>
              <div>
                <label className={labelCls}>Negotiation Outcome</label>
                <select value={negotiationOutcome} onChange={e => setNegotiationOutcome(e.target.value)} className={selectCls}>
                  <option value="agreed">Candidate Agreed</option>
                  <option value="counter_offered">Counter Offered</option>
                  <option value="declined">Candidate Declined</option>
                </select>
              </div>
            </>
          )}

          {/* ── Offer Letter Fields ── */}
          {stageType === 'offer' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Date of Joining <span className="text-red-500">*</span></label>
                  <input type="date" value={doj} onChange={e => setDoj(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Designation</label>
                  <input value={designation} onChange={e => setDesignation(e.target.value)} className={inputCls} placeholder="e.g. SDE-2" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Final Offered CTC</label>
                  <input value={offerCTC} onChange={e => setOfferCTC(e.target.value)} className={inputCls} placeholder="e.g. 10 LPA" />
                </div>
                <div>
                  <label className={labelCls}>Probation Period</label>
                  <select value={probationPeriod} onChange={e => setProbationPeriod(e.target.value)} className={selectCls}>
                    <option value="1 month">1 Month</option>
                    <option value="3 months">3 Months</option>
                    <option value="6 months">6 Months</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* ── Generic / Notes ── */}
          <div>
            <label className={labelCls}>Notes / Remarks</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} className={inputCls} placeholder="Any observations or feedback..." />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-100 flex items-center justify-end gap-3 flex-shrink-0">
          <button onClick={onCancel} disabled={loading} className="px-4 py-2.5 rounded-lg text-sm font-medium text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={loading || (stageType === 'offer' && !doj)}
            className="px-5 py-2.5 rounded-lg text-sm font-bold bg-primary text-white hover:bg-primary/80 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2"
          >
            {loading ? <><i className="fas fa-spinner fa-spin"></i> Processing...</> : <><i className="fas fa-check"></i> Complete Stage</>}
          </button>
        </div>
      </div>
    </div>
  )
}
