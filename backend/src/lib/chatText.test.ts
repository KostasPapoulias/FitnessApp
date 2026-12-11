import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { toChatText } from './chatText'

describe('toChatText', () => {
  it('turns a table into list lines and drops its header', () => {
    const md = [
      '| Focus | Drill | Load |',
      '|-------|-------|------|',
      '| **Vertical finish** | Snatch pull + snatch | 85% = **81 kg** |',
      '| Turnover | Tall snatch<br>no dip | 40% |',
    ].join('\n')
    assert.equal(toChatText(md), [
      '- **Vertical finish**: Snatch pull + snatch · 85% = **81 kg**',
      '- **Turnover**: Tall snatch; no dip · 40%',
    ].join('\n'))
  })

  it('drops rules, bolds headings, unwraps italics', () => {
    const md = 'Intro\n\n---\n\n### Three fixes\n*“Finish tall, then beat the bar down.”* Say it.'
    assert.equal(toChatText(md), 'Intro\n\n**Three fixes**\n“Finish tall, then beat the bar down.” Say it.')
  })

  it('leaves bold, code, lists and bullets alone', () => {
    const md = '**Snatch** — 6 × 1 @ 70% (66 kg)\n* keep the bar close\n- `85%` of the clean\n1. Rest 2 min'
    assert.equal(toChatText(md), md)
  })
})
