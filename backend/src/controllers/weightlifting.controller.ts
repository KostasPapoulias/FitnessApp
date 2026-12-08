import { Response } from 'express'
import { AuthRequest } from '../server'
import { log } from '../lib/logger'
import { parseBody } from '../lib/validate'
import { saveWeightliftingProfileSchema } from '../schemas/weightlifting.schema'
import { checkLiftOptions } from '../services/weightlifting.service'
import {
  getLiftHistory, getWeightliftingSummary, liftCatalogue, saveWeightliftingProfile,
} from '../services/weightlifting-records.service'

/**
 * GET /api/weightlifting/summary
 * Experience, maxes (known, plus marked estimates for the rest) and bests.
 */
export const getSummary = async (req: AuthRequest, res: Response) => {
  try {
    res.json({ success: true, data: await getWeightliftingSummary(req.userId!) })
  } catch (error) {
    log.error('weightlifting getSummary failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * PUT /api/weightlifting/profile
 * The setup screen: experience and hand-entered bests. Answers with the new
 * summary, so the app doesn't need a second request.
 */
export const saveProfile = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(saveWeightliftingProfileSchema, req.body, res)
    if (!body) return

    // Every record must be a weightlifting lift, with options that lift takes
    const lifts = await liftCatalogue()
    for (const record of body.records) {
      const lift = lifts.get(record.exerciseId)
      if (!lift) {
        res.status(400).json({ success: false, error: 'This exercise is not a weightlifting lift.' })
        return
      }
      const optionError = checkLiftOptions(lift.style, record.start, record.receive)
      if (optionError) {
        res.status(400).json({ success: false, error: optionError })
        return
      }
    }

    await saveWeightliftingProfile(req.userId!, body)
    res.json({ success: true, data: await getWeightliftingSummary(req.userId!) })
  } catch (error) {
    log.error('weightlifting saveProfile failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * GET /api/weightlifting/lifts/:exerciseId/history
 * One lift's bests and its sessions, newest first, PRs marked.
 */
export const getHistory = async (req: AuthRequest, res: Response) => {
  try {
    const lifts = await liftCatalogue()
    if (!lifts.has(req.params.exerciseId)) {
      res.status(404).json({ success: false, error: 'This exercise is not a weightlifting lift.' })
      return
    }
    res.json({ success: true, data: await getLiftHistory(req.userId!, req.params.exerciseId) })
  } catch (error) {
    log.error('weightlifting getHistory failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}
