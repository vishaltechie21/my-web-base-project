import { Router } from 'express'
import { authenticateJWT } from '../middleware/auth.js'
import { EssController } from '../controllers/essController.js'
import { HrmsAssetController } from '../controllers/hrmsAssetController.js'

const router = Router()

router.use(authenticateJWT)

// Home dashboard & punch
router.get('/home', EssController.getHome)
router.post('/punch', EssController.punch)

// Security: self password change & self active sessions
router.post('/password', EssController.changePassword)
router.get('/sessions', EssController.getMySessions)
router.post('/sessions/:id/revoke', EssController.revokeMySession)

// Preferences (users.preferences JSONB)
router.get('/preferences', EssController.getPreferences)
router.put('/preferences', EssController.updatePreferences)

// DPDP privacy consent & personal data export
router.get('/consent', EssController.getConsent)
router.post('/consent', EssController.acceptConsent)
router.get('/my-data', EssController.getMyData)

// Privacy-safe directory
router.get('/directory', EssController.getDirectory)

// Profile change requests (backed by support_tickets)
router.get('/profile-requests', EssController.getMyProfileRequests)
router.post('/profile-requests', EssController.createProfileRequest)

// Attendance regularisation & shift roster
router.get('/regularisations', EssController.getMyRegularisations)
router.post('/regularisations', EssController.createRegularisation)
router.get('/roster', EssController.getRoster)

// Withdraw own pending ESS ticket-backed request
router.post('/requests/:id/withdraw', EssController.withdrawEssTicket)

// Loans & advances
router.get('/loans', EssController.getMyLoans)
router.post('/loans/request', EssController.createLoanRequest)

// Helpdesk / Grievance / POSH / DPDP data requests
router.post('/tickets', EssController.createEssTicket)
router.post('/tickets/:id/stage', EssController.updateGrievanceStage)

// Resignation / Offboarding
router.get('/offboarding', EssController.getMyOffboarding)
router.post('/resignation', EssController.submitResignation)

// Manager & HR: Team overview, unified approvals inbox, and usage report
router.get('/team', EssController.getTeamOverview)
router.get('/approvals', EssController.getApprovalsInbox)
router.post('/approvals/:kind/:id/decision', EssController.decideApproval)
router.get('/usage', EssController.getUsageReport)

// Employee self-service Assets
router.get('/assets/my', HrmsAssetController.getMyAssets)
router.post('/assets/my/:assignmentId/acknowledge', HrmsAssetController.acknowledge)
router.get('/assets/requests', HrmsAssetController.getMyRequests)
router.post('/assets/requests', HrmsAssetController.createMyRequest)

export default router
