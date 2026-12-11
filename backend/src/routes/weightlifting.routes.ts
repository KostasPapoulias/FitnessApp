import { Router } from 'express'
import { verifyToken } from '../middleware/auth.middleware'
import {
  deleteMax, getHistory, getInsightsHandler, getOverviewHandler, getRecent, getSummary, postLog, postMax, putCue,
  putListItem, saveProfile,
} from '../controllers/weightlifting.controller'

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
 * @route GET /api/weightlifting/recent?ids=a,b
 * @protected
 * @returns each lift's most recent session, for "last time" suggestions
 */
router.get('/recent', getRecent)

/**
 * @route POST /api/weightlifting/log
 * @protected
 * @body { dateTime, rpe?, bodyweight?, note?, lifts: [{ exerciseId | complex: { parts }, feel?, maxKg?, note?,
 *          rows: [{ weight, reps, sets, marks?: [{ made, receive?, miss?, missPart? }] }] }] }
 * @returns { sessionId, prs, maxCandidates } — the session is saved and scored on its own date
 */
router.post('/log', postLog)

/**
 * @route GET /api/weightlifting/overview
 * @protected
 * @returns the last 180 days of weightlifting sessions, newest first
 */
router.get('/overview', getOverviewHandler)

/**
 * @route POST /api/weightlifting/maxes
 * @protected
 * @body { base | exerciseId, weight, date?, source? }
 * @returns the updated summary
 */
router.post('/maxes', postMax)

/**
 * @route DELETE /api/weightlifting/maxes/:id
 * @protected
 * @returns the updated summary
 */
router.delete('/maxes/:id', deleteMax)

/**
 * @route GET /api/weightlifting/insights
 * @protected
 * @returns comfort zone per competition lift, and miss patterns
 */
router.get('/insights', getInsightsHandler)

/**
 * @route PUT /api/weightlifting/list/:exerciseId
 * @protected
 * @body { state: 'hidden' | 'added' | 'default' } — hide a catalogue lift, add a strength exercise, or reset
 * @returns the updated summary (its `list` has the hidden and added ids)
 */
router.put('/list/:exerciseId', putListItem)

/**
 * @route PUT /api/weightlifting/lifts/:exerciseId/cue
 * @protected
 * @body { cue } — empty removes it
 */
router.put('/lifts/:exerciseId/cue', putCue)

/**
 * @route GET /api/weightlifting/lifts/:exerciseId/history
 * @protected
 * @returns the lift's bests and sessions, newest first, PRs marked
 */
router.get('/lifts/:exerciseId/history', getHistory)

export default router
