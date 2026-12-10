# Weightlifting (Olympic lifting)

Design notes, the coaching knowledge behind the numbers, and what's planned.
Written Dec 2026 while building phase 1. The section **For the AI coach** is
meant to be pasted into (or loaded by) the coach's system prompt when the AI is
extended to weightlifting.

## How a session is recorded (Dec 9 2026 redesign)

Weightlifting is **logged after training, not run live and not pre-planned**.
Real sessions change set by set (how the bar moves, how heavy it feels), so a
plan built beforehand and followed on the phone didn't match how lifters train.
The user's words: the main goal is to remember what was done (sets, reps,
weight and attempts made or missed).

- **The log** (`mobile wl-log`): per lift, rows of `weight × reps × sets`, how
  it was received (power / squat / split…, lifts with options only) and reps
  made. "Same again" copies the last row. The day defaults to today; yesterday
  or another past day can be chosen. No duration is asked for: the server
  estimates one (~2.5 min a set) for the load model.
- **Draft**: kept on the phone (AsyncStorage) until saved; nothing reaches the
  server before that.
- **Saving**: one request, `POST /api/weightlifting/log`. The server creates the
  session on its own date, expands rows into sets (made reps from the first set
  on: 3 × 2 with 5 made → 2, 2, 1), then scores it like an edited past session
  (`rescoreSession` + `recomputeUserFatigue` + `recomputeStrengthEstimates`), so
  fatigue lands on the day it happened. It answers with the bests beaten,
  compared with everything logged before.
- **Briefing** (`wl-brief`): per lift, best and last logged session, both dated,
  with a warning when the last log is over 14 days old (the app only knows what
  was logged). A PR target only for lifts that are maxed (`meta.max`).
- **Warm-up**: a read-only reference behind a floating button, which the
  athlete can hide.
