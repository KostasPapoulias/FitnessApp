import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { focusOf, isTrainingFocus } from '../lib/trainingFocus'
import { WEIGHTLIFTING_BRIEF, focusBrief, mentionsLifts } from './ai-focus.service'
import { AI_PERSONA, personaFor } from './ai.service'
import { mergeRepeats } from './ai-tools.service'

describe('training focus', () => {
  it('reads unknown or missing values as mixed', () => {
    assert.equal(focusOf(null), 'mixed')
    assert.equal(focusOf('powerlifting'), 'mixed')
    assert.equal(focusOf('weightlifting'), 'weightlifting')
    assert.equal(isTrainingFocus('cardio'), true)
    assert.equal(isTrainingFocus(''), false)
  })
})

describe('mentionsLifts', () => {
  it('spots the Olympic lifts in English and Greek', () => {
    for (const m of ['How is my snatch?', 'clean & jerk tomorrow', 'C&J opener', 'weightlifting session', 'Πόσο να κάνω αρασέ;', 'επολέ ζετέ σήμερα']) {
      assert.equal(mentionsLifts(m), true, m)
    }
  })
  it('leaves other training alone', () => {
    for (const m of ['Give me a chest workout', 'Πρόγραμμα για πόδια', 'How is my recovery?']) {
      assert.equal(mentionsLifts(m), false, m)
    }
  })
})

describe('focus briefs', () => {
  it('gives a weightlifter the full brief, with the same-family rule', () => {
    assert.equal(focusBrief('weightlifting'), WEIGHTLIFTING_BRIEF)
    assert.match(WEIGHTLIFTING_BRIEF, /NEVER prescribe a weight as a % of another lift's max/)
    assert.match(WEIGHTLIFTING_BRIEF, /do NOT\s+draft it with propose_workout/)
  })
  it('adds nothing for mixed, and a short section otherwise', () => {
    assert.equal(personaFor('mixed'), AI_PERSONA)
    for (const f of ['bodybuilding', 'calisthenics', 'cardio'] as const) {
      const persona = personaFor(f)
      assert.ok(persona.startsWith(AI_PERSONA))
      assert.match(persona, new RegExp(`focus: ${f}`))
    }
  })
})

describe('mergeRepeats', () => {
  it('merges identical sets in a row, and only in a row', () => {
    assert.deepEqual(mergeRepeats(['36kg x3', '39kg x3', '39kg x3', '39kg x3', '36kg x3']), ['36kg x3', '39kg x3, 3 sets', '36kg x3'])
    assert.deepEqual(mergeRepeats([]), [])
  })
})
