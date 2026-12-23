import { describe, expect, it } from 'vitest'
import { checklistOf, everyItemOf, itemIn, othersOf, questionsIn, readersOfItem, standingOfItem, writtenFor } from '../lib/handbook/checklist.ts'
import { compileHandbook } from '../lib/handbook/compile.ts'
import { openBundle } from '../lib/handbook/evaluate.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { foundersOn } from '../lib/handbook/library/founding.ts'
import { emptyHandbook, type Handbook, type Id } from '../lib/handbook/model.ts'
import { unanswered } from '../lib/handbook/questions.ts'
import { namesSomebody, readersIn } from '../lib/handbook/readers.ts'
import { policyToRego, regoOptions } from '../lib/handbook/rego.ts'
import { textOf } from '../lib/handbook/text.ts'
import { adoptable, answering } from './helpers/answering.ts'

/** The founding agreement of a new group: who its first members are, before there is anybody to vote one in. */

const FOUNDERS = 'Ana Ruiz, President\nBen Okafor, Secretary\n\nCam Li'
const NEW = { name: 'Maple Street Garden', purpose: 'To look after a garden', starting: 'new', founders: FOUNDERS }
const first = (given: Record<Id, unknown> = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { ...NEW, ...given }))
  return handbook
}
const words = (handbook: Handbook, id: string) => textOf(handbook, `policies/${id}.json`) ?? ''
const chapter = (handbook: Handbook) => handbook.pnp.chapters.find(({ title }) => title === 'Founding agreement')
const listed = (handbook: Handbook) => checklistOf(handbook).some(({ id }) => id === 'founding-agreement')

describe('a founding agreement', () => {
  it('is written with the first draft of a new group, and could be adopted with it as it is', async () => {
    const handbook = first()
    expect(chapter(handbook)).toMatchObject({ adoptedBy: 'membership', policies: ['what-we-are-starting', 'founding-members', 'whether-it-is-incorporated'] })
    expect(words(handbook, 'what-we-are-starting')).toContain('start Maple Street Garden, on the day that they adopt it. What it is for: To look after a garden.')
    expect(words(handbook, 'founding-members')).toContain('They are: Ana Ruiz, President; Ben Okafor, Secretary; Cam Li.')
    expect(words(handbook, 'whether-it-is-incorporated')).toContain('is not a corporation')
    await adoptable(handbook, 'a new group')
  })

  it.each([
    ['its board alone', { votes: 'board' }, 'The first directors are'],
    ['delegates', { votes: 'delegates' }, 'The first delegates are'],
    ['its members, who elect a board', { votes: 'elect', incorporated: 'planned' }, 'The first members are'],
  ])('is one of whoever votes, in a group directed by %s', async (what, given, start) => {
    const handbook = first(given)
    expect(words(handbook, 'founding-members')).toContain(start)
    await adoptable(handbook, what)
  })

  it('says that articles of incorporation come first, where there are any or will be', () => {
    expect(words(first({ incorporated: 'planned' }), 'whether-it-is-incorporated')).toContain('are to be filed for the group')
    expect(words(first({ incorporated: 'filed' }), 'whether-it-is-incorporated')).toContain('They come before this agreement and before the bylaws.')
  })

  it('is none of a group that has members already, and asks who they are only of a new one', () => {
    const existing = first({ starting: 'existing', founders: '' })
    expect(chapter(existing)).toBeUndefined()
    expect(listed(existing)).toBe(false)
    expect(othersOf(existing).some(({ id }) => id === 'founding-agreement')).toBe(true)
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS, { ...NEW, starting: 'existing', founders: '' }))).toEqual([])
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS, { ...NEW, founders: '' }))).toEqual(['founders'])
  })

  it('is on the list of a group with nothing written, and of one that has it', () => {
    expect(listed(emptyHandbook())).toBe(true)
    const handbook = first()
    expect(listed(handbook)).toBe(true)
    const item = itemIn(handbook, 'founding-agreement')!
    expect(standingOfItem(handbook, item)).toBe('settled')
    expect(writtenFor(handbook, item).policies.map(({ policy }) => policy.id)).toEqual(['what-we-are-starting', 'founding-members', 'whether-it-is-incorporated'])
  })

  it('can be written later, from what the group is called and is for, and again with somebody added', async () => {
    const handbook = first({ starting: 'existing', founders: '' })
    const write = (given: Record<Id, unknown>) => {
      const { form } = itemIn(handbook, 'founding-agreement')!
      form!.build(handbook, answering(questionsIn(handbook, form!), given))
    }
    write({ founders: 'Ana Ruiz' })
    expect(words(handbook, 'what-we-are-starting')).toContain('start Maple Street Garden, on the day that they adopt it. What it is for: To look after a garden.')
    write({ founders: 'Ana Ruiz\nDev Shah, Treasurer' })
    expect(words(handbook, 'founding-members')).toContain('They are: Ana Ruiz; Dev Shah, Treasurer.')
    expect(handbook.pnp.chapters.filter(({ title }) => title === 'Founding agreement')).toHaveLength(1)
    await adoptable(handbook, 'written later')
  })

  it('has names and offices, and nobody’s address', () => {
    expect(foundersOn('1. Ana Ruiz <ana@example.org>, President\r\n- Ben  Okafor, ben@example.org\n\n  Cam Li Jr.')).toBe('Ana Ruiz, President; Ben Okafor; Cam Li Jr')
    expect(foundersOn(' \n;\n')).toBe('')
  })

  it('is read by the group’s own people alone, and is what Members asks for', async () => {
    const handbook = first()
    const policy = handbook.policies['founding-members']
    expect(namesSomebody(policy)).toBe(true)
    expect(namesSomebody({ ...policy, id: 'who-began-it', standard: 'membership.fairgarden.org/policies/founding-members' })).toBe(true)
    expect(namesSomebody(handbook.policies['what-we-are-starting'])).toBe(false)
    expect(readersIn(handbook).get('founding-members')).toBe('members')
    expect([...readersOfItem(handbook, everyItemOf(handbook).find(({ id }) => id === 'founding-agreement')!)]).toEqual(['members'])
    expect(policyToRego(policy, regoOptions(handbook))).toContain('#   withheld: true')
    const evaluator = await openBundle((await compileHandbook(handbook)).archive!)
    const said = evaluator.evaluate('founding-members', {}) as { terms?: Record<string, unknown> }
    expect(said.terms?.members).toBe('Ana Ruiz, President; Ben Okafor, Secretary; Cam Li')
  })
})
