import { Router } from 'express'
import { verifyToken } from '../middleware/auth.middleware'
import { getHistory, getSummary, saveProfile } from '../controllers/weightlifting.controller'

const router = Router()

router.use(verifyToken)

/**
 * @route GET /api/weightlifting/summary
 * @protected
 * @returns experience, maxes (estimates marked) and every best
 */
router.get('/summary', getSummary)

/**
 * @route PUT /api/weightlifting/profile
 * @protected
 * @body { experience, records: [{ exerciseId, start?, receive?, reps?, weight | null, achievedAt? }] }
 * @returns the updated summary
 */
router.put('/profile', saveProfile)

/**
 * @route GET /api/weightlifting/lifts/:exerciseId/history
 * @protected
 * @returns the lift's bests and sessions, newest first, PRs marked
 */
router.get('/lifts/:exerciseId/history', getHistory)

export default router
