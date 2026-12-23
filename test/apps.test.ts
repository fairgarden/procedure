import { describe, expect, it } from 'vitest'
import { checklistOf, itemIn, standingOfItem } from '../lib/handbook/checklist.ts'
import { policiesOf } from '../lib/handbook/authority.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { isForm, partsOfForm } from '../lib/handbook/form.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type Id } from '../lib/handbook/model.ts'
import { readersIn } from '../lib/handbook/readers.ts'
import { standardsIn } from '../lib/handbook/standards.ts'
import { textOf } from '../lib/handbook/text.ts'
import { adoptable, answering } from './helpers/answering.ts'

/** What the services a group uses go by: who looks after each, and what Members asks somebody who wants to join. */

const garden = (given: Record<Id, unknown> = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden', about: ['grows'], ...given }))
  return handbook
}
const answer = (handbook: Handbook, id: Id, given: Record<Id, unknown> = {}): Handbook => {
  const { form } = itemIn(handbook, id)!
  form!.build(handbook, answering(form!.questions, given))
  expect(standingOfItem(handbook, itemIn(handbook, id)!)).toBe('settled')
  return handbook
}
const words = (handbook: Handbook, id: string) => textOf(handbook, `policies/${id}.json`) ?? ''

describe('the membership application', () => {
  it('asks what the group picked, under headings, and could be adopted as it is', async () => {
    const handbook = answer(garden(), 'membership-application')
    const policy = handbook.policies['membership-application']
    expect(isForm(policy) && partsOfForm(policy, { currency: 'USD' })).toEqual([
      { words: 'Thank you for wanting to join. Somebody reads what you write, and answers you.' },
      { heading: 'Reaching you' },
      { question: 'phone' },
      { question: 'was-referred' },
      { question: 'referred-by' },
      { heading: 'What brings you here' },
      { question: 'why-join' },
      { question: 'done-before' },
      { heading: 'What you could help with' },
      { words: 'It is alright to say no to all of it.' },
      { question: 'helps-with' },
      { heading: 'What members agree to' },
      { question: 'i-have-read-the-bylaws-and-will-keep' },
      { question: 'i-understand-that-members-come-to-the-regular' },
    ])
    expect(standardsIn(handbook).get('membership.fairgarden.org/policies/application')?.id).toBe('membership-application')
    // Whoever thinks of joining reads what they will be asked.
    expect(readersIn(handbook).get('membership-application')).toBe('terms')
    await adoptable(handbook, 'an application')
  })

  it('leaves out a heading with nothing under it, and says what else somebody can do', async () => {
    const handbook = answer(garden(), 'membership-application', { words: '', about: [], interests: '', others: 'Do you have a bicycle?', 'or-else': 'If you cannot come, you are still a friend of the garden' })
    const said = words(handbook, 'membership-application')
    expect(said).not.toContain('Reaching you')
    expect(said).toContain('- Do you have a bicycle? (can be left empty)')
    expect(said).toContain('What members agree to\n\nIf you cannot come, you are still a friend of the garden.\n- I have read the bylaws, and will keep to them (has to be agreed to)')
    await adoptable(handbook, 'a short application')
  })

  it('is on the list of a group with members, and not of one its board runs', () => {
    expect(checklistOf(garden()).some(({ id }) => id === 'membership-application')).toBe(true)
    expect(checklistOf(garden({ votes: 'board' })).some(({ id }) => id === 'membership-application')).toBe(false)
  })
})

describe('who looks after each app', () => {
  it('is one for all of them, or each their own, by the role that the services know them by', async () => {
    const one = answer(garden(), 'looking-after-our-apps')
    expect(words(one, 'who-looks-after-each-app')).toContain('the secretary')
    expect((policiesOf(one)['who-looks-after-each-app'] as ChoicePolicy).outcomes).toEqual([{ id: 'secretary', label: 'the secretary', authority: 'position:secretary' }])
    await adoptable(one, 'one for all')
    const each = answer(garden(), 'looking-after-our-apps', { members: 'The Treasurer', id: 'the treasurer' })
    const policy = policiesOf(each)['who-looks-after-each-app'] as ChoicePolicy
    expect(policy.cases).toEqual([{ id: 'looks-after-members', condition: { match: 'all', tests: [{ fact: 'which-app', among: ['members', 'id'] }] }, outcome: 'treasurer' }])
    expect(policy.otherwise).toBe('secretary')
    await adoptable(each, 'each their own')
  })
})
