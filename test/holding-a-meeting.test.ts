import { describe, expect, it } from 'vitest'
import { itemIn, shownWith, writtenFor } from '@fairgarden/procedure/lib/handbook/checklist'
import { policyText } from '@fairgarden/procedure/lib/handbook/english'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { daysBefore } from '@fairgarden/procedure/lib/handbook/questions'
import { answering, type Given } from './helpers/answering'

/** What the documents say of the minutes, of the place, and of who does what about a meeting. */

const garden = (settled: Record<string, Given>): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  for (const [id, given] of Object.entries(settled)) {
    const { form } = itemIn(handbook, id)!
    form!.build(handbook, answering(form!.questions, given))
  }
  return handbook
}
const said = (handbook: Handbook, id: string) => policyText(handbook.policies[id], handbook.organization)
const minutes = (given: Given) => said(garden({ 'holding-a-meeting': given }), 'the-minutes-of-a-meeting')

describe('the minutes', () => {
  it('say whose meeting it was, and who gets those of a smaller body', () => {
    const words = minutes({})
    expect(words).toMatch(/^After a meeting of the members, every member is sent a draft of the minutes by the secretary within 7 days\./)
    expect(words).toContain('in a smaller body, such as a committee: everybody on it is sent a draft by whoever took its minutes.')
    expect(words).toContain('a draft until the next meeting of the same body approves it.')
  })

  it('name whoever is reminded once, however many there are', () => {
    expect(minutes({})).toContain('A reminder goes out 2 days before it is due, to the president and the secretary.')
    // One person who runs the meeting and takes the minutes as well.
    for (const chair of ['the secretary', 'The secretary']) expect(minutes({ chair })).toContain('A reminder goes out 2 days before it is due, to the secretary.')
    expect(minutes({ chair: 'the president or the vice president', secretary: 'an officer' })).toContain('to the president or the vice president, and to an officer.')
  })

  it('are due before anybody can be reminded of them, or nobody is', () => {
    expect(minutes({ after: '3', remind: '5' })).toContain('A reminder goes out 2 days before it is due')
    for (const given of [{ after: '1', remind: '5' }, { after: '7', remind: '0' }] satisfies Given[]) expect(minutes(given)).not.toContain('reminder')
    expect([daysBefore(2, 7), daysBefore(5, 3), daysBefore(5, 1), daysBefore(0, 7)]).toEqual([2, 2, 0, 0])
    // So that it is said beside the question, by the form: it goes by the same.
    const { form } = itemIn(emptyHandbook('Maple Street Garden'), 'holding-a-meeting')!
    expect(form!.questions.find(({ id }) => id === 'remind')).toMatchObject({ remindsOf: 'after' })
    expect(form!.questions.some(({ id }) => id === 'after')).toBe(true)
  })
})

describe('the place', () => {
  it('is booked by the head of a committee, said before there is one to point at', () => {
    expect(said(garden({ 'holding-a-meeting': {} }), 'who-books-the-place')).toContain('the head of the committee, if a committee is meeting')
  })
})

describe('its item on the checklist', () => {
  it('reads back what was answered about the minutes, the next agenda and the place', () => {
    const handbook = garden({ 'holding-a-meeting': { next: 'yes' } })
    const item = itemIn(handbook, 'holding-a-meeting')!
    expect(shownWith(handbook, item, writtenFor(handbook, item))).toEqual(expect.arrayContaining(['the-minutes-of-a-meeting', 'the-next-agenda', 'who-books-the-place']))
  })
})

describe('what an officer does', () => {
  it('is whole in each thing it says', () => {
    for (const { title, duties = '' } of Object.values(garden({ officers: {} }).positions)) {
      // Each is a line of its own on somebody's page, away from the one before it.
      for (const duty of duties.split(/,\s+(?:and\s+)?/)) expect(duty, title).not.toMatch(/^\w+ (?:it|them)\b/)
    }
  })
})
