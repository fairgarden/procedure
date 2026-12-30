import { describe, expect, it } from 'vitest'
import { addCommittee } from '../lib/forms/outline.ts'
import { goesAgainst, type DecidedOn } from '../lib/handbook/against.ts'
import type { Deciding } from '../lib/handbook/bodies.ts'
import { checklistOf } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook } from '../lib/handbook/model.ts'
import { STARTERS, buildStarter } from '../lib/handbook/starters.ts'
import { answering } from './helpers/answering.ts'

/** Whether what a meeting decided goes against a document in force. */

const starting = (handbook: Handbook, id: string, given: Record<string, unknown> = {}): Handbook => {
  const starter = STARTERS.find((candidate) => candidate.id === id)!
  buildStarter(handbook, starter, answering(starter.questions!, given))
  return handbook
}
/** The treasurer approves what is in the budget up to $250, the executive committee up to $1,000, and the members the rest. */
const garden = (given: Record<string, unknown> = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  addCommittee(handbook, 'Events Committee')
  starting(handbook, 'spending-money', given)
  return starting(handbook, 'events')
}
const events = (handbook: Handbook): Deciding => `committee:${Object.values(handbook.committees).find(({ name }) => name === 'Events Committee')!.id}`
const decided = (more: Partial<DecidedOn> = {}): DecidedOn => ({ body: 'membership', heldOn: '2027-01-12', ...more })
const against = (handbook: Handbook, decision: DecidedOn, before = handbook) => goesAgainst(before, handbook, decision)

describe('what a decision goes against', () => {
  it('is the rule on spending, where that leaves such a cost to somebody above whoever decided it', () => {
    const handbook = garden()
    expect(against(handbook, decided({ body: 'executive', budget: 5000 }))).toEqual([
      { policy: 'who-approves-spending', title: 'Who approves spending', says: 'It costs $5,000, which is approved by the members at a meeting, and it was decided by the executive committee.' },
    ])
    // It might be in the budget, or it might not: nothing says that it goes against the rule.
    expect(against(handbook, decided({ body: 'executive', budget: 900 }))).toEqual([])
    expect(against(handbook, decided({ body: events(handbook), budget: 900 }))).toMatchObject([{ says: expect.stringContaining('the executive committee, or by the members at a meeting') }])
    // The treasurer has their part to do still, whoever decided it.
    expect(against(handbook, decided({ body: events(handbook), budget: 100 }))).toEqual([])
    // Nobody is above everybody who votes.
    expect(against(handbook, decided({ budget: 50_000 }))).toEqual([])
    // Nothing is said of what it costs.
    expect(against(handbook, decided({ body: 'executive' }))).toEqual([])
  })

  it('is nothing where the budget gives that body as much to spend', () => {
    const handbook = garden()
    const { form } = checklistOf(handbook).find(({ id }) => id === 'adopting-a-budget')!
    form!.build(handbook, answering(form!.questions, { year: '2027', income: [], expenses: [{ label: 'The spring fair', amount: '900', category: 'Events', 'spent-by': 'the Events Committee', reason: 'Stalls.' }] }))
    expect(against(handbook, decided({ body: events(handbook), budget: 900 }))).toEqual([])
    expect(against(handbook, decided({ body: events(handbook), budget: 901 }))).toHaveLength(1)
  })

  it('is the rule on events, where one is held sooner than that lets anybody', () => {
    const handbook = garden()
    const soon = decided({ event: true, day: '2027-01-14' })
    expect(against(handbook, soon)).toEqual([{ policy: 'holding-an-event', title: 'Holding an event', says: expect.stringContaining('Leave time to tell people about it') }])
    // What else it asks, as who is in charge on the day, nobody has said is not so.
    expect(against(handbook, { ...soon, day: '2027-03-06' })).toEqual([])
    expect(against(handbook, { ...soon, day: undefined })).toEqual([])
    // Something that is bought by that day is no event.
    expect(against(handbook, { ...soon, event: undefined })).toEqual([])
    expect(against(emptyHandbook(), { ...soon, budget: 5 })).toEqual([])
  })

  it('is the other of two policies that a new number has say different things', () => {
    const before = garden({ emergency: 'yes' })
    const spending = before.policies['who-approves-spending'] as ChoicePolicy
    // A table that has the members approve every purchase above $250.
    before.policies['who-decides-what'] = {
      id: 'who-decides-what', standard: 'meetings.fairgarden.org/policies/decision-threshold', title: 'Who decides what', topic: 'voting', kind: 'choice', lead: 'It is decided by', examples: [],
      facts: [{ id: 'decision-kind', type: 'choice', label: 'what it is about', choices: [{ id: 'purchases', label: 'a purchase' }, { id: 'other', label: 'something else' }] }, ...spending.facts.filter(({ id }) => id === 'expense-cost')],
      outcomes: [{ id: 'executive', label: 'the executive committee' }, { id: 'treasurer', label: 'the treasurer' }, { id: 'members', label: 'the members' }],
      cases: [{ id: 'small', condition: { match: 'all', tests: [{ fact: 'expense-cost', compare: 'at-most', to: { number: 250 } }] }, outcome: 'treasurer' }],
      otherwise: 'members',
    }
    const setting = decided({ setting: 'who-approves-spending' })
    // They disagreed on one thing before: what is new is said, and what they differed on already is not this decision's.
    expect(against(before, setting)).toEqual([])
    const after = structuredClone(before)
    const changed = after.policies['who-approves-spending'] as ChoicePolicy
    changed.examples.push({ id: 'a-pump', title: 'A pump', facts: { emergency: false, 'expense-cost': 400, 'in-budget': true }, expect: { outcome: 'treasurer' } })
    expect(against(after, setting, before)).toEqual([{ policy: 'who-decides-what', title: 'Who decides what', says: '“A pump” is for the treasurer by “Who approves spending”, and for the members by “Who decides what”.' }])
    // Nor is it anything for a decision that changed no number.
    expect(against(after, decided(), before)).toEqual([])
  })
})
