import { describe, expect, it } from 'vitest'
import { checklistOf, isOpen, itemIn, questionsIn, standingOfItem, writtenFor } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { readLocal } from '../lib/forms/local.ts'
import { sayAbout } from '../lib/handbook/about.ts'
import { emptyHandbook, type Ask, type Handbook } from '../lib/handbook/model.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { seek, whoActs, whoThereIs } from '../lib/handbook/who.ts'
import { answering } from './helpers/answering.ts'

/** Whoever there is to pick from, and the committees a group starts with. */

const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  return handbook
}
const make = (handbook: Handbook, given: Record<string, unknown> = {}) => {
  const { form } = itemIn(handbook, 'your-committees')!
  form!.build(handbook, answering(form!.questions, given))
}
const offered = (handbook: Handbook) => {
  const which = questionsIn(handbook, itemIn(handbook, 'your-committees')!.form!).find(({ id }) => id === 'which')
  return which?.kind === 'several' ? { options: which.options.map(({ label }) => label), picked: which.value } : undefined
}

describe('whoever there is', () => {
  it('is each position, committee and body, as they go in a sentence', () => {
    const handbook = garden()
    make(handbook, { which: ['membership-committee'] })
    const who = whoThereIs(handbook)
    expect(who.positions).toEqual(expect.arrayContaining(['the vice president', 'the treasurer', 'the Membership Committee head']))
    expect(who.committees).toEqual(['the Membership Committee'])
    expect(who.groups).toEqual(['the members', 'the executive committee', 'the officers'])
  })

  it('is offered to a step with a capital, with whoever other steps name', () => {
    const handbook = garden()
    handbook.procedures.lending = { id: 'lending', title: 'Lending', steps: [{ id: 'a', actor: 'Whoever is at the shed', action: 'writes it down', policies: [] }, { id: 'b', actor: 'The Treasurer', action: 'is told', policies: [] }] }
    const who = whoActs(handbook)
    expect(who.positions).toContain('The treasurer')
    expect(who.others).toEqual(['Whoever is at the shed'])
    expect(seek(who, 'the tre')).toEqual({ positions: ['The treasurer'], groups: [], committees: [], others: [] })
    expect(seek(who, '')).toEqual(who)
  })
})