- **No weight prescriptions**: the % builder, presets and the per-lift `pct`
  ranges were removed. (Typing `80%x2x3` in the Dec 10 log is the athlete
  writing down what they did, read against the same family's max only.) They applied a % of a *different* lift's max (a good
  morning at 80 % of the back squat = 100 kg for reps), which is dangerous. Any
  future prescription (coach programs, AI) must be based on the lift's own
  logged history, never on another lift's max.

## The lifting log redesign (Dec 10 2026)

From the athlete's Claude Design export ("SomaTrack Lifting Log"), adapted to
native parts (stack headers, a form-sheet, the system keyboard with a bar on
top) rather than copied pixel for pixel.

- **Log cards**: one per lift or complex. Rows are typed: `110x3x3`,
  `75` (a single), or `80%x2x3` (kg worked out from the card's max: 2.5 kg
  plates, 1 kg from 90%). The same weight × reps as the last row adds sets to
  it, so logging set by set builds `75 × 1 × 3`. Each set has a mark: made,
  or missed with a reason; reps made for multi-rep sets; "caught in power"
  for snatches and cleans, the receive for jerks; for complexes, which part
  failed (the parts after it weren't attempted and get no set). "Copy last
  time" repeats the last session's rows. Feel per lift: easy / good / solid /
  hard / max.
- **Session**: RPE (suggested from the hardest feel; stored on every set, so
  the load model uses it), bodyweight (a WEIGHT biometric on that day), note.
  Still **no duration** (the athlete's decision): it's estimated.
- **Which max a % uses: same family only** (the athlete's rule). Snatch
  variants, pulls and overhead work → Snatch; clean variants → Clean; jerks →
  Jerk; squats → their squat; a complex → its weakest part (C&J when it holds
  a clean and a jerk), switchable on the card. Presses and hinges (push
  press, RDL, good morning) use only their own best single, never another
  lift's max. `pctRef` / `complexBases` in mobile `lib/weightlifting.ts`.
- **Dated maxes** (`LiftMax`): set on the Maxes screen (Tested) or confirmed
  after a session (Logged), past dates allowed. The newest is the max; older
  ones are its history. Without any, the max is read from bests as before.
  A made classic single above a max the athlete set doesn't move it by
  itself: the saved screen asks "New snatch max?". Each logged lift stores the
  max its % was read against (`WorkoutExercise.liftMax`), so old sessions keep
  their %.
- **Stored per lift**: `WorkoutExercise.liftFeel`, `liftMax`, `liftComplex`
  (`{ id, parts }`, the same on each part of a complex).
- **Screens**: home (maxes, this week, lifts with trend, recent sessions),
  log, set sheet, add lift (families, % base, best), build complex, saved,
  lift detail (sets chart vs max in kg or %, reps by intensity per week, make
  rate ≥ 85%, feel trend at 80–89%, bests by receive, history), maxes &
  ratios.
- **API**: `POST /log` takes `marks`, complexes, `feel`, `maxKg`, `rpe`,
  `bodyweight`, `note` (older apps' `made` per row still works) and answers
  with `maxCandidates`; `GET /overview` (180 days of sessions);
  `POST /maxes`, `DELETE /maxes/:id`; the summary adds `maxHistory`.

## What exists

- **Modality "Weightlifting"**, separate from Strength. The athlete picks lifts,
  not muscle groups, grouped by family: snatch, clean, jerk, clean & jerk,
  squats & strength.
- **The lift library** (`prisma/exercise-catalogue.ts`, `LIFTS`): 59 lifts,
  following Catalyst Athletics' categories. Each variation is its own lift,
  the way programs write them, so each keeps its own bests:
  - Snatch: snatch, power, hang (above / below knee), hang power, hip, block,
    block power, pause, no-feet, deficit, tall, muscle, tall muscle, overhead
    squat, snatch balance, heaving snatch balance, drop snatch, pressing
    snatch balance, Sots press, snatch push press, snatch pull, high pull,
    snatch deadlift, halting snatch deadlift.
  - Clean: clean, power, hang (above / below knee), hang power, hip, block,
    block power, pause, no-feet, tall, muscle, clean pull, high pull, clean
    deadlift, halting clean deadlift.
  - Jerk: jerk (split), power, push, squat, behind-the-neck, pause, jerk
    balance, jerk dip, push press, behind-the-neck push press, strict press.
  - Clean & jerk; squats & strength: back squat, front squat, pause front
    squat, deadlift, Romanian deadlift, good morning.
  `Exercise.liftBase` is the max a lift's % refers to (a hang power snatch is
  planned in % of the snatch); `liftStyle` names the receive options;
  `liftMeta` holds family, role, preset start / planned receive, the lifter's
  name for linked rows ("Back Squat"), whether it defines its base's max, and
  default percentages. Existing rows (squats, deadlift, RDL, good morning, the
  WOD power clean, snatch pull and overhead squat) are linked, not duplicated.
- **Maxes**: snatch, clean, jerk, C&J, front squat, back squat, deadlift.
  A base's max is the best classic single of the lift that defines it (the
  Snatch, never a power or hang snatch). Missing maxes are estimated from the
  others and experience, always marked as estimates. Squats and the deadlift
  can also take a rep-based estimate.
- **Building a workout** (mobile `lib/weightlifting.ts`, `LiftPlanCard`):
  - suggested sessions per kind of lift (technique, volume, heavy, build to a
    single, PR attempt; pulls at 90 / 100 / 110%; squats; presses; drills);
  - "build it yourself": sets × reps @ %, or a build-up from one % to another;
  - every set's % can be typed; kg follows. Steps are 2.5 kg, 1 kg in the top
    10% of the max;
  - the PR attempt (lifts that define a max): singles at 70 / 80 / 87 / 93%,
    then max + 1 kg, with today's readiness as a note; without a max, a build
    to a heavy single to set a baseline.
- **Live**: per set, how it was received (a snatch caught in power is logged
  as power, and its PR belongs to that receive), made / missed per rep, and
  why a miss happened (forward, behind, pressed out, hesitated, early arm
  pull, footwork, other).
- **Rest is a guide, not a countdown**: it counts up from the end of the set,
  fills toward the suggested rest (1:30 light, 2:00 from 75%, 3:00 from 85%),
  buzzes once when that's reached, and never moves on by itself.
- **Sets**: a lift set is a STRENGTH set (weight × reps) plus a `SetLift` row:
  `madeReps`, `start`, `receive`, `missReason`.
- **Records**: hand-entered bests are `LiftRecord`s; bests from logged sets
  are computed from `SetLift`, never stored. A PR is a heavier made weight for
  the same lift, received the same way, at the same rep count.
- **Warm-ups** (`mobile/src/lib/warmup.ts`): generated for the day's lifts
  (general and mobility, the Burgener sequence and overhead squats for the
  snatch, clean drills, jerk drills, squat and pull prep), or the athlete's
  own (saved on the phone). A checklist before the first lift; ramp sets
  (bar, then ~40 / 55 / 70 / 85% of the first work set) ticked on each lift's
  first set. Not logged as sets.
- **Complexes** (`lib/complex.ts`): several lifts as one set at one weight;
  the % refers to the weakest part; each part is logged as its own lift, so
  PRs, history and fatigue count it. Made / missed per part.
- **Last time**: each lift's previous session, and today's suggestion (up a
  step when all made, repeat at ≥ 80% made, back off ~5% below that).
- **Volume hint**: reps per zone against Prilepin's table, on the plan card.
- **Plans**: a built workout saved as a template, each set with the % it was
  built from (`TemplateSet.percent`) and complexes in `TemplateExercise.plan`;
  loading follows the current max.
- **Insights**: technique vs strength from known maxes only (snatch / C&J,
  C&J / front squat, clean / back squat, front / back squat, jerk / clean,
  power / full), the comfort zone per competition lift (make rate per band of
  the max at the time, last 120 days), and misses by reason and lift,
  including hesitation at weights made before.
- **Cues**: one reminder per lift (`LiftCue`), shown on sets from 80%.
- **Mock meet** (`lib/meet.ts`): three snatch and three C&J attempts planned
  from the max (≈ 91 / 96 / 100% of the third), the clock (1:00 called, 2:00
  following yourself), +1 kg after a good lift, a break between the lifts,
  results and total; every attempt logged as a single.
- **API**: `GET /api/weightlifting/summary`, `PUT /api/weightlifting/profile`,
  `GET /api/weightlifting/recent?ids=`, `GET /api/weightlifting/insights`,
  `GET /api/weightlifting/overview`, `POST /api/weightlifting/maxes`,
  `DELETE /api/weightlifting/maxes/:id`,
  `PUT /api/weightlifting/lifts/:id/cue`,
  `GET /api/weightlifting/lifts/:exerciseId/history`, and
  `GET /api/exercises?lifts=true`.

## The numbers, and where they come from

These are coaching rules of thumb, not laws. Limb length, bodyweight and level
move them, so the app says "estimate", never "your max".

| Relationship | Value used | Source |
|---|---|---|
| Snatch ÷ C&J | 0.80 (78–83% typical) | Takano; Everett (Catalyst) |
| Clean ÷ front squat | 0.68 beginner / 0.82 intermediate / 0.92 advanced | Takano: FS ≈ 105–110% of C&J for advanced lifters; experience widens the gap (technique, not legs, limits beginners) |
| C&J ÷ clean | 0.97 | the jerk usually limits slightly |
| Front squat ÷ back squat | 0.85 | common coaching heuristic |
| Back squat ÷ clean | 1.25–1.35 | Soviet data via Takano (avg 131%) |

Interpreting the ratios: a big squat with low lifts points to a technique
limit; a lift close to the squat points to a strength limit. "A clean that is
only 70% of your squat" means strength isn't being realised (Archibald).

**Volume by intensity: Prilepin's table** (built from Soviet weightlifters'
training logs):

| Intensity | Reps / set | Optimal total | Range |
|---|---|---|---|
| < 70% | 3–6 | 24 | 18–30 |
| 70–79% | 3–6 | 18 | 12–24 |
| 80–89% | 2–4 | 15 | 10–20 |
| ≥ 90% | 1–2 | 7 | 4–10 |

**Rest**: two studies on elite lifters (Ammar et al.) found 3 min between
maximal clean & jerks kept technique and power better than 2 min. Competition
allows 2 min between consecutive attempts. Light technique work: ~1.5 min, or
"on the minute" (a new set starts every minute; Catalyst Athletics).

**Complexes** (planned): several movements as one set, e.g. clean + front squat
+ jerk. The weakest part limits the load; keep total reps under ~5 when the
goal is technique and heavy work.

**Warm-ups** (planned): general (ankles, hips, upper back, wrists), then
barbell drills for the day's lift (for the snatch, the Burgener warm-up: down
and up, elbows high and outside, muscle snatch, snatch land, snatch drop, hang
power snatch), then warm-up sets ramping from the empty bar to the first work
set (e.g. bar × 3, 40% × 3, 50% × 2, 60% × 2, 70% × 1).

**Session types** (planned): technique (≤ ~75%, positions, complexes, on the
minute), strength (squats, pulls at 90–110% of the lift, presses), heavy (build
to a daily max), mixed. The clean & jerk suits heavier percentage work; the
snatch is more speed- and technique-limited (position stand on weightlifting
for sports performance).

**The mental side**: under stress, complex skills like the snatch and clean
break down before slower lifts do, and lifters often miss weights they're
strong enough for. A 2015 systematic review (Tod & Edwards, Sports Medicine)
found imagery, self-talk and goal setting usually improve strength
performance; motivational self-talk and imagery also hold up in later reviews
(Cusimano et al.). Practical tools: repeated singles at 80–85% to make heavy
weights familiar, one cue per lift, low-stakes mock meets.

## Phases

1. **Done**: library, records and experience, the after-training log (draft,
   past dates, receive and made per row), briefing, warm-up reference, history,
   technique estimate, comfort zone, miss patterns, cues, mock meet.
   **Removed** (Dec 9): live lifting workout, % builder, presets, PR attempt,
   guide rest, complexes, last-time suggestions, Prilepin hint, saved plans.
   Sections below that describe those are kept as background knowledge only.
2. **Next**: a coach's program; the AI coach (below) using all of the above.

## For the AI coach

> You are coaching weightlifting (snatch, clean & jerk) inside SomaTrack. Work
> from the athlete's data, never from assumptions:
>
> - **Maxes** come from `/weightlifting/summary`. `source: 'estimate'` means it
>   was derived from another lift (named in `from`). Say so when you use it,
>   and prefer suggesting a test over trusting it.
> - **Experience matters more than strength.** A beginner's squat says little
>   about their clean; an advanced lifter's front squat predicts it well
>   (clean ≈ 92% of FS). Beginners get fewer, simpler variations and
>   technique-first work (≤ 75%, 2–3 reps); advanced lifters get positional
>   variants, complexes and heavy singles.
> - **Prescribe in % of the right max**: snatch variants, overhead squats and
>   snatch balances use the snatch; cleans and clean pulls use the clean; jerks
>   and push presses use the jerk; the C&J uses the C&J. Pulls go to 90–110%.
>   Round to loadable weights: 2.5 kg steps, 1 kg above 90%.
> - **Volume**: stay inside Prilepin's ranges (80–89%: ~15 total reps; ≥ 90%:
>   4–10). Rest 1.5 min light, 2 min from 75%, 3 min from 85%.
> - **PRs**: only suggest an attempt when readiness is good, recent heavy work
>   (90–95%) was made, and nothing maximal happened in the last few days. A
>   lift with no record yet: suggest setting a baseline, not a max.
> - **Misses**: look at `madeReps` and the receive type. Repeated misses at the
>   same % suggest dropping back 5–10% and rebuilding with doubles; misses only
>   when heavy, with a strong squat, suggest confidence (familiar heavy singles
>   at 80–85%) rather than strength.
> - **The mental side**: treat hesitation and fear as training data, never as a
>   diagnosis. Offer imagery, a single technical cue, and confidence singles.
> - Ratios (snatch ≈ 80% of C&J; FS ≈ 105–110% of C&J; BS ≈ 125–135% of the
>   clean) are diagnostic rules of thumb. Present them as "likely", never as a
>   grade of the athlete.

