import { strict as assert } from 'node:assert'
import { extractFollowUpIntent } from './followupIntent.ts'

const cases: { text: string; ref: string | null; cat: string | null; action: string | null; due: string | null }[] = [
  {
    text: 'HH 125 வீட்டிற்கு இன்று சென்றேன். தடுப்பூசி பின்தொடர்தல் முடிந்துவிட்டது.',
    ref: '125', cat: 'immunization', action: 'completed', due: null,
  },
  {
    text: 'HH 125க்கு அடுத்த வாரம் ரத்த அழுத்த பரிசோதனைக்கு பின்தொடர்தல் வேண்டும்.',
    ref: '125', cat: 'ncd', action: 'pending', due: null, // due date is non-null; checked below
  },
  {
    text: 'Household 125 immunization follow-up completed.',
    ref: '125', cat: 'immunization', action: 'completed', due: null,
  },
  {
    text: 'Create a blood pressure screening follow-up for household 125 next week.',
    ref: '125', cat: 'ncd', action: 'pending', due: null,
  },
  {
    text: 'கர்ப்பிணி HH 127 வீட்டிற்கு நாளை செல்ல வேண்டும்',
    ref: '127', cat: 'maternal', action: 'pending', due: null,
  },
  // colloquial Tamil
  {
    text: 'HH 126 வீட்டுல இன்னைக்கு தடுப்பூசி முடிஞ்சது',
    ref: '126', cat: 'immunization', action: 'completed', due: null,
  },
]

for (const c of cases) {
  const r = extractFollowUpIntent(c.text)
  assert.equal(r.householdRef, c.ref, `ref for: ${c.text}`)
  assert.equal(r.category, c.cat, `category for: ${c.text}`)
  assert.equal(r.action, c.action, `action for: ${c.text}`)
  if (c.due !== null) assert.equal(r.dueDate, c.due, `due for: ${c.text}`)
}

// due-date hints resolve to a non-null date
assert.ok(extractFollowUpIntent('Create a follow-up for household 125 next week').dueDate, 'next week -> date')
assert.ok(extractFollowUpIntent('அடுத்த மாதம் பின்தொடர்தல்').dueDate, 'next month -> date')

console.log('All follow-up intent tests passed.')
