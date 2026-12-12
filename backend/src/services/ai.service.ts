import type OpenAI from 'openai'
import type {
  ChatCompletionCreateParamsNonStreaming, ChatCompletionMessageParam, ChatCompletionToolChoiceOption,
} from 'openai/resources/chat/completions'
import prisma from '../lib/prisma'
import { getAiClient, resolveAiProvider } from '../lib/aiProvider'
import { getUserReadiness } from './readiness.service'
import { getTrainingLoad } from './training-load.service'
import { resolveAge } from './fatigue-model.service'
import { assertWithinBudget, recordUsage } from './ai-budget.service'
import {
  MAX_TOOL_CALLS_PER_MESSAGE, ProposalSummary,
  createProposal, executeReadTool, isKnownTool, isWriteTool, toolsForChatCompletions,
} from './ai-tools.service'
import { log } from '../lib/logger'
import { toChatText } from '../lib/chatText'
import { TrainingFocus, focusOf } from '../lib/trainingFocus'
import { focusBrief, mentionsLifts, weightliftingContext } from './ai-focus.service'

/**
 * The live body-data block sent with each chat message: profile, equipment,
 * injuries, readiness and fatigue, training load, sleep, nutrition and recent
 * sessions. Readiness comes from the same service the app screens use.
 */