## Sources

- [How Do You Warm Up For A Weightlifting Exercise? — Catalyst Athletics](https://www.catalystathletics.com/article/2102/How-Do-You-Warm-Up-For-A-Weightlifting-Exercise/) (ramp ladders)
- [Complete Olympic Weightlifting Warmup — Catalyst Athletics](https://catalystathletics.com/video/1527/Complete-Olympic-Weightlifting-Warmup/)
- [Competition flow — IWF](https://iwf.net/weightlifting_/competition-flow/) (1 / 2 minute clock, declaring in 30 s)
- [How Do You Choose Openers & Attempts — Catalyst Athletics](https://catalystathletics.com/article/2026/How-Do-You-Choose-Openers-Attempts-for-Weightlifting-Compet/)
- [Exercise Library — Catalyst Athletics](https://www.catalystathletics.com/exercises/) (the lift families and variations)
- [Drop Snatch](https://www.catalystathletics.com/exercise/312/Drop-Snatch/), [Pressing Snatch Balance](https://www.catalystathletics.com/exercise/81/Pressing-Snatch-Balance/), [Muscle Snatch](https://www.catalystathletics.com/exercise/96/Muscle-Snatch/), [Snatch Deadlift](https://www.catalystathletics.com/exercise/187/Snatch-Deadlift/) — Catalyst Athletics
- [All Hang Positions — Catalyst Athletics](https://catalystathletics.com/article/1917/All-Hang-Positions-Great-Small/)
- [Split Jerk, Power Jerk, Squat Jerk: Why & Who — Catalyst Athletics](https://www.catalystathletics.com/article/2194/Split-Jerk-Power-Jerk-Squat-Jerk-Why-Who/)
- [The Trouble with Pulls: Snatch & Clean Pull Weights — Catalyst Athletics](https://catalystathletics.com/article/1728/The-Trouble-with-Pulls-Snatch-Clean-Pull-Weights/)
- [What your deadlift-to-squat ratio can tell you about your Olympic lifts — Breaking Muscle](https://breakingmuscle.com/what-your-deadlift-to-squat-ratio-can-tell-you-about-your-olympic-lifts/) (power versions ≈ 85% of the full lift)
- [Prilepin's Table for Olympic Weightlifting — Catalyst Athletics](https://catalystathletics.com/article/2229/Prilepins-Table-for-Olympic-Weightlifting/)
- [On The Minute Cycle — Catalyst Athletics](https://catalystathletics.com/olympic-weightlifting-training-program/54/On-The-Minute-Cycle)
- [Effect of 2- vs 3-minute rest on maximal clean technique and performance (Ammar et al.)](https://digitalcommons.georgiasouthern.edu/health-kinesiology-facpubs/205)
- [Comparison of 2- and 3-minute rest periods on maximal jerk technique](https://scholars.georgiasouthern.edu/en/publications/comparison-of-2-and-3-minute-inter-repetition-rest-periods-on-max/)
- [The Relation of Snatch, Clean & Jerk and Squat Weights — Catalyst Athletics](https://catalystathletics.com/article/1786/The-Relation-of-Snatch-Clean-Jerk-and-Squat-Weights/)
- [Why you need to know your snatch to clean & jerk ratio — Breaking Muscle](https://breakingmuscle.com/fitness/why-you-need-to-know-your-snatch-to-clean-and-jerk-ratio)
- [The Burgener Warm-Up — CrossFit](https://games.crossfit.com/article/burgener-warm)
- [How Do You Warm Up For A Weightlifting Exercise — Catalyst Athletics](https://www.catalystathletics.com/article/2102/How-Do-You-Warm-Up-For-A-Weightlifting-Exercise)
- [Weightlifting position stand (Middlesex University)](https://repository.mdx.ac.uk/download/34ace8438bb9c5316dafdccc7235ded2d87fdcd1b2ab807f652d6b07fd062f0e/3158635/Weightlifting%20Position%20Stand_Final.pdf)
- [7 ways stress can harm weightlifting technique — Breaking Muscle](https://breakingmuscle.com/7-ways-stress-can-harm-weightlifting-technique/)
- [A Systematic Review of the Effect of Cognitive Strategies on Strength Performance (Tod & Edwards, 2015)](https://pubmed.ncbi.nlm.nih.gov/26378003/)
- [Psyching-up systematic review (Cusimano et al.)](https://repository.essex.ac.uk/36831/1/Cusimano%20et%20al%20Systematic%20Review%20-%20Final%20Edits%20SCJ.pdf)
