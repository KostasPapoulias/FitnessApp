import type { ChatCompletionCreateParamsNonStreaming } from 'openai/resources/chat/completions'
import prisma from '../lib/prisma'
import { getAiClient, resolveAiProvider } from '../lib/aiProvider'
import { log } from '../lib/logger'
import { assertWithinBudget, recordUsage } from './ai-budget.service'
import { specFromLoose, type LooseMovement, type LooseWod } from './wod-input'
import { prepareWod } from './wod-records.service'
import { loadPair, namesCalories, type BOARD_MIME, type WodSpec } from './wod.service'

/**
 * A photo of the box's whiteboard → the WOD(s) written on it.
 *
 * The phone sends the photo (a resized JPEG, base64); a vision model reads
 * it into loose JSON (BOARD_PROMPT); `parseBoard` keeps the entries that are
 * real WODs; and the movement names go through the same matching as the
 * coach's drafts ("C2B" → Chest-to-Bar Pull-Up, unknown ones stay text).
 * The photo is passed through and never stored. The athlete always checks
 * the result in the builder before doing it.
 *
 * The model is the provider's vision model (AI_VISION_MODEL, see
 * lib/aiProvider.ts): the coach's model reads text only.
 */

export class WodScanError extends Error {
  constructor(message: string, readonly code: 'not_available' | 'unreadable' | 'nothing_found') {
    super(message)
    this.name = 'WodScanError'
  }
}

/** English, shown to the athlete (translated by the server like every message) */
export const SCAN_MESSAGES = {
  notAvailable: 'Reading board photos is not set up on this server.',
  unreadable: 'Could not read that photo. Try again in a moment.',
  nothingFound: 'No WOD found on that photo. Try again with the whole board in view, straight on and in focus.',
} as const

export const BOARD_PROMPT = `You read a photo of a gym whiteboard and return the WOD(s) written on it as JSON only, no prose:
{"wods":[{"name":string|null,"format":"amrap"|"fortime"|"emom"|"intervals"|"deathby","timeCapMinutes":number|null,"rounds":number|null,"repScheme":number[]|null,"intervalSeconds":number|null,"workSeconds":number|null,"restSeconds":number|null,"alternate":boolean,"movements":[{"name":string,"reps":number|null,"weightKg":number|null,"weightKgFemale":number|null,"distanceM":number|null,"calories":number|null,"note":string|null}]}]}
Rules:
- One entry per separate workout on the board ("Part A", "Part B"…), in the order written. Its name is the board's title for it ("Smoky", "Part B") or null.
- "AMRAP 14'" or "AMRAP 14" = format amrap, timeCapMinutes 14. "For time" = fortime; "cap 12" or "TC 12" = timeCapMinutes 12. "3 RFT" or "3 rounds for time" = fortime, rounds 3.
- "21-15-9" is a repScheme: reps of every movement in each round; leave the movements' reps null.
- "EMOM 10" = emom, rounds 10, intervalSeconds 60. "E2MOM 5" or "every 2 min x5" = emom, intervalSeconds 120, rounds 5. With "odd/even" or "alt", alternate is true.
- "Tabata" = intervals, workSeconds 20, restSeconds 10, rounds 8. "Death by" = deathby.
- "43/29" or "60/40kg" = weightKg 43, weightKgFemale 29. Pounds ("95/65 lb", "#") are converted to kg.
- "200m Run" = distanceM 200. "Cal Row", "15 cal bike" = calories. A movement's number is reps unless it is metres or calories.
- Write the movement names as on the board ("T2B", "Wall balls", "C2B"). A "%" load or a height goes in the note.
- Scaling lines ("scale: …"), dates, warm-ups and coach comments are not workouts: put scaling in a note or leave it out.
- Leave anything you cannot read null. If the photo has no workout, return {"wods":[]}.`

/**
 * What the model sometimes leaves where it doesn't belong: a "43/29" load in
 * the note or at the end of the name ("Thrusters 43/29"), or "cal" in the
 * name with no calories (a "Cal Bike" in a 21-15-9 is calories each round).
 */
