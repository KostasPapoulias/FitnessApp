import { Router } from 'express'
import { verifyToken } from '../middleware/auth.middleware'
import {
  getLibraryHandler, getResultsHandler, postResult, postScan, postWod, putWod, removeWod,
} from '../controllers/wod.controller'
import { scanLimiter } from '../middleware/rateLimit.middleware'

const router = Router()

router.use(verifyToken)

/**
 * @route GET /api/wods
 * @protected
 * @returns { mine, benchmarks, recent }: saved WODs and benchmarks with your best, the latest results
 */
router.get('/', getLibraryHandler)

/**
 * @route GET /api/wods/results?wodId=|benchmark=
 * @protected
 * @returns { results, bestId } for one saved WOD or benchmark
 */
// Literal paths before /:id
router.get('/results', getResultsHandler)

/**
 * @route POST /api/wods/results
 * @protected
 * @body { wodId?, benchmark?, name, spec, mode, dateTime, durationSec, timeSec?, rounds?, reps?, finished?, scaled?, feel?, notes?, save? }
 * @returns { result, previousBest, isBest }
 */
router.post('/results', postResult)

/**
 * @route POST /api/wods/scan
 * @protected
 * @body { image: base64 JPEG/PNG, mime? } (server.ts gives this path a bigger body limit)
 * @returns { wods: [{ name, spec, unmatched }] } read from a photo of the board; nothing saved
 */
router.post('/scan', scanLimiter, postScan)

/**
 * @route POST /api/wods
 * @protected
 * @body { name, spec, source? }
 */
router.post('/', postWod)

/**
 * @route PUT /api/wods/:id
 * @protected
 * @body { name, spec }
 */
router.put('/:id', putWod)

/**
 * @route DELETE /api/wods/:id
 * @protected
 */
router.delete('/:id', removeWod)

export default router
