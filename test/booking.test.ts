import { describe, expect, it } from 'vitest'
import { addPosition } from '../lib/forms/outline.ts'
import { itemIn, questionsIn } from '../lib/handbook/checklist.ts'
import { policyInEnglish } from '../lib/handbook/english.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { letInBy, leftToNobody } from '../lib/handbook/left-to.ts'
import { emptyHandbook, type Handbook } from '../lib/handbook/model.ts'
import { proceduresText } from '../lib/handbook/document.ts'
import { textOf } from '../lib/handbook/text.ts'
import { adoptable, answering, type Given } from './helpers/answering.ts'

/** Who books the place for a meeting: asked with how one is held, and a committee’s own is its head’s. */

const PLACE = 'who-books-the-place'

/** A garden with the officers it picked, and nobody else. */
const garden = (...officers: string[]): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden', ...(officers.length > 0 ? { officers } : {}) }))
  return handbook
}
const formOf = (handbook: Handbook) => itemIn(handbook, 'holding-a-meeting')!.form!
const asked = (handbook: Handbook, id: string) => questionsIn(handbook, formOf(handbook)).find((question) => question.id === id)
const picked = (handbook: Handbook) => asked(handbook, 'booker')?.value
/** Answered as the page has it picked, but for what is given. */
const answered = (handbook: Handbook, given: Given = {}): Handbook => {
  const form = formOf(handbook)
  form.build(handbook, answering(questionsIn(handbook, form), given))
  return handbook
}

describe('who books the place for a meeting', () => {
  it('is the vice president, or the secretary where there is none, by the titles they have here', () => {
    expect(picked(emptyHandbook())).toBe('the vice president')
    expect(picked(garden('president', 'vice-president', 'secretary'))).toBe('the vice president')
    expect(picked(garden('president', 'secretary'))).toBe('the secretary')
    expect(picked(garden('president', 'treasurer'))).toBe('an officer')
    for (const [title, said] of [['Vice Chair', 'the vice chair'], ['Vice-President', 'the vice-president']] as const) {
      const handbook = garden('president', 'secretary')
      addPosition(handbook, title, ['officers'])
      expect(picked(handbook)).toBe(said)
    }
  })

  it('is said in plain words, with a place booked before the notice goes out', async () => {
    const handbook = answered(garden())
    const said = textOf(handbook, `policies/${PLACE}.json`)
    for (const words of ['Before the notice of a meeting goes out, the place for it is booked by the first of these that applies:', 'the head of the committee, if a committee is meeting;', 'the vice president, in any other case.']) expect(said).toContain(words)
    expect(proceduresText(handbook)).toContain('makes sure that a place is booked, before anybody is told of the meeting')
    expect(letInBy(handbook, PLACE)).toEqual({ locks: false, by: [{ answer: 'the head of the committee', who: 'its-head' }, { answer: 'the vice president', who: ['position:vice-president'] }] })
    expect(leftToNobody(handbook)).toEqual([])
    await adoptable(handbook, 'as usually answered')
    // Its other names are the same head.
    const policy = handbook.policies[PLACE]
    if (policy.kind !== 'choice') throw new Error('It is a choice')
    for (const label of ['the head of that committee', 'its head']) {
      policy.outcomes[0].label = label
      expect(letInBy(handbook, PLACE)?.by[0]).toEqual({ answer: label, who: 'its-head' })
    }
  })

  it('is one person for every meeting, where they would rather', async () => {
    const handbook = answered(garden(), { booker: 'the secretary', 'committees-place': 'same' })
    expect(policyInEnglish(handbook.policies[PLACE], { currency: 'USD' })).toMatchObject({ lead: 'Before the notice of a meeting goes out, the place for it is booked by the secretary.', items: [] })
    expect(letInBy(handbook, PLACE)?.by).toEqual([{ answer: 'the secretary', who: ['position:secretary'] }])
    await adoptable(handbook, 'the same person')
  })

  it('is asked again as it was answered, and starts from what the documents say', () => {
    const handbook = answered(garden(), { booker: 'the treasurer', 'committees-place': 'same' })
    expect([picked(handbook), asked(handbook, 'committees-place')?.value]).toEqual(['the treasurer', 'same'])
    // Whoever they name, where a policy is all there is to go by.
    const written = answered(garden(), { booker: 'the treasurer' })
    written.answers = {}
    written.written = {}
    expect(picked(written)).toBe('the treasurer')
  })

  it('says so where the words of a committee’s own are changed by hand', () => {
    const handbook = answered(garden())
    const policy = handbook.policies[PLACE]
    if (policy.kind !== 'choice') throw new Error('It is a choice')
    policy.outcomes[0].label = 'whoever has the key'
    expect(leftToNobody(handbook)).toMatchObject([{ policy: PLACE, code: 'answer-reworded', what: 'whoever has the key', before: 'the head of the committee' }])
    expect(letInBy(handbook, PLACE)?.by[0]).toEqual({ answer: 'whoever has the key', who: [] })
  })
})
