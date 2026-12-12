import { Response } from 'express'
import { AuthRequest } from '../server'
import { log } from '../lib/logger'
import { parseBody, parseQuery } from '../lib/validate'
import { AiNotConfiguredError } from '../lib/aiProvider'
import { logResultSchema, resultsQuerySchema, saveWodSchema, scanSchema } from '../schemas/wod.schema'
import { AiBudgetError } from '../services/ai-budget.service'
import { scanBoard, SCAN_MESSAGES, WodScanError } from '../services/wod-scan.service'
import { deleteWod, getLibrary, getResults, logResult, saveWod, updateWod, WodError } from '../services/wod-records.service'

/** A WodError is the athlete's input (400, its message shown); anything else is ours (500) */
const fail = (res: Response, error: unknown, what: string) => {
  if (error instanceof WodError) {
    res.status(400).json({ success: false, error: error.message })
    return
  }
  log.error(`wod ${what} failed`, error)
  res.status(500).json({ success: false, error: 'Server error' })
}

/** GET /api/wods — your WODs, the benchmarks (each with your best), recent results */
export const getLibraryHandler = async (req: AuthRequest, res: Response) => {
  try {
    res.json({ success: true, data: await getLibrary(req.userId!) })
  } catch (error) {
    fail(res, error, 'getLibrary')
  }
}

/** POST /api/wods — save a WOD to do again */
export const postWod = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(saveWodSchema, req.body, res)
    if (!body) return
    res.status(201).json({ success: true, data: await saveWod(req.userId!, body) })
  } catch (error) {
    fail(res, error, 'postWod')
  }
}

/** PUT /api/wods/:id */
export const putWod = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(saveWodSchema, req.body, res)
    if (!body) return
    const wod = await updateWod(req.userId!, String(req.params.id), body)
    if (!wod) {
      res.status(404).json({ success: false, error: 'That WOD was not found.' })
      return
    }
    res.json({ success: true, data: wod })
  } catch (error) {
    fail(res, error, 'putWod')
  }
}

/** DELETE /api/wods/:id — its results stay in history */
export const removeWod = async (req: AuthRequest, res: Response) => {
  try {
    if (!(await deleteWod(req.userId!, String(req.params.id)))) {
      res.status(404).json({ success: false, error: 'That WOD was not found.' })
      return
    }
    res.json({ success: true })
  } catch (error) {
    fail(res, error, 'removeWod')
  }
}

/** POST /api/wods/results — a done WOD, live or logged after: a finished session and its score */
export const postResult = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(logResultSchema, req.body, res)
    if (!body) return
    const data = await logResult(req.userId!, { ...body, dateTime: new Date(body.dateTime) })
    res.status(201).json({ success: true, data })
  } catch (error) {
    fail(res, error, 'postResult')
  }
}

/**
 * POST /api/wods/scan — a photo of the board → the WOD(s) on it, for the
 * athlete to check in the builder. Nothing is saved.
 */
export const postScan = async (req: AuthRequest, res: Response) => {
  try {
    const body = parseBody(scanSchema, req.body, res)
    if (!body) return
    const data = await scanBoard(req.userId!, { base64: body.image.replace(/\s+/g, ''), mime: body.mime ?? 'image/jpeg' })
    res.json({ success: true, data })
  } catch (error) {
    if (error instanceof WodScanError) {
      // Nothing on the photo: the athlete retakes it. Not set up: 503
      res.status(error.code === 'not_available' ? 503 : 422).json({ success: false, error: error.message, code: error.code })
      return
    }
    if (error instanceof AiBudgetError) {
      res.status(429).set('Retry-After', String(error.retryAfterSeconds))
        .json({ success: false, error: error.message, retryAfter: error.retryAfterSeconds })
      return
    }
    if (error instanceof AiNotConfiguredError) {
      res.status(503).json({ success: false, error: SCAN_MESSAGES.notAvailable, code: 'not_available' })
      return
    }
    fail(res, error, 'postScan')
  }
}

/** GET /api/wods/results?wodId=|benchmark= — one WOD's history, best marked */
export const getResultsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const query = parseQuery(resultsQuerySchema, req.query, res)
    if (!query) return
    res.json({ success: true, data: await getResults(req.userId!, query) })
  } catch (error) {
    fail(res, error, 'getResults')
  }
}
