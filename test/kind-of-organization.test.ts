import { describe, expect, it } from 'vitest'
import { checklistOf, itemIn, othersOf, questionsIn, standingOfItem } from '../lib/handbook/checklist.ts'
import { kindOf } from '../lib/handbook/basics/kind.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type Handbook, type Id } from '../lib/handbook/model.ts'
import { unanswered } from '../lib/handbook/questions.ts'
import { handbookToRego } from '../lib/handbook/rego.ts'
import { textOf } from '../lib/handbook/text.ts'
import { adoptable, answering } from './helpers/answering.ts'

const LIBRARY = 'Harbor Street Library'
const NAMED = { name: 'Friends of the Library', purpose: 'To see that everyone can read' }

const first = (given: Record<Id, unknown>): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { ...NAMED, ...given }))
  return handbook
}
const say = (handbook: Handbook, id: Id, given: Record<Id, unknown>): Handbook => {
  const { form } = itemIn(handbook, id)!
  form!.build(handbook, answering(form!.questions, given))
  return handbook
}
const policyWords = (handbook: Handbook, id: string) => textOf(handbook, `policies/${id}.json`) ?? ''
const listed = (handbook: Handbook, id: Id) => checklistOf(handbook).some((item) => item.id === id)

describe('what kind of organization it is, in a first draft', () => {
  it('is said only by one that says it, and is on the list of every other', async () => {
    const handbook = first({})
    expect(handbook.policies).not.toHaveProperty('kind-of-organization')
    expect(standingOfItem(handbook, itemIn(handbook, 'kind-of-organization')!)).toBe('open')
    const club = first({ kind: 'club' })
    expect(standingOfItem(club, itemIn(club, 'kind-of-organization')!)).toBe('settled')
    expect(policyWords(club, 'kind-of-organization')).toContain('section 501(c)(7)')
    await adoptable(club, 'a club')
  })

  it('has a board, tied to the one it supports, where it is there to support another', async () => {
    for (const [tied, appointed, tie] of [
      ['most', 'More than half of the directors are appointed by', 'more than half of those who direct it are chosen by Harbor Street Library'],
      ['all', 'Every director is appointed by', 'more than half of those who direct it are chosen by Harbor Street Library'],
      ['some', '3 directors are appointed by', 'Harbor Street Library has a say in what it does'],
      ['shared', undefined, 'the same people direct it and Harbor Street Library'],
      ['none', undefined, 'it tells Harbor Street Library each year what it did'],
    ] as const) {
      const handbook = first({ votes: 'supporting', supports: LIBRARY, tied, 'tied-seats': '3' })
      expect(handbook.organization.boardRun, tied).toBe(true)
      if (appointed) expect(policyWords(handbook, 'appointed-directors'), tied).toContain(appointed)
      else expect(handbook.policies, tied).not.toHaveProperty('appointed-directors')
      expect(policyWords(handbook, 'kind-of-organization'), tied).toContain(tie)
      expect(policyWords(handbook, 'kind-of-organization'), tied).toContain('section 501(c)(3), and 509(a)(3) of the U.S. tax law')
      expect(kindOf(handbook)).toEqual({ kind: 'charity', supports: LIBRARY })
      await adoptable(handbook, tied)
    }
  })

  it('asks which one it supports, and nothing about it of any other', () => {
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS, { ...NAMED, votes: 'supporting' }))).toEqual(['supports'])
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS, { ...NAMED, votes: 'board' }))).toEqual([])
    // Left on a kind before it said it supports another: that is a charity of its own kind.
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS, { ...NAMED, votes: 'supporting', supports: LIBRARY, kind: 'other' }))).toEqual([])
  })
})

describe('what kind of organization it is, on the checklist', () => {
  it('can be a friends’ group whose own members vote', async () => {
    const handbook = say(first({}), 'kind-of-organization', { kind: 'charity', support: 'supporting', supports: LIBRARY, tie: 'works-with' })
    expect(handbook.organization.boardRun).toBeUndefined()
    expect(policyWords(handbook, 'kind-of-organization')).toContain('there only for Harbor Street Library')
    await adoptable(handbook, 'friends with members')
  })

  it('leaves out the tax law where the group does', () => {
    const handbook = say(first({}), 'kind-of-organization', { kind: 'charity', support: 'public', cited: 'no' })
    expect(policyWords(handbook, 'kind-of-organization')).not.toMatch(/U\.S\.|501|509/)
    expect(policyWords(handbook, 'kind-of-organization')).toContain('It takes no side for or against anybody running for public office.')
  })

  it('brings up taking no side for a charity, which a trade association may', () => {
    const open = first({})
    expect(listed(open, 'no-side-in-politics')).toBe(false)
    expect(othersOf(open).map(({ id }) => id)).toContain('no-side-in-politics')
    expect(listed(say(first({}), 'kind-of-organization', { kind: 'charity' }), 'no-side-in-politics')).toBe(true)
    expect(listed(say(first({}), 'kind-of-organization', { kind: 'trade' }), 'no-side-in-politics')).toBe(false)
  })

  it('is what everything else starts from: who gets what is left, and who has to agree', () => {
    const handbook = first({ votes: 'supporting', supports: LIBRARY, tied: 'most' })
    const ending = questionsIn(handbook, itemIn(handbook, 'ending-or-dividing')!.form!)
    expect(ending.find(({ id }) => id === 'assets')).toMatchObject({ value: 'named' })
    expect(ending.find(({ id }) => id === 'assets-to')).toMatchObject({ value: LIBRARY })
    expect(ending.find(({ id }) => id === 'by')).toMatchObject({ value: 'whole' })
  })

  it('starts from being a part of its parent, where it has one', () => {
    const handbook = first({})
    handbook.origins = { trust: { id: 'trust', name: 'Harbor Land Trust', kind: 'parent' } as never }
    const questions = questionsIn(handbook, itemIn(handbook, 'kind-of-organization')!.form!)
    expect(questions.find(({ id }) => id === 'kind')).toMatchObject({ value: 'under' })
    expect(questions.find(({ id }) => id === 'under')).toMatchObject({ value: 'Harbor Land Trust' })
  })

  it('tells the other services which it is, by the standard', () => {
    const handbook = first({ votes: 'supporting', supports: LIBRARY, tied: 'shared' })
    const written = handbookToRego(handbook).find(({ path }) => path.endsWith('/kind-of-organization.rego') || path.endsWith('/kind_of_organization.rego'))!
    expect(written.text).toContain('finances.fairgarden.org/policies/kind-of-organization')
    expect(written.text).toContain('Harbor Street Library')
  })
})