function tidyMovements<W extends LooseWod>(wod: W): W {
  if (!Array.isArray(wod.movements)) return wod
  const movements = (wod.movements as LooseMovement[]).map((raw) => {
    const m = { ...raw }
    let name = typeof m.name === 'string' ? m.name.trim() : ''
    const hasLoad = typeof m.weightKg === 'number' && m.weightKg > 0
    // "Thrusters 43/29" → name "Thrusters", loads 43 / 29
    const tail = name.match(/^(.*?)[\s,@]+(\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?\s*(?:kg|kgs)?)$/i)
    if (tail && loadPair(tail[2])) {
      name = tail[1].trim()
      if (!hasLoad) Object.assign(m, weights(loadPair(tail[2])!))
    }
    // A note that is only "9/6" is the load
    const notePair = typeof m.note === 'string' ? loadPair(m.note) : null
    if (notePair && !(typeof m.weightKg === 'number' && m.weightKg > 0)) {
      Object.assign(m, weights(notePair))
      m.note = null
    }
    // "Cal Bike" with no number: the reps (or the scheme) are calories
    if (namesCalories(name) && !m.calories && !m.distanceM) {
      if (typeof m.reps === 'number') {
        m.calories = m.reps
        m.reps = null
      } else if (!m.note) {
        m.note = 'cal'
      }
    }
    return { ...m, name }
  })
  return { ...wod, movements }
}

const weights = (pair: { men: number; women: number }) => ({ weightKg: pair.men, weightKgFemale: pair.women })

/** The model's text → the WODs in it that are complete, as specs. Pure. */
export function parseBoard(text: string, { female = false } = {}): { name: string | null; spec: WodSpec }[] {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return []
  let parsed: { wods?: unknown }
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch {
    return []
  }
  const entries = Array.isArray(parsed.wods) ? parsed.wods : []
  return entries.flatMap((entry) => {
    const loose = tidyMovements((entry ?? {}) as LooseWod & { name?: unknown })
    try {
      const spec = specFromLoose(loose, { female })
      const name = typeof loose.name === 'string' && loose.name.trim() ? loose.name.trim().slice(0, 120) : null
      return [{ name, spec }]
    } catch {
      // Not a workout (a scaling line read as one, an unreadable part): dropped
      return []
    }
  })
}

/**
 * Read a board photo for the athlete: their women's / men's loads, names
 * matched to their exercises, incomplete entries dropped.
 */
export async function scanBoard(userId: string, image: { base64: string; mime: (typeof BOARD_MIME)[number] }) {
  const provider = resolveAiProvider()
  if (!provider.visionModel) throw new WodScanError(SCAN_MESSAGES.notAvailable, 'not_available')
  await assertWithinBudget(userId)

  const profile = await prisma.userProfile.findUnique({ where: { userId }, select: { gender: true } })
  const female = profile?.gender?.toLowerCase().trim() === 'female'

  const request = {
    model: provider.visionModel,
    temperature: 0.1,
    // Two or three WODs of JSON fit well inside this
    max_tokens: 3000,
    // Thinking off: on this host its tokens use up max_tokens before any JSON
    ...(provider.name === 'nvidia' ? { chat_template_kwargs: { enable_thinking: false } } : {}),
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: BOARD_PROMPT },
        { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.base64}` } },
      ],
    }],
  } as ChatCompletionCreateParamsNonStreaming

  let text = ''
  try {
    const result = await getAiClient(provider).chat.completions.create(request)
    await recordUsage(userId, result.usage, { modelName: provider.visionModel })
    text = result.choices[0]?.message?.content ?? ''
  } catch (error) {
    log.error('board scan failed', error, { model: provider.visionModel })
    throw new WodScanError(SCAN_MESSAGES.unreadable, 'unreadable')
  }

  const found = parseBoard(text, { female })
  // Names matched to exercises; anything still incomplete after that is dropped
  const wods = (
    await Promise.all(found.map(async (w) => {
      try {
        const { spec, unmatched } = await prepareWod(userId, w.spec)
        return [{ name: w.name, spec, unmatched }]
      } catch {
        return []
      }
    }))
  ).flat()

  if (!wods.length) {
    log.warn('board scan found no WOD', { model: provider.visionModel, chars: text.length })
    throw new WodScanError(SCAN_MESSAGES.nothingFound, 'nothing_found')
  }
  return { wods }
}
