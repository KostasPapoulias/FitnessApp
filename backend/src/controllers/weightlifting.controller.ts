import { Response } from 'express'
import { AuthRequest } from '../server'
import { log } from '../lib/logger'
import { parseBody } from '../lib/validate'
import { addMaxSchema, cueSchema, liftListSchema, logSessionSchema, saveWeightliftingProfileSchema } from '../schemas/weightlifting.schema'
import { checkLiftOptions } from '../services/weightlifting.service'
import {
  addMax, checkListChange, getInsights, getLiftHistory, getOverview, getRecentSessions, getWeightliftingSummary,
  liftCatalogue, loggableLifts, logSession, removeMax, saveWeightliftingProfile, setCue, setLiftListState, setOwnMax,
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
    const lifts = await loggableLifts(req.userId!)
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

/**
 * GET /api/weightlifting/recent?ids=a,b,c
 * Each listed lift's most recent session, for "last time" on the plan screen.
 */
export const getRecent = async (req: AuthRequest, res: Response) => {
  try {
    const raw = typeof req.query.ids === 'string' ? req.query.ids : ''
    const ids = raw.split(',').map((id) => id.trim()).filter(Boolean)
    if (ids.length > 40 || ids.some((id) => id.length > 64)) {
      res.status(400).json({ success: false, error: 'Too many lifts in one request.' })
      return
    }
    res.json({ success: true, data: await getRecentSessions(req.userId!, ids) })
  } catch (error) {
    log.error('weightlifting getRecent failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * GET /api/weightlifting/insights
 * Comfort zone per competition lift, and where and why misses happen.
 */
export const getInsightsHandler = async (req: AuthRequest, res: Response) => {
  try {
    res.json({ success: true, data: await getInsights(req.userId!) })
  } catch (error) {
    log.error('weightlifting getInsights failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * PUT /api/weightlifting/lifts/:exerciseId/cue  { cue }
 * The athlete's reminder for a lift; empty removes it.
 */
export const putCue = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(cueSchema, req.body, res)
    if (!body) return
    const lifts = await loggableLifts(req.userId!)
    if (!lifts.has(req.params.exerciseId)) {
      res.status(404).json({ success: false, error: 'This exercise is not a weightlifting lift.' })
      return
    }
    await setCue(req.userId!, req.params.exerciseId, body.cue)
    res.json({ success: true, data: { exerciseId: req.params.exerciseId, cue: body.cue.trim() } })
  } catch (error) {
    log.error('weightlifting putCue failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * POST /api/weightlifting/log
 * A whole session logged after training: { dateTime, lifts: [{ exerciseId, rows }] }.
 * Answers with the session id and any new bests.
 */
export const postLog = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(logSessionSchema, req.body, res)
    if (!body) return

    const when = new Date(body.dateTime)
    // A few minutes of clock difference are fine; the future isn't
    if (when.getTime() > Date.now() + 10 * 60 * 1000) {
      res.status(400).json({ success: false, error: 'A session can’t be logged in the future.' })
      return
    }
    if (when.getTime() < Date.now() - 2 * 365 * 24 * 3600 * 1000) {
      res.status(400).json({ success: false, error: 'That date is too far back.' })
      return
    }

    const { lifts, added } = await loggableLifts(req.userId!)
    for (const entry of body.lifts) {
      const ids = entry.complex ? entry.complex.parts.map((p) => p.exerciseId) : [entry.exerciseId!]
      for (const exerciseId of ids) {
        const lift = lifts.get(exerciseId)
        // An exercise the athlete added has no options to check
        if (!lift && added.has(exerciseId)) continue
        if (!lift) {
          res.status(400).json({ success: false, error: 'This exercise is not a weightlifting lift.' })
          return
        }
        const receives = entry.rows.flatMap((r) => [r.receive, ...(r.marks ?? []).map((m) => m.receive)])
        for (const receive of receives) {
          // Complexes don't take receive options (the app doesn't offer them)
          if (entry.complex) continue
          const optionError = checkLiftOptions(lift.style, lift.style ? lift.start : null, lift.style ? receive : null)
          if (optionError) {
            res.status(400).json({ success: false, error: optionError })
            return
          }
        }
      }
    }

    const result = await logSession(req.userId!, {
      dateTime: when,
      rpe: body.rpe ?? null,
      bodyweight: body.bodyweight ?? null,
      note: body.note ?? null,
      lifts: body.lifts.map((l) => ({
        exerciseId: l.exerciseId,
        complex: l.complex,
        feel: l.feel ?? null,
        maxKg: l.maxKg ?? null,
        note: l.note ?? null,
        rows: l.rows.map((r) => ({
          ...r,
          made: r.made != null ? Math.min(r.made, r.reps * r.sets) : undefined,
          receive: r.receive ?? null,
          marks: r.marks?.slice(0, r.sets),
        })),
      })),
    })
    res.status(201).json({ success: true, data: result })
  } catch (error) {
    log.error('weightlifting postLog failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * GET /api/weightlifting/overview
 * The last 180 days of weightlifting sessions, newest first, every lift set.
 */
export const getOverviewHandler = async (req: AuthRequest, res: Response) => {
  try {
    res.json({ success: true, data: await getOverview(req.userId!) })
  } catch (error) {
    log.error('weightlifting getOverview failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * POST /api/weightlifting/maxes  { base | exerciseId, weight, date?, source? }
 * A dated max for a base (it becomes the max when it's the newest), or a
 * lift's own 1-rep max. Answers with the new summary.
 */
export const postMax = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(addMaxSchema, req.body, res)
    if (!body) return
    const date = body.date ? new Date(`${body.date}T12:00:00Z`) : new Date()
    if (date.getTime() > Date.now() + 24 * 3600 * 1000) {
      res.status(400).json({ success: false, error: 'A max can’t be dated in the future.' })
      return
    }
    if (body.base) {
      await addMax(req.userId!, { base: body.base, weight: body.weight, date, source: body.source })
    } else {
      const lifts = await loggableLifts(req.userId!)
      if (!lifts.has(body.exerciseId!)) {
        res.status(400).json({ success: false, error: 'This exercise is not a weightlifting lift.' })
        return
      }
      await setOwnMax(req.userId!, body.exerciseId!, body.weight, body.date ? date : null)
    }
    res.status(201).json({ success: true, data: await getWeightliftingSummary(req.userId!) })
  } catch (error) {
    log.error('weightlifting postMax failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * DELETE /api/weightlifting/maxes/:id
 * Remove one of the athlete's dated maxes. Answers with the new summary.
 */
export const deleteMax = async (req: AuthRequest, res: Response) => {
  try {
    if (!(await removeMax(req.userId!, req.params.id))) {
      res.status(404).json({ success: false, error: 'Max not found.' })
      return
    }
    res.json({ success: true, data: await getWeightliftingSummary(req.userId!) })
  } catch (error) {
    log.error('weightlifting deleteMax failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}

/**
 * PUT /api/weightlifting/list/:exerciseId  { state: 'hidden' | 'added' | 'default' }
 * The athlete's own lift list: hide a catalogue lift, add another strength
 * exercise, or put it back as the catalogue has it. Answers with the new summary.
 */
export const putListItem = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(liftListSchema, req.body, res)
    if (!body) return
    const problem = await checkListChange(req.userId!, req.params.exerciseId, body.state)
    if (problem) {
      res.status(problem === 'Exercise not found' ? 404 : 400).json({ success: false, error: problem })
      return
    }
    await setLiftListState(req.userId!, req.params.exerciseId, body.state)
    res.json({ success: true, data: await getWeightliftingSummary(req.userId!) })
  } catch (error) {
    log.error('weightlifting putListItem failed', error)
    res.status(500).json({ success: false, error: 'Server error' })
  }
}
