import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBoard } from './wod-scan.service'

// The shape nvidia/nemotron-3.5-super-vl returned for the test boards (2026-12-12)
const SMOKY = `{"wods":[
  {"name":"SMOKY","format":"amrap","timeCapMinutes":14,"rounds":null,"repScheme":null,"intervalSeconds":null,"workSeconds":null,"restSeconds":null,"alternate":false,
   "movements":[{"name":"T2B","reps":10,"weightKg":null,"weightKgFemale":null,"distanceM":null,"calories":null,"note":null},
                {"name":"WB","reps":15,"weightKg":9,"weightKgFemale":6,"distanceM":null,"calories":null,"note":null},
                {"name":"Run","reps":null,"weightKg":null,"weightKgFemale":null,"distanceM":200,"calories":null,"note":null},
                {"name":"Power Clean","reps":5,"weightKg":60,"weightKgFemale":40,"distanceM":null,"calories":null,"note":null}]},
  {"name":null,"format":null,"timeCapMinutes":null,"rounds":null,"repScheme":null,"alternate":false,
   "movements":[{"name":"scale","reps":null,"note":"knee raises, 6/4 ball"}]}]}`

const PARTS = '```json\n{"wods":[{"name":"Part B","format":"fortime","timeCapMinutes":12,"repScheme":[21,15,9],"alternate":false,"movements":[{"name":"Thrusters","weightKg":43,"weightKgFemale":29},{"name":"C2B pull-ups"},{"name":"Bike","calories":null,"note":"cal"}]},{"name":"Part A","format":"emom","rounds":10,"intervalSeconds":60,"alternate":true,"movements":[{"name":"Snatch","reps":3,"note":"@70%"},{"name":"burpees","reps":12}]}]}\n```'

test('a board with a scaling line: the WOD, without a fake second one', () => {
  const wods = parseBoard(SMOKY)
  assert.equal(wods.length, 1)
  const [w] = wods
  assert.equal(w.name, 'SMOKY')
  assert.equal(w.spec.format, 'amrap')
  assert.equal(w.spec.capSec, 14 * 60)
  assert.deepEqual(w.spec.movements.map((m) => m.name), ['T2B', 'WB', 'Run', 'Power Clean'])
  assert.equal(w.spec.movements[2].distanceM, 200)
  assert.equal(w.spec.movements[3].weightKg, 60)
})

test("men's / women's loads: the athlete's own", () => {
  assert.equal(parseBoard(SMOKY, { female: true })[0].spec.movements[3].weightKg, 40)
  assert.equal(parseBoard(SMOKY, { female: false })[0].spec.movements[3].weightKg, 60)
})

test('two parts, in board order, from a fenced reply', () => {
  const wods = parseBoard(PARTS)
  assert.deepEqual(wods.map((w) => w.name), ['Part B', 'Part A'])
  assert.deepEqual(wods[0].spec.scheme, [21, 15, 9])
  assert.equal(wods[0].spec.capSec, 720)
  assert.equal(wods[1].spec.alternate, true)
  assert.equal(wods[1].spec.rounds, 10)
  assert.equal(wods[1].spec.movements[0].note, '@70%')
})

test('no JSON, broken JSON or no workouts: nothing, never a throw', () => {
  for (const text of ['', 'I cannot see a board.', '{"wods": [', '{"wods":[]}', '{"wods":"none"}', '{"wods":[{"format":"amrap","movements":[]}]}']) {
    assert.deepEqual(parseBoard(text), [], text)
  }
})

test('loads left in a note or the name, and calories in the name, are put where they belong', () => {
  const text = JSON.stringify({ wods: [{ format: 'fortime', repScheme: [21, 15, 9], movements: [
    { name: 'Thrusters 43/29' }, { name: 'WB', reps: 15, note: '9/6' }, { name: 'Cal Bike' }, { name: 'Cal Row', reps: 12 },
  ] }] })
  const [m1, m2, m3, m4] = parseBoard(text)[0].spec.movements
  assert.equal(m1.name, 'Thrusters')
  assert.equal(m1.weightKg, 43)
  assert.equal(parseBoard(text, { female: true })[0].spec.movements[0].weightKg, 29)
  assert.equal(m2.weightKg, 9)
  assert.ok(!m2.note)
  assert.equal(m3.note, 'cal')
  assert.equal(m4.calories, 12)
  assert.equal(m4.reps ?? null, null)
})
