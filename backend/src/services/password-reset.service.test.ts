import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codeMatches, generateCode, hashCode, normalizeCode } from './password-reset.service'

test('codes are six digits, leading zeros kept', () => {
  for (let i = 0; i < 500; i++) assert.match(generateCode(), /^\d{6}$/)
})

test('codes are spread out, not repeated', () => {
  const seen = new Set(Array.from({ length: 200 }, generateCode))
  // 200 draws from a million: a handful of repeats at most, never a stuck generator
  assert.ok(seen.size > 190)
})

test('what a user may type', () => {
  assert.equal(normalizeCode('042917'), '042917')
  assert.equal(normalizeCode(' 042 917 '), '042917')
  assert.equal(normalizeCode('42917'), null)
  assert.equal(normalizeCode('0429170'), null)
  assert.equal(normalizeCode('04291a'), null)
  assert.equal(normalizeCode(42917), null)
  assert.equal(normalizeCode(undefined), null)
})

test('a code matches only its own row', () => {
  const stored = hashCode('row-a', '123456')
  assert.equal(codeMatches('row-a', '123456', stored), true)
  assert.equal(codeMatches('row-a', '123457', stored), false)
  // The same code under another row's id is a different hash (salted), so rows never collide
  assert.notEqual(hashCode('row-b', '123456'), stored)
  assert.equal(codeMatches('row-b', '123456', stored), false)
})

test('a malformed stored hash never matches (and never throws)', () => {
  assert.equal(codeMatches('row-a', '123456', 'not-hex'), false)
  assert.equal(codeMatches('row-a', '123456', ''), false)
})
