# Weightlifting (Olympic lifting)

Design notes, the coaching knowledge behind the numbers, and what's planned.
Written Dec 2026 while building phase 1. The section **For the AI coach** is
meant to be pasted into (or loaded by) the coach's system prompt when the AI is
extended to weightlifting.

## What exists (phase 1)

- **Modality "Weightlifting"**, separate from Strength. The athlete picks lifts,
  not muscle groups.
- **Lifts** (`prisma/exercise-catalogue.ts`, `LIFTS`): Snatch, Clean, Jerk,
  Clean & Jerk, Clean Pull, Snatch Balance, plus the existing Barbell Overhead
  Squat, Front Squat and Full (back) Squat, linked rather than duplicated.
  `Exercise.liftBase` names the max a percentage refers to; `liftStyle` names
  which options the lift takes. The WOD "Clean and Jerk" / "Snatch Pull" rows
  are untouched because metcons use them.
- **Variants are options on the set, not separate exercises**: start (floor,
  hang above / at / below the knee, blocks; front or behind the neck for the
  jerk) and receive (squat, power, muscle, split; push for the jerk).
  Beginners are offered fewer options than advanced lifters (mobile
  `lib/weightlifting.ts`).
- **Sets**: a lift set is a STRENGTH set (weight × reps, so volume, fatigue and
  history work unchanged) plus a `SetLift` row: `madeReps`, `start`, `receive`.
  Every rep's make / miss is logged; a miss still costs fatigue.
- **Records**: hand-entered bests (setup) are `LiftRecord`s. Bests from logged
  sets are never stored: they're computed from `SetLift`, so deleting a session
  can't leave a stale PR.
- **Bests and PRs** (`services/weightlifting.service.ts`): any made rep proves a
  single at that weight; a set with every rep made also proves an N-rep best.
  Bests are kept per lift × variant × rep count. A set is a PR when it beats
  the best for its key; a first best is reported with `previous: null`.
  POST `/workout/sessions/:id/sets` answers with `prs`.
- **Maxes**: a lift's max is its best classic single (floor, squat or split
  receive; any jerk from the front). A C&J also proves the clean and the jerk.
  Missing maxes are estimated (below) and always marked `source: 'estimate'`.
- **Experience** (`WeightliftingProfile`): beginner / intermediate / advanced,
  separate from the general fitness level.
- **Loading steps** (mobile): 2.5 kg normally (the small change plates); 1 kg
  within the top 10% of the max, where PRs are made.
- **Rest by intensity**: 1:30 below 75%, 2:00 from 75%, 3:00 from 85%, unless
  the athlete sets it by hand.
- **API**: `GET /api/weightlifting/summary`, `PUT /api/weightlifting/profile`,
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

1. **Core (done)**: modality, lifts with options, records and experience in
   setup, % plan, made / missed per rep, receive type, rest by intensity, PR
   detection, per-lift history.
2. **Training**: warm-up generator and custom warm-ups, complexes, session
   types, suggestions ("a double at 80% = 64 kg"; "PR window": readiness good,
   recent heavy makes, nothing maximal for a few days), the technique estimate
   from the ratios, a Prilepin volume hint.
3. **Mental side**: miss reasons (forward, behind, early arm pull,
   didn't commit / hesitated, footwork), comfort zone (heaviest % with ≥ 80%
   make rate), a cue per lift, mock meet mode (three attempts, competition clock).
4. **Coach**: entering a coach's program; the AI coach (below).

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
