import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { DealsBoardController } from '../controllers/dealsBoardController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.get('/', DealsBoardController.list)
router.get('/stage-counts', DealsBoardController.stageCounts)
router.post('/bulk-delete', DealsBoardController.bulkDelete)

export default router
