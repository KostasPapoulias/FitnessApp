import { Response } from 'express'
import { AuthRequest } from '../server'
import { log } from '../lib/logger'
import { parseBody, parseQuery } from '../lib/validate'
import { logResultSchema, resultsQuerySchema, saveWodSchema } from '../schemas/wod.schema'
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
