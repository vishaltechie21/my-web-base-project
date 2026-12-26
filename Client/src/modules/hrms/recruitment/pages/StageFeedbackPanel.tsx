import { useMemo } from 'react'
import type { StageProgress } from '@hrms/recruitment/api/recruitmentService'
import { useTimeline } from '@shared/hooks/useTimeline'

interface StageFeedbackPanelProps {
  stage: StageProgress | undefined
  assignedHr?: { name: string } | null
  recruitmentId: string
}

export default function StageFeedbackPanel({ stage, assignedHr, recruitmentId }: StageFeedbackPanelProps) {
  const { events } = useTimeline(recruitmentId, 'recruitment')

  // Find stage completion event matching this stage
  const { fb } = useMemo(() => {
    if (!stage || !events || events.length === 0) return { fb: undefined }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stageCompletionEvent = events.find((e: any) => {
      const meta = e.metadata as Record<string, unknown> | null
      return (
        e.event_subtype === 'stage_completed' &&
        meta?.stage_id === stage.stage_id
      )
    })

    if (!stageCompletionEvent) return { fb: undefined }

    const meta = stageCompletionEvent.metadata as Record<string, unknown> | null
    const feedback = meta?.feedback as Record<string, unknown> | undefined
    return { fb: feedback }
  }, [events, stage])

  if (!stage) {
    return (
      <div className="py-12 text-center">
        <div className="w-16 h-16 bg-neutral-100 rounded-xl flex items-center justify-center text-neutral-400 mx-auto mb-4">
          <i className="fas fa-layer-group text-2xl"></i>
        </div>
        <h4 className="font-bold text-lg text-neutral-800">Select a Stage</h4>
        <p className="text-sm text-neutral-500 mt-1 max-w-sm mx-auto">
          Click on a recruitment stage from the left sidebar to view its activity and feedback.
        </p>
      </div>
    )
  }

  const stageName = stage.stage?.stage_name || 'Stage'
  const isSkipped = stage.status === 'skipped'
  const isPending = stage.status === 'pending'

  if (isPending) {
    return (
      <div className="py-12 text-center">
        <div className="w-16 h-16 bg-primary/10 rounded-xl flex items-center justify-center text-primary-700 mx-auto mb-4">
          <i className="fas fa-clipboard-check text-2xl"></i>
        </div>
        <h4 className="font-bold text-lg text-neutral-800">{stageName}</h4>
        <p className="text-sm text-neutral-500 mt-1 max-w-sm mx-auto">
          This stage has not been completed yet. Complete the preceding stages first.
        </p>
      </div>
    )
  }

  if (isSkipped) {
    return (
      <div className="py-12 text-center">
        <div className="w-16 h-16 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600 mx-auto mb-4">
          <i className="fas fa-forward text-2xl"></i>
        </div>
        <h4 className="font-bold text-lg text-neutral-800">{stageName} — Skipped</h4>
        <p className="text-sm text-neutral-500 mt-1 max-w-sm mx-auto">
          This stage was skipped.
        </p>
        {stage.notes && (
          <div className="mt-4 mx-auto max-w-md bg-amber-50 border border-amber-100 rounded-lg p-3 text-left">
            <p className="text-xs font-semibold text-amber-700 mb-1"><i className="fas fa-comment-alt mr-1"></i> Remarks</p>
            <p className="text-sm text-neutral-700">{stage.notes}</p>
          </div>
        )}
      </div>
    )
  }

  // Completed stage
  return (
    <div className="space-y-4">
      {/* Completion Header */}
      <div className="p-4 border border-neutral-200 bg-white rounded-xl">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center">
              <i className="fas fa-check text-emerald-600"></i>
            </div>
            <div>
              <p className="font-bold text-neutral-900 text-sm">{stageName} — Completed</p>
              <p className="text-xs text-neutral-500">{assignedHr?.name || 'HR'}, Assigned Recruiter</p>
              {stage.completed_at && (
                <p className="text-[11px] text-neutral-400">
                  {new Date(stage.completed_at).toLocaleString('en-IN', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              )}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200 uppercase">
            Completed
          </span>
        </div>

        {/* Notes */}
        {stage.notes && (
          <div className="bg-neutral-50 rounded-lg p-3 border border-neutral-100 mb-3">
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
              <i className="fas fa-comment-alt mr-1.5 text-neutral-400"></i>Remarks / Notes
            </p>
            <p className="text-sm text-neutral-700 leading-relaxed">{stage.notes}</p>
          </div>
        )}

        {/* Feedback Details */}
        {fb ? (
          <div className="border-t border-neutral-100 pt-3 mt-1 space-y-2">
            <p className="text-[10px] uppercase font-bold tracking-wider text-primary mb-2">
              <i className="fas fa-clipboard-list mr-1"></i>
              {fb.type === 'interview' ? 'Interview Feedback' : fb.type === 'verification' ? 'Verification Details' : fb.type === 'salary_negotiation' ? 'Salary Details' : fb.type === 'offer_letter' ? 'Offer Details' : 'Feedback'}
            </p>

            {fb.type === 'interview' && (
              <div className="bg-white border border-neutral-100 rounded-lg p-3">
                <div className="grid grid-cols-2 gap-y-2 gap-x-4 mb-3">
                  {!!fb.interviewer_name && <div><span className="text-xs text-neutral-500 block mb-0.5">Interviewer</span><span className="text-sm font-semibold text-neutral-800">{fb.interviewer_name as string}</span></div>}
                  {!!fb.interview_mode && <div><span className="text-xs text-neutral-500 block mb-0.5">Mode</span><span className="text-sm font-semibold text-neutral-800 capitalize">{(fb.interview_mode as string).replace('_', ' ')}</span></div>}
                  {!!fb.overall_rating && <div><span className="text-xs text-neutral-500 block mb-0.5">Overall Rating</span><span className="text-sm font-bold text-amber-600"><i className="fas fa-star text-amber-400 mr-1"></i>{fb.overall_rating as string}/5</span></div>}
                  {!!fb.recommendation && <div><span className="text-xs text-neutral-500 block mb-0.5">Recommendation</span><span className={`text-sm font-bold capitalize ${fb.recommendation === 'proceed' ? 'text-emerald-600' : fb.recommendation === 'reject' ? 'text-red-600' : 'text-amber-600'}`}>{fb.recommendation as string}</span></div>}
                </div>
                {!!fb.scorecard && (
                  <div className="bg-neutral-50 p-3 rounded-lg border border-neutral-100 space-y-1.5">
                    <p className="text-xs font-semibold text-neutral-600 mb-2">Scorecard</p>
                    {Object.entries(fb.scorecard as Record<string, number>).map(([key, val]) => (
                      <div key={key} className="flex justify-between items-center text-sm">
                        <span className="text-neutral-600 capitalize">{key.replace('_', ' ')}</span>
                        <div className="flex items-center gap-2">
                          <div className="flex text-amber-400 text-xs">
                            {[1,2,3,4,5].map(star => <i key={star} className={`fas fa-star ${star <= val ? 'text-amber-400' : 'text-neutral-200'}`}></i>)}
                          </div>
                          <span className="font-semibold text-neutral-800 w-4 text-right">{val}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {fb.type === 'verification' && (
              <div className="bg-white border border-neutral-100 rounded-lg p-3 grid grid-cols-2 gap-y-3 gap-x-4">
                {!!fb.verification_status && <div><span className="text-xs text-neutral-500 block mb-0.5">Status</span><span className={`text-sm font-bold capitalize ${fb.verification_status === 'clear' ? 'text-emerald-600' : 'text-amber-600'}`}>{(fb.verification_status as string).replace('_', ' ')}</span></div>}
                {!!fb.verified_by && <div><span className="text-xs text-neutral-500 block mb-0.5">Verified By</span><span className="text-sm font-semibold text-neutral-800">{fb.verified_by as string}</span></div>}
                {!!fb.verification_method && <div className="col-span-2"><span className="text-xs text-neutral-500 block mb-0.5">Method</span><span className="text-sm font-semibold text-neutral-800 capitalize">{(fb.verification_method as string).replace('_', ' ')}</span></div>}
              </div>
            )}

            {fb.type === 'salary_negotiation' && (
              <div className="bg-white border border-neutral-100 rounded-lg p-3 grid grid-cols-2 gap-y-3 gap-x-4">
                {!!fb.current_ctc && <div><span className="text-xs text-neutral-500 block mb-0.5">Current CTC</span><span className="text-sm font-semibold text-neutral-800">{fb.current_ctc as string}</span></div>}
                {!!fb.expected_ctc && <div><span className="text-xs text-neutral-500 block mb-0.5">Expected CTC</span><span className="text-sm font-semibold text-neutral-800">{fb.expected_ctc as string}</span></div>}
                {!!fb.offered_ctc && <div><span className="text-xs text-neutral-500 block mb-0.5">Offered CTC</span><span className="text-sm font-bold text-primary">{fb.offered_ctc as string}</span></div>}
                {!!fb.outcome && <div><span className="text-xs text-neutral-500 block mb-0.5">Outcome</span><span className={`text-sm font-bold capitalize ${fb.outcome === 'agreed' ? 'text-emerald-600' : fb.outcome === 'declined' ? 'text-red-600' : 'text-amber-600'}`}>{(fb.outcome as string).replace('_', ' ')}</span></div>}
              </div>
            )}

            {fb.type === 'offer_letter' && (
              <div className="bg-white border border-neutral-100 rounded-lg p-3 grid grid-cols-2 gap-y-3 gap-x-4">
                {!!fb.designation && <div><span className="text-xs text-neutral-500 block mb-0.5">Designation</span><span className="text-sm font-semibold text-neutral-800">{fb.designation as string}</span></div>}
                {!!fb.offered_ctc && <div><span className="text-xs text-neutral-500 block mb-0.5">Offered CTC</span><span className="text-sm font-bold text-primary">{fb.offered_ctc as string}</span></div>}
                {!!fb.probation_period && <div><span className="text-xs text-neutral-500 block mb-0.5">Probation</span><span className="text-sm font-semibold text-neutral-800">{fb.probation_period as string}</span></div>}
                {!!fb.date_of_joining && <div><span className="text-xs text-neutral-500 block mb-0.5">DOJ</span><span className="text-sm font-bold text-emerald-600">{fb.date_of_joining as string}</span></div>}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-start gap-3 p-3 bg-neutral-50/60 rounded-lg border border-neutral-100 mt-2">
            <i className="fas fa-info-circle text-neutral-400 mt-0.5"></i>
            <p className="text-xs text-neutral-500">
              No detailed feedback was recorded for this stage.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
