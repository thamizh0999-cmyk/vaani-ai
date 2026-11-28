import { strict as assert } from 'node:assert'
import { extractFields } from './extract.ts'

// --- Tamil (full test input) ---
const ta =
  'இன்று 20 வீடுகளுக்கு சென்றேன். 10 கர்ப்பிணி பெண்கள் உள்ளனர். 6 குழந்தைகளுக்கு தடுப்பூசி பின்தொடர்தல் தேவை. 15 பேருக்கு ரத்த அழுத்த பரிசோதனை செய்தேன். 12 பேருக்கு சர்க்கரை பரிசோதனை செய்தேன். 2 பேரை மருத்துவமனைக்கு பரிந்துரை செய்தேன்.'

{
  const r = extractFields(ta)
  assert.equal(r.households_visited, 20, 'households')
  assert.equal(r.pregnant_women, 10, 'pregnant')
  assert.equal(r.immunization_followups, 6, 'immunization')
  assert.equal(r.hypertension_screened, 15, 'hypertension')
  assert.equal(r.diabetes_screened, 12, 'diabetes')
  assert.equal(r.referrals, 2, 'referrals')
  // Not mentioned → must NOT be invented.
  assert.equal(r.children_below_five, null, 'children must stay null')
  assert.equal(r.population_covered, null, 'population must stay null')
}

// --- English ---
{
  const en =
    'Today I visited 20 households. 10 pregnant women are there. 6 children need immunization follow-up. 15 people got blood pressure checked. 12 people got sugar checked. 2 were referred to hospital.'
  const r = extractFields(en)
  assert.equal(r.households_visited, 20, 'en households')
  assert.equal(r.pregnant_women, 10, 'en pregnant')
  assert.equal(r.immunization_followups, 6, 'en immunization')
  assert.equal(r.hypertension_screened, 15, 'en hypertension')
  assert.equal(r.diabetes_screened, 12, 'en diabetes')
  assert.equal(r.referrals, 2, 'en referrals')
  assert.equal(r.children_below_five, null, 'en children null')
  assert.equal(r.population_covered, null, 'en population null')
}

// --- Tamil numerals still supported ---
{
  const r = extractFields('இன்று ௨௦ வீடுகள். ௫ கர்ப்பிணிகள்.')
  assert.equal(r.households_visited, 20, 'tamil numeral households')
  assert.equal(r.pregnant_women, 5, 'tamil numeral pregnant')
}

// --- Tamil number words still supported ---
{
  const r = extractFields('பத்து வீடுகள், ஐந்து கர்ப்பிணிகள்')
  assert.equal(r.households_visited, 10, 'tamil word households')
  assert.equal(r.pregnant_women, 5, 'tamil word pregnant')
}

// --- Explicit zero is reported as zero, not null ---
{
  const r = extractFields('இன்று வீடுகள் zero. கர்ப்பிணிகள் பூஜ்யம்.')
  assert.equal(r.households_visited, 0, 'explicit zero households')
  assert.equal(r.pregnant_women, 0, 'explicit zero pregnant')
}

// --- Children below five requires an age qualifier ---
{
  assert.equal(extractFields('8 குழந்தைகள் 5 வயதுக்குட்பட்ட').children_below_five, 8, 'children under five (Tamil)')
  assert.equal(extractFields('6 children under five').children_below_five, 6, 'children under five (English)')
  // "children" alone (e.g. immunization context) must not map to children_below_five.
  assert.equal(extractFields('6 குழந்தைகளுக்கு தடுப்பூசி').children_below_five, null, 'children in immunization context')
}

// --- Colloquial / informal Tamil ---
{
  const r = extractFields('இன்னைக்கு 25 வீட்டுக்கு போனேன், 8 கர்ப்பிணிங்க இருக்காங்க')
  assert.equal(r.households_visited, 25, 'colloquial households')
  assert.equal(r.pregnant_women, 8, 'colloquial pregnant')
}

// --- Mixed Tamil-English ---
{
  const r = extractFields('இன்று 30 வீடுகள் visited, 12 pregnant women, 5 children under five')
  assert.equal(r.households_visited, 30, 'mixed households')
  assert.equal(r.pregnant_women, 12, 'mixed pregnant')
  assert.equal(r.children_below_five, 5, 'mixed children')
}

// --- Larger Tamil number words ---
{
  assert.equal(extractFields('முப்பது வீடுகள், இருபது கர்ப்பிணிகள்').households_visited, 30, 'முப்பது')
  assert.equal(extractFields('முப்பது வீடுகள், இருபது கர்ப்பிணிகள்').pregnant_women, 20, 'இருபது')
}

console.log('All extraction tests passed.')