describe('the committees a group starts with', () => {
  it('are picked from those most have, each with a head and what it does', () => {
    const handbook = garden()
    expect(isOpen(standingOfItem(handbook, itemIn(handbook, 'your-committees')!))).toBe(true)
    expect(offered(handbook)!.picked).toEqual(['membership-committee', 'events-committee', 'operations-and-maintenance-committee'])
    make(handbook, { which: ['events-committee'], others: [{ name: 'Compost', does: 'Turns the heap.' }, { name: 'Tool crew' }, { name: ' ' }] })
    expect(Object.values(handbook.committees).map(({ name, purpose }) => [name, purpose])).toEqual([
      ['Events Committee', 'Plans events, and tells people about them.'],
      ['Compost Committee', 'Turns the heap.'],
      ['Tool crew', undefined],
    ])
    for (const { head } of Object.values(handbook.committees)) expect(handbook.positions[head!]).toBeDefined()
    const item = itemIn(handbook, 'your-committees')!
    expect(standingOfItem(handbook, item)).toBe('settled')
    expect(writtenFor(handbook, item).committees).toHaveLength(3)
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('committee-'))).toEqual([])
  })

  it('are added to those there are, and never made twice', () => {
    const handbook = garden()
    make(handbook, { which: ['events-committee'] })
    expect(offered(handbook)).toMatchObject({ picked: [] })
    expect(offered(handbook)!.options).not.toContain('Events Committee')
    make(handbook, { which: [], others: [{ name: 'The events committee' }, { name: 'Finance' }] })
    expect(Object.values(handbook.committees).map(({ name }) => name)).toEqual(['Events Committee', 'Finance Committee'])
  })

  it('go by what the group does, and leave out members where a board alone votes', () => {
    const pantry = garden()
    sayAbout(pantry, ['help', 'volunteers'])
    expect(offered(pantry)!.options).toEqual(expect.arrayContaining(['Volunteers Committee', 'Programs Committee']))
    expect(offered(pantry)!.options).not.toContain('Special Projects Committee')
    pantry.organization.boardRun = true
    expect(offered(pantry)!.options).not.toContain('Membership Committee')
  })

  it('are a parent’s own suggestions where it has some, in the place of everybody’s', () => {
    const parent = garden()
    readLocal(parent, { wanted: { instead: 'your-committees' } }, { verb: 'add', path: ['instead'] })
    const [first] = parent.checklist!.local!
    expect(first).toMatchObject({ id: 'your-committees', place: 'pnp' })
    expect(first.committees!.map(({ name }) => name)).toContain('Membership Committee')
    // As its form sends it, with one of its own and one taken off.
    const form = { ...first, title: 'Your garden’s committees', committees: [{ name: 'Membership Committee', purpose: 'Welcomes gardeners.' }, { name: '' }, { name: 'Compost Committee', purpose: 'Turns the heap.' }] }
    readLocal(parent, { local: [form] } as never, { verb: 'save', path: [] })
    const [ask] = parent.checklist!.local as Ask[]
    expect(ask.committees).toEqual([{ name: 'Membership Committee', purpose: 'Welcomes gardeners.', handles: ['Answers everyone who asks to join', 'Shows newcomers how things work', 'Keeps the list of members'] }, { name: 'Compost Committee', purpose: 'Turns the heap.', handles: expect.anything() }])

    const handbook = garden()
    handbook.origins.trust = { id: 'trust', name: 'The Trust', kind: 'parent', asks: [ask] }
    const mine = checklistOf(handbook).filter(({ id }) => id === 'your-committees')
    expect(mine).toMatchObject([{ title: 'Your garden’s committees', from: { name: 'The Trust' }, place: 'pnp' }])
    expect(offered(handbook)!.options).toEqual(['Membership Committee', 'Compost Committee'])
    make(handbook, { which: ['compost-committee'] })
    expect(handbook.committees['compost-committee']).toMatchObject({ purpose: 'Turns the heap.', head: 'compost-committee-head' })
  })

  it('keep everybody’s own questions where a parent only words an item another way', () => {
    const handbook = garden()
    handbook.origins.trust = { id: 'trust', name: 'The Trust', kind: 'parent', asks: [{ id: 'spending', title: 'Spending the garden’s money', place: 'pnp' }] }
    const item = itemIn(handbook, 'spending')!
    expect(item).toMatchObject({ title: 'Spending the garden’s money', asks: 'Who says yes to a purchase, and how is it paid?' })
    expect(item.form).toBeDefined()
  })

  it('start a template’s questions from what a parent would say, and the rest from what anybody would', () => {
    const answers = { words: 'Thank you for wanting to garden with us.', about: ['phone', 'why', 'nothing-there-is'], interests: ['Planting and watering', 'Building and repairs'], gone: 'No such question.' }
    const ask: Ask = { id: 'membership-application', title: 'Your garden’s application', place: 'pnp', starter: 'what-applicants-are-asked', answers }
    const handbook = garden()
    handbook.origins.trust = { id: 'trust', name: 'The Trust', kind: 'parent', asks: [ask] }
    const item = itemIn(handbook, 'membership-application')!
    const asked = Object.fromEntries(questionsIn(handbook, item.form!).map(({ id, value }) => [id, value]))
    expect(asked).toMatchObject({ words: answers.words, about: ['phone', 'why'], interests: 'Planting and watering\nBuilding and repairs', agrees: expect.stringContaining('I have read the bylaws') })
    expect(asked).not.toHaveProperty('gone')
    item.form!.build(handbook, answering(item.form!.questions, {}))
    expect(JSON.stringify(handbook.policies['membership-application'])).toContain('Building and repairs')
  })

  it('keep what a template starts from while it is the same one, which the form has no field for', () => {
    const parent = garden()
    parent.checklist = { local: [{ id: 'applying', title: 'Applying', place: 'pnp', starter: 'what-applicants-are-asked', answers: { words: 'Hello.' } }] }
    const row = { id: 'applying', title: 'Asking to join', place: 'pnp' }
    readLocal(parent, { local: [{ ...row, example: 'starter:what-applicants-are-asked' }] } as never, { verb: 'save', path: [] })
    expect(parent.checklist!.local).toMatchObject([{ title: 'Asking to join', answers: { words: 'Hello.' } }])
    readLocal(parent, { local: [{ ...row, example: 'starter:keys' }] } as never, { verb: 'save', path: [] })
    expect(parent.checklist!.local![0]).not.toHaveProperty('answers')
  })

  it('leave an ask of a parent’s own under a name nobody else has', () => {
    const parent = garden()
    readLocal(parent, { wanted: { local: 'Officers' } }, { verb: 'add', path: ['local'] })
    expect(parent.checklist!.local![0].id).not.toBe('officers')
  })
})