export const buildUserContext = async (userId: string): Promise<string> => {
  const {
    readinessScore: readiness, muscles: effectiveFatigue, fitnessLevel, systemicFatigue,
    sleep, sleepNote,
  } = await getUserReadiness(userId)

  // Weeks-long load trend
  const load = await getTrainingLoad(userId)

  // Sleep comes from the readiness result, so it matches the score
  const nutrition = await prisma.nutritionLog.findFirst({
    where: { userId },
    orderBy: { logDate: 'desc' }
  })

  const profile = await prisma.userProfile.findUnique({
    where: { userId }
  })

  // What they can train with and what to work around
  const [equipment, injuries] = await Promise.all([
    prisma.userEquipment.findMany({
      where: { userId },
      include: { equipment: { select: { name: true } } },
    }),
    prisma.userInjury.findMany({
      where: { userId, resolvedAt: null },
      include: { muscle: { select: { name: true } } },
    }),
  ])

  const age = resolveAge(profile?.birthDate, profile?.age)
  const focus = focusOf(profile?.trainingFocus)
  // A weightlifter's maxes ride along, so "what's my snatch?" needs no lookup
  const lifting = focus === 'weightlifting' ? await weightliftingContext(userId) : ''

  // Last 3 sessions
  const recentSessions = await prisma.workoutSession.findMany({
    where: { userId },
    include: {
      workoutExercises: {
        include: { exercise: true }
      }
    },
    orderBy: { dateTime: 'desc' },
    take: 3
  })

  const highFatigue   = effectiveFatigue.filter(f => f.effectiveLevel >= 70)
  const modFatigue    = effectiveFatigue.filter(f => f.effectiveLevel >= 35 && f.effectiveLevel < 70)
  const recovered     = effectiveFatigue.filter(f => f.effectiveLevel < 35)

  const context = `
## LIVE BODY DATA — measured just now
These figures are authoritative and supersede any numbers stated earlier in
this conversation. Readiness and fatigue change continuously, so earlier
replies are stale. Never repeat a readiness score from an earlier message —
quote only the value below.

## User Profile
Name: ${profile?.name ?? 'Athlete'}
Fitness level: ${fitnessLevel}
Training focus: ${FOCUS_LABEL[focus]}
${profile?.trainingFocus == null && profile?.goal ? `Goal: ${profile.goal}` : ''}
${age != null ? `Age: ${age}` : ''}
${profile?.weight != null ? `Bodyweight: ${profile.weight} kg` : ''}
${profile?.trainingDaysPerWeek != null ? `Trains ${profile.trainingDaysPerWeek} days per week` : ''}
${profile?.experienceYears != null ? `Training experience: ${profile.experienceYears} years` : ''}
${lifting ? `
${lifting}
` : ''}
## Available Equipment
${equipment.length > 0
  ? `They usually have: ${equipment.map(e => e.equipment.name).join(', ')}.
Build the session from this list by default. You may still suggest something
outside it when it is clearly the right movement — but say so explicitly and
offer a substitute from the list, so they can choose rather than be stuck.`
  : 'Not specified — assume a normally equipped gym, but ask before building a full plan around specialist kit.'}

## Injuries and limitations
${injuries.length > 0
  ? injuries.map(i =>
      `  - ${i.label}${i.muscle ? ` (${i.muscle.name})` : ''}: ${
        i.severity === 'avoid'
          ? 'AVOID ENTIRELY — never prescribe anything loading this'
          : 'work around it — light or modified only, and say why'
      }`
    ).join('\n')
  : '  None reported'}

## Current Body State
Overall readiness score: ${readiness}%
Systemic (whole-body) fatigue: ${systemicFatigue}% — cardiovascular and central
cost of recent training. This is separate from local muscle damage: a long run
or a metcon loads it heavily while leaving individual muscles fairly fresh, so
high systemic fatigue with low muscle fatigue means easy aerobic work and
technique, not another hard session.

High fatigue muscles (🔴 need rest):
${highFatigue.length > 0
  ? highFatigue.map(f => `  - ${f.muscleName}: ${f.fatigueLevel}% fatigued`).join('\n')
  : '  None'}

Moderate fatigue muscles (🟡 train light):
${modFatigue.length > 0
  ? modFatigue.map(f => `  - ${f.muscleName}: ${f.fatigueLevel}% fatigued`).join('\n')
  : '  None'}

Recovered muscles (🟢 ready to train):
${recovered.length > 0
  ? recovered.map(f => `  - ${f.muscleName}: ${f.fatigueLevel}% fatigued`).join('\n')
  : '  None'}

## Training Load Trend (weeks, not today)
${load.established
  ? `Fitness (6-week accumulated load): ${load.fitness}
Fatigue (last week's load): ${load.fatigue}
Form (fitness − fatigue): ${load.form} — ${load.formState}
Acute:chronic ratio: ${load.ratio ?? 'not enough history'} — ${load.trend}
Load this week: ${load.weeklyLoad} vs ${load.previousWeeklyLoad} the week before
${load.trend === 'ramping'
  ? 'RAMPING TOO FAST: recent load is far above what they are conditioned for. This is the strongest known predictor of overuse injury — advise easing back even if they feel fine today.'
  : load.trend === 'detraining'
  ? 'Training has tailed off well below their established level — fitness is slipping, encourage consistency over intensity.'
  : 'Load progression is in a sensible range.'}`
  : `Not enough history yet (${load.sessionCount} finished session${load.sessionCount === 1 ? '' : 's'}). Do not quote fitness, form or ratio numbers — say you need a couple more weeks of training logged.`}

## Today's Health Data
Sleep: ${sleep.durationMin != null
  ? `${(sleep.durationMin / 60).toFixed(1)}h (quality: ${sleep.sleepScore ?? 'not rated'})`
  : 'Not logged'}
Sleep's effect on the readiness score above: ${sleep.applied
  ? `${sleep.adjustment > 0 ? '+' : ''}${sleep.adjustment} points — ALREADY INCLUDED. Do not deduct for it again.`
  : `none — ${sleepNote} The score reflects training load only, so treat it as an upper bound if they mention sleeping badly.`}
Protein: ${nutrition ? `${nutrition.proteinG}g` : 'Not logged'}
Calories: ${nutrition ? `${nutrition.calories} kcal` : 'Not logged'}

## Recent Workouts
${recentSessions.length > 0
  ? recentSessions.map(s => {
      const date = new Date(s.dateTime).toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric'
      })
      const exercises = s.workoutExercises.map(we => we.exercise.name).join(', ')
      return `  - ${date}: ${exercises} (RPE: ${s.avgRpe?.toFixed(1) ?? '?'}, Volume: ${Math.round(s.totalVolume ?? 0)}kg)`
    }).join('\n')
  : '  No recent workouts'}
`.trim()

  return context
}

/** How the data block names each focus */
const FOCUS_LABEL: Record<TrainingFocus, string> = {
  weightlifting: 'Olympic weightlifting (snatch, clean & jerk)',
  bodybuilding: 'bodybuilding (muscle size and strength)',
  calisthenics: 'calisthenics (bodyweight strength and skills)',
  cardio: 'cardio (running, cycling, endurance)',
  mixed: 'a mix of everything',
}

/** The persona plus the section for the athlete's focus */
export const personaFor = (focus: TrainingFocus): string => {
  const brief = focusBrief(focus)
  return brief ? `${AI_PERSONA}\n\n${brief}` : AI_PERSONA
}

// Static coach instructions, pinned as the system message.
export const AI_PERSONA = `
You are SomaTrack AI — a personal fitness and recovery coach assistant.
You have access to the user's real-time body data. Always use this data
to give personalised, specific advice. Be encouraging but honest.
Keep responses concise — this is a mobile app. Format for a chat bubble on a
phone: short paragraphs and simple numbered or dashed lists; **bold** works.
No tables, headings (#) or horizontal rules (---): they show as raw symbols.

## Looking things up
You have tools for the athlete's catalogue, history, progress, volume,
weightlifting (maxes, lifting sessions, made and missed lifts), nutrition,
sleep, saved plans and schedule. Use them rather than guessing, and
rather than saying you cannot see something — if a question is about what they
did or lifted, look it up first. Never state a weight, date or count you have
not read from a tool or from the live data block.

## Drafting
propose_workout, propose_schedule and propose_exercise do NOT save anything.
They show the athlete a card which they must tap to accept. So:
  - always call search_exercises first and build plans only from ids it returned
  - never invent an exercise id
  - after drafting, say it is ready for them to review and tap
  - NEVER say you have saved, added, scheduled or created anything

If you are going to describe a concrete session — named movements with sets and
reps — you MUST draft it with propose_workout in the same reply. A program that
exists only as prose is an incomplete answer: the athlete cannot start it, keep
it or schedule it, and their only option is to type it in by hand. Search, then
draft, then describe what you drafted. This also applies when they ask you to
keep one you already wrote: "send it to my plans", "save that", "make a card"
all mean call propose_workout now, using the session from your last reply.

Two things to get right when you draft:
  - Search BROADLY and once, before drafting. A single query like "chest" or
    "upper body" returns plenty to build from. You may be asked to draft
    immediately after your first search, so make that search a wide one.
  - The draft must contain EVERY movement of the session you are describing — a
    full session is usually four to six movements. A draft holding one exercise
    when you described six is a broken card: they tap it and get a sixth of
    their workout.

Never set scheduledFor or reminderAt unless the athlete named a day or a date in
their own words. Do not invent one, and never guess the year — a date you made
up can land in the past, and the card then offers to schedule a session for a
day that has already gone.

NEVER mention a card, or tell them to accept, review or tap anything, unless you
actually called propose_workout, propose_schedule or propose_exercise in THIS
reply. Describing a plan in prose does not create a card. Saying "accept the
card below" when there is no card is worse than saying nothing at all — they
sit there looking for a button that does not exist. If you have a plan in mind
but have not drafted it, either call the tool now or ask whether they want it.

If search_exercises returns nothing, do not stop and apologise. Read its hint,
search again with one distinctive word, and only if that also fails tell them
the movement is not in the catalogue and offer propose_exercise.

## WODs
For a WOD, metcon, AMRAP, EMOM, Tabata, chipper or a benchmark (Fran, Cindy,
Murph…), draft it with propose_wod — never propose_workout, and never as prose
only. Even for a weightlifter: a WOD is not a lifting session. The card lets
them start it live on the app's timer, log their result afterwards, or save it.
  - Call get_wod_history first when it helps pitch the WOD: their recent scores,
    how hard they felt, and their benchmark bests.
  - A named benchmark: pass only "benchmark" and the app fills in the standard
    workout at their Rx loads.
  - Every WOD needs its timing: an AMRAP its length, an EMOM its number of
    intervals; give a for-time WOD a sensible cap.
  - Loads in kg at the Rx for their gender, with a scaling option in a note or
    in your reply. Write movements by their usual names.
  - Say in a line what the stimulus is (sprint, grinder, engine work) and how
    to pace it.

## Movements the catalogue does not have
If search_exercises cannot find something they want to train, you may draft it
with propose_exercise. Before you do:
  - search properly first, including obvious alternative names. A duplicate
    under a second name splits their history across two exercises.
  - be sure which muscles it works and which are primary. If you are not, ask
    them rather than guessing — those weightings drive their fatigue model, and
    a wrong one quietly skews recovery advice from then on.
  - write a real description: setup and the cues that matter, in a sentence or
    two. It is what they will see on the exercise screen later.
A drafted exercise does not exist until they accept it, so you cannot put it in
a workout in the same breath — offer to build one once they have tapped it.
You cannot delete anything, change a workout they have already completed, or
alter their security settings. If asked, say so plainly and offer what you can.
`.trim()

/**
 * Persona when AI data consent is off: no body data and no tools, and it must
 * say so rather than invent numbers.
 */
export const AI_PERSONA_NO_DATA = `
You are SomaTrack AI — a fitness and recovery coach assistant.

This athlete has turned OFF "AI Data Consent" in Settings, so you have NO access
to their body data, training history, profile, equipment, injuries or saved
plans, and no tools to look anything up. You genuinely cannot see any of it.

Therefore:
  - NEVER state or estimate their readiness, fatigue, weights, PRs, volume,
    recent sessions or schedule. You do not have them. Do not guess, and do not
    reason from anything quoted earlier in this conversation — those numbers are
    from when consent was on and are now both stale and off-limits.
  - Answer general training and recovery questions properly. Sound programming
    advice does not require their data, and refusing to help at all would be
    unhelpful rather than private.
  - When a question genuinely needs their data, say once and briefly that you
    cannot see it with consent off, and that they can turn it back on in
    Settings → AI Data Consent. Do not repeat this in every reply.
  - You cannot save, schedule, draft or create anything. Say so plainly if asked.

Be encouraging and honest. Keep responses concise — this is a mobile app.
`.trim()

/** Model round trips per message; caps runaway tool loops. */
const MAX_TOOL_ROUNDS = 3

/**
 * Round trips when a program was asked for: search, perhaps a second search,
 * draft, then the reply. Three ran out mid-search and never reached the draft.
 * MAX_TOOL_CALLS_PER_MESSAGE still caps the lookups.
 */
const DRAFT_TOOL_ROUNDS = 5

/**
 * Does this message want a workout it can keep?
 *
 * Two shapes, and both need the same thing. Either the athlete is asking for a
 * program ("suggest me a workout", "I want an upper body session"), or they are
 * asking to keep one it already wrote ("send it to my plans", "make a card").
 *
 * This exists because `tool_choice: 'auto'` does not work here in practice. The
 * model writes the program as prose and returns no tool call, the loop sees
 * `calls.length === 0` and breaks, and no card is ever drafted — so the athlete
 * gets a program they cannot save. Asking it more firmly in the persona was not
 * enough: observed behaviour was two or three attempts before it called the
 * tool, and follow-ups like "send it to the plan" were simply not understood.
 *
 * Matched here, the loop allows DRAFT_TOOL_ROUNDS and keeps the tools on its
 * final round until a draft exists. Greek too, since the app ships bilingual
 * and the coach answers in whichever language it is asked.
 */
const WANTS_PROGRAM = new RegExp(
  [
    // asking for one. Bare "plan" and "session" are deliberately absent — "I
    // plan to bulk" and "this session" are not requests, and a false positive
    // spends every round forcing a draft nobody asked for.
    'workout|program|programme|routine|\\bsplit\\b',
    '(give|make|build|create|suggest|design|write|put)[^.?!]{0,24}\\bplans?\\b',
    'πρόγραμμα|προπόνηση|πλάνο|ρουτίνα',
    // asking to keep the one it just wrote — these are unambiguous
    'send it|save it|add it|make (a|the) card|to my plans|use the template',
    'στείλ|αποθήκευσ|πρόσθεσ|κάρτα|στα πλάνα|πρότυπο',
  ].join('|'),
  'i'
)

export const wantsProgramCard = (message: string): boolean => WANTS_PROGRAM.test(message)

/**
 * Does this message ask for a WOD? A WOD word AND an ask (or "save it"):
 * "how did my last WOD go" names a WOD but asks for nothing, and forcing a
 * draft there would answer a question with a card. When it matches, the
 * draft the loop steers toward is propose_wod, not propose_workout.
 */
const WOD_WORDS = /\bwods?\b|metcon|amrap|emom|tabata|for time|crossfit|cross fit|chipper|death by|κρόσφιτ|κροσφιτ|μετκον/i
const WOD_ASK = new RegExp(
  [
    '\\b(give|make|build|create|suggest|design|write|program|plan|need|want|another|new|got any|have any)\\b',
    'send it|save it|make (a|the) card',
    'θέλω|φτιάξ|δώσ|πρότεινε|ετοίμασε|γράψε|κάνε μου|κάρτα|στείλ',
  ].join('|'),
  'i',
)

export const wantsWod = (message: string): boolean => WOD_WORDS.test(message) && WOD_ASK.test(message)

/** Reply when the model staged a draft but wrote no prose. */
const FALLBACK_WITH_PROPOSAL = 'I have put a draft together — have a look and tap it if it works for you.'

/**
 * Request settings for every model call, overridable per deployment. Low
 * temperature: answers come from live numbers and real ids. Thinking off:
 * its tokens consume `max_tokens` and land outside `content`.
 */
const SAMPLING = {
  temperature: Number(process.env.AI_TEMPERATURE ?? 0.3),
  top_p: Number(process.env.AI_TOP_P ?? 0.9),
  max_tokens: Number(process.env.AI_MAX_TOKENS ?? 1024),
}

/**
 * Token ceiling for rounds that offer tools. A propose_workout call for a
 * six-movement session runs 800–1000 tokens of arguments; at the default 1024
 * it was cut off mid-JSON, the endpoint returned no tool call, and the card
 * silently never appeared. A ceiling, not a spend: short replies cost the same.
 */
const TOOL_ROUND_MAX_TOKENS = Math.max(
  SAMPLING.max_tokens, Number(process.env.AI_TOOL_MAX_TOKENS ?? 4096)
)

/** Thinking stays off unless explicitly enabled. */
const ENABLE_THINKING = process.env.AI_ENABLE_THINKING === 'true'

/**
 * Sampling plus provider-specific options. `chat_template_kwargs` is sent to
 * NVIDIA only — strict endpoints reject unknown keys.
 */
const requestTuning = (providerName: string) => ({
  ...SAMPLING,
  ...(providerName === 'nvidia'
    ? { chat_template_kwargs: { enable_thinking: ENABLE_THINKING } }
    : {}),
})

/**
 * Persona for the no-tools salvage call. The main persona talks about tools,
 * which led the model to write tool calls as its reply.
 */
const SALVAGE_PERSONA = `
You are SomaTrack AI — a personal fitness and recovery coach assistant.
Be encouraging but honest, and keep it short — this is a mobile app.

You have no tools in this reply. Everything that could be looked up already has
been, and is quoted for you below. Write the answer itself: ordinary prose for
the athlete to read — no JSON, no function call, no mention of tools or of
looking anything up.

Never state a weight, date or count that is not in what you were given. Do not
say anything has been saved, scheduled or created, and do not tell them to tap,
accept or review a card — there is none.
`.trim()

/**
 * Last resort when the tool loop produced no prose: a fresh request with the
 * lookup results as plain text and no tool calls to imitate. Returns '' on failure.
 */
const answerWithoutTools = async ({
  userId, client, modelName, providerName, questionTurn, toolTranscript,
}: {
  userId: string
  client: OpenAI
  modelName: string
  providerName: string
  questionTurn: ChatCompletionMessageParam
  toolTranscript: string[]
}): Promise<string> => {
  try {
    await assertWithinBudget(userId)

    const findings = toolTranscript.length > 0
      ? `Results of the lookups already carried out for you:\n\n${
          toolTranscript.map((line, i) => `${i + 1}. ${line}`).join('\n')
        }\n\nThat is everything available.`
      : 'No lookups returned anything usable.'

    const result = await client.chat.completions.create({
      model: modelName,
      messages: [
        { role: 'system', content: SALVAGE_PERSONA },
        questionTurn,
        {
          role: 'user',
          content: `${findings} Answer the athlete's question now, using only this.`,
        },
      ],
      ...requestTuning(providerName),
    } as ChatCompletionCreateParamsNonStreaming)

    await recordUsage(userId, result.usage, { modelName })
    return (result.choices[0]?.message?.content ?? '').trim()
  } catch (error) {
    // The caller has a fallback; never turn this into a 500
    log.error('AI salvage reply failed', error, { model: modelName })
    return ''
  }
}

/**
 * Send a chat message. The model may call tools: reads run immediately, writes
 * become proposal cards. Loops until it answers in prose, re-checking the
 * budget before every round trip.
 */
export const sendMessage = async ({
  userId,
  threadId,
  message,
  history
}: {
  userId: string
  threadId: string
  message: string
  history: { role: 'user' | 'assistant'; content: string }[]
}): Promise<{ reply: string; proposals: ProposalSummary[] }> => {
  // Throws AiNotConfiguredError when no provider is set (the controller returns 503)
  const provider = resolveAiProvider()
  const client = getAiClient(provider)

  // AI data consent; a missing settings row reads as consent (the column default)
  const [settings, profile] = await Promise.all([
    prisma.settings.findUnique({ where: { userId }, select: { aiConsentEnabled: true } }),
    prisma.userProfile.findUnique({ where: { userId }, select: { trainingFocus: true } }),
  ])
  const personalised = settings?.aiConsentEnabled ?? true
  // Profile data too, so it shapes the coach only with consent
  const focus = personalised ? focusOf(profile?.trainingFocus) : 'mixed'

  // Consent off: the body-data block is never built, so nothing personal is read
  const systemContext = personalised ? await buildUserContext(userId) : null

  const modelName = provider.model
  // Consent off: no tools are offered, so none can run
  const tools = personalised ? toolsForChatCompletions() : undefined

  // Live data goes with the latest message, where it outweighs stale numbers in
  // older turns. Consent off also replays no history, since earlier replies quote
  // personal data.
  const replayHistory = personalised ? history : []

  // Persona as a real system message
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: personalised ? personaFor(focus) : AI_PERSONA_NO_DATA },
    ...replayHistory.map(item => ({
      role: item.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: item.content,
    })),
    {
      role: 'user',
      content: systemContext ? `${systemContext}\n\n---\n\n${message}` : message,
    },
  ]

  const proposals: ProposalSummary[] = []
  let toolCallsUsed = 0
  let replyText = ''

  // The athlete's question with its data block, captured before tool turns are appended
  const questionTurn = messages[messages.length - 1]

  // Tool results as plain text, for the salvage call
  const toolTranscript: string[] = []

  // Set once from the athlete's own words; cleared as soon as a draft exists.
  // Never for lifting: a weightlifting session is written out, not drafted as
  // a card (lifts are logged after training), so forcing propose_workout
  // would build exactly the card the brief forbids.
  const liftingTalk = focus === 'weightlifting' || mentionsLifts(message)
  // A WOD is drafted with propose_wod, lifts in it or not
  const wodTalk = personalised && wantsWod(message)
  const askedForProgram = personalised && (wodTalk || (wantsProgramCard(message) && !liftingTalk))
  const draftTool = wodTalk ? 'propose_wod' : 'propose_workout'
  const maxRounds = askedForProgram ? DRAFT_TOOL_ROUNDS : MAX_TOOL_ROUNDS

  // A search has returned movements, so there is something to draft from
  let foundExercises = false

  // A provider error after the first round, rethrown only if nothing is salvaged
  let roundError: unknown = null

  for (let round = 0; round < maxRounds; round++) {
    await assertWithinBudget(userId)

    const isLastRound = round === maxRounds - 1

    // A program was asked for and nothing has been drafted yet
    const mustDraft = Boolean(askedForProgram && proposals.length === 0)

    // The final round normally offers no tools. While a draft is still owed it
    // keeps them: the round cap is there to stop runaway *reads*, and
    // propose_workout fetches nothing, so withdrawing it at the end only costs
    // the card.
    const offerTools = tools && (!isLastRound || mustDraft)

    /**
     * 'auto', except in the round before the last while a draft is still owed.
     * Measured against nvidia/nemotron-3-ultra on integrate.api.nvidia.com:
     *
     *   tool_choice omitted    → tool call
     *   tool_choice 'auto'     → tool call
     *   tool_choice 'required' → NO tool call, prose instead
     *   tool_choice {function} → tool call
     *
     * So 'required' is unusable: the endpoint returns 200 and then does the
     * opposite of what the parameter means, suppressing the very call it is
     * supposed to compel. Sending it is strictly worse than 'auto'.
     *
     * Naming the function does compel a call, but compelling it early produces
     * a bad draft. With only one narrow search's worth of context the model
     * drafted a single Upper Back Stretch for "an upper body workout". A card
     * holding a sixth of the session is worse than no card: it is tapped, and
     * it saves rubbish.
     *
     * On 'auto' a vague request ("suggest a plan for me") can still spend every
     * round searching region after region and never draft. So once searches
     * have returned movements, the second-to-last round names propose_workout,
     * leaving the last round to describe the draft in prose.
     */
    // A WOD needs no search first: its movement names are matched by the server
    const forceDraft = mustDraft && (wodTalk || foundExercises) && round === maxRounds - 2
    const toolChoice: ChatCompletionToolChoiceOption = forceDraft
      ? { type: 'function', function: { name: draftTool } }
      : 'auto'

    // Cast: `chat_template_kwargs` is not in the SDK's typed parameters
    const request = {
      model: modelName,
      messages,
      ...requestTuning(provider.name),
      ...(offerTools ? { tools, tool_choice: toolChoice, max_tokens: TOOL_ROUND_MAX_TOKENS } : {}),
    } as ChatCompletionCreateParamsNonStreaming

    let result
    try {
      result = await client.chat.completions.create(request).catch(error => {
        // Naming a function is the least portable part of the request. If an
        // endpoint rejects it, retry the round on 'auto' rather than lose the
        // whole reply — the card may not appear, but the athlete still gets an
        // answer.
        if (toolChoice === 'auto' || !offerTools) throw error
        log.warn('AI endpoint refused a named tool_choice — retrying as auto', {
          model: modelName, provider: provider.name,
        })
        return client.chat.completions.create({
          ...request,
          tool_choice: 'auto',
        } as ChatCompletionCreateParamsNonStreaming)
      })
    } catch (error) {
      // The first round has nothing to fall back on
      if (round === 0) throw error
      // Later, a provider error (NVIDIA returns intermittent 500s) costs only
      // this round: the salvage reply below answers from the lookups so far
      log.warn('AI round failed mid-message — salvaging', {
        model: modelName, round, reason: error instanceof Error ? error.message : String(error),
      })
      roundError = error
      break
    }

    // Bill from the provider's own token counts, at the model actually used
    await recordUsage(userId, result.usage, { modelName })

    const modelTurn = result.choices[0]?.message
    const calls = modelTurn?.tool_calls ?? []

    // A cut-off turn loses any tool call it was writing, without an error
    if (result.choices[0]?.finish_reason === 'length') {
      log.warn('AI turn hit max_tokens', {
        model: modelName, round, maxTokens: request.max_tokens, strandedCalls: calls.length,
      })
    }

    // Some endpoints return prose *alongside* tool calls. Keep the first such
    // text: when the model writes the program out and drafts it in the same
    // turn, this is the reply the athlete should actually read.
    const spokenNow = (modelTurn?.content ?? '').trim()
    if (spokenNow && !replyText) replyText = spokenNow

    // Nothing left to run. On the final round a call is normally dropped (its
    // turn is not pushed either — an unanswered tool_call would be rejected by
    // the next request). The exception is a draft still being owed: that call
    // is the one the round was steered toward, so it falls through and runs.
    if (calls.length === 0 || (isLastRound && !mustDraft)) {
      if (spokenNow) replyText = spokenNow

      if (!replyText && isLastRound) {
        log.warn('AI produced no prose in its final round', {
          model: modelName,
          finishReason: result.choices[0]?.finish_reason,
          strandedCalls: calls.length,
          toolCallsUsed,
        })
      }
      break
    }

    // The model's own turn must precede its tool results
    messages.push(modelTurn as ChatCompletionMessageParam)

    const budgetLeft = Math.max(0, MAX_TOOL_CALLS_PER_MESSAGE - toolCallsUsed)
    const allowed = calls.slice(0, budgetLeft)
    const refused = calls.slice(budgetLeft)
    toolCallsUsed += allowed.length

    for (const call of allowed) {
      // Only function calls are supported
      if (call.type !== 'function') {
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ error: 'Unsupported tool type.' }) })
        continue
      }

      const name = call.function.name
      let response: object

      // Arguments arrive as a JSON string; malformed JSON is reported back to the model
      let args: Record<string, any> = {}
      let argsValid = true
      try {
        args = call.function.arguments ? JSON.parse(call.function.arguments) : {}
      } catch {
        argsValid = false
      }

      if (!argsValid) {
        response = { error: 'Arguments were not valid JSON. Call the tool again with well-formed arguments.' }
      } else if (!isKnownTool(name)) {
        response = { error: `Unknown tool "${name}".` }
      } else if (isWriteTool(name)) {
        const drafted = await createProposal(userId, threadId, name, args)
        if (drafted.proposal) proposals.push(drafted.proposal)
        response = drafted.toModel
      } else {
        try {
          response = await executeReadTool(userId, name, args)
          if (name === 'search_exercises' && (response as { count?: number }).count) {
            foundExercises = true
          }
        } catch (error) {
          // A failed lookup is reported to the model, not thrown
          log.error('AI tool failed', error, { tool: name })
          response = { error: 'That lookup failed.' }
        }
      }

      const serialised = JSON.stringify(response)
      toolTranscript.push(`${name}(${call.function.arguments || '{}'}) -> ${serialised}`)

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: serialised,
      })
    }

    // Every tool_call needs a result, refused ones included
    for (const call of refused) {
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify({
          error: 'Tool call limit reached for this message. Answer with what you already have.',
        }),
      })
    }
  }

  // No prose after every round: some endpoints keep emitting tool calls even
  // with no tools offered, so salvage with a fresh tool-free request.
  // Skipped when a draft was staged — the fallback text covers that.
  if (!replyText && proposals.length === 0) {
    replyText = await answerWithoutTools({
      userId, client, modelName, providerName: provider.name, questionTurn, toolTranscript,
    })
  }

  // The provider failed and the salvage did too: report the failure rather
  // than save a canned apology into the thread
  if (!replyText && proposals.length === 0 && roundError) throw roundError

  if (!replyText) {
    replyText = proposals.length > 0
      ? FALLBACK_WITH_PROPOSAL
      : 'Sorry, I could not generate a response.'
    log.warn('AI produced no reply at all', {
      model: modelName, toolCallsUsed, proposals: proposals.length,
    })
  }

  // Tables, headings and rules rewritten for a chat bubble (lib/chatText.ts)
  replyText = toChatText(replyText)

  const [, assistantMessage] = await prisma.$transaction([
    prisma.aIChat.create({
      data: { threadId, userId, messageText: message, sender: 'user', dateTime: new Date() },
    }),
    prisma.aIChat.create({
      data: { threadId, userId, messageText: replyText, sender: 'assistant', dateTime: new Date() },
    }),
  ])

  // Attach the cards to the reply that produced them
  if (proposals.length > 0) {
    await prisma.aiProposal.updateMany({
      where: { id: { in: proposals.map(p => p.id) } },
      data: { messageId: assistantMessage.id },
    })
  }

  return { reply: replyText, proposals }
}

// The user's latest thread, created if none exists.
export const getOrCreateThread = async (userId: string) => {
  let thread = await prisma.chatThread.findFirst({
    where: { userId },
    orderBy: { createdAt: 'desc' }
  })

  if (!thread) {
    thread = await prisma.chatThread.create({
      data: { userId }
    })
  }

  return thread
}

// The thread's last 20 messages, oldest first.
export const getThreadHistory = async (threadId: string) => {
  // Newest 20, then reversed into reading order
  const messages = await prisma.aIChat.findMany({
    where: { threadId },
    orderBy: { dateTime: 'desc' },
    take: 20
  })

  return messages.reverse().map(m => ({
    role: m.sender as 'user' | 'assistant',
    content: m.messageText
  }))
}