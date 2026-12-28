import { describe, expect, it } from 'vitest'
import { IncompleteError } from '@fairgarden/procedure/lib/forms/fields'
import { eachOf, inAll } from '@fairgarden/procedure/lib/handbook/amounts'
import { formFor, named, questionsIn, readBy } from '@fairgarden/procedure/lib/handbook/checklist'
import { countSoFar, countsSoFar, DUE_SO_FAR, offersParts, paidOtherwise, partsIn, textsOnDues, waysToPay, wholeOnlyThough, yearsDues } from '@fairgarden/procedure/lib/handbook/dues-ways'
import { policyText, scheduleInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { emptyHandbook, MONTHS, termValue, type Handbook, type PermissionPolicy, type Schedule, type StatementPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { folderOf } from '@fairgarden/procedure/lib/handbook/folder'
import { leftOut, readBack } from '@fairgarden/procedure/lib/handbook/readback'
import { changedInFile, testsToChange } from '@fairgarden/procedure/lib/handbook/pages'
import { partsOf, unanswered, usualAnswers, type Answers, type Question } from '@fairgarden/procedure/lib/handbook/questions'
import { routinesOf } from '@fairgarden/procedure/lib/handbook/routines'
import { standardsIn } from '@fairgarden/procedure/lib/handbook/standards'
import { addStarter, buildStarter, isAdded, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { onDues, problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { BASICS, buildBasic } from '@fairgarden/procedure/lib/handbook/basics'
import { takeUpdate, updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { digestOfThing } from '@fairgarden/procedure/lib/handbook/written'
import { adoptable, ALLOWED_ADVICE, answering, type Given } from './helpers/answering'
import { asker } from './helpers/asking'

/** The ways there are to pay the dues: what a service is told of them, what the documents say, and what nobody has to do. */

const PAYMENT = 'membership.fairgarden.org/policies/dues-payment'
const HOW = 'how-the-dues-are-paid'
const COLLECTING = STARTERS.find(({ id }) => id === 'dues-each-year')!
const STANDING = BASICS.find(({ id }) => id === 'good-standing')!
const SEASON = ['april', 'may', 'june', 'july', 'august', 'september', 'october'] as const

/** A garden that collects dues as answered. */
const collecting = (given: Given, handbook = emptyHandbook('Maple Street Garden')): Handbook => {
  if (!handbook.policies['member-in-good-standing']) buildBasic(handbook, STANDING, answering(STANDING.questions))
  buildStarter(handbook, COLLECTING, answering(COLLECTING.questions!, given))
  return handbook
}
const said = (handbook: Handbook, id: string) => policyText(handbook.policies[id], { currency: 'USD' })
/** What a service is told: each term by its id, as the policy it asks has it. */
const told = (handbook: Handbook) => Object.fromEntries((standardsIn(handbook).get(PAYMENT)?.terms ?? []).map((term) => [term.id, termValue(term)]))
const dues = (handbook: Handbook) => onDues(handbook).map(({ policy, code }) => [policy, code])
const form = formFor(COLLECTING)!
/** What the form shows, by question. */
const shown = (handbook: Handbook) => Object.fromEntries(questionsIn(handbook, form).map((question) => [question.id, question.value]))
/** What somebody has after opening the form, changing these answers and no others, and sending it. */
const sent = (handbook: Handbook, changed: Given = {}): Handbook => {
  form.build(handbook, answering(questionsIn(handbook, form), changed))
  return handbook
}
const lost = (handbook: Handbook) => leftOut(handbook, questionsIn(handbook, form), form.build).filter(({ statement }) => statement).flatMap(({ facts }) => facts)

/** What a template writes, as it wrote it while it asked for all of the dues at once. */
const asItWas = <T>(written: T): T =>
  JSON.parse(JSON.stringify(written).replaceAll('dues-up-to-date', 'dues-paid').replaceAll("What is due so far of this year's dues is", "This year's dues are").replaceAll("what is due so far of this year's dues", "this year's dues")) as T

/** Documents in force from before: good standing by the year's dues, and what the dues are with the month they are paid in. */
const before = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  addStarter(handbook, 'good-standing')
  const standing = handbook.policies['member-in-good-standing'] as PermissionPolicy
  handbook.policies['member-in-good-standing'] = asItWas(standing)
  return handbook
}
const theirWay = (value: Schedule, terms: StatementPolicy['terms'] = [], id = 'quarter'): StatementPolicy => ({
  id: HOW,
  title: 'How we pay',
  topic: 'money',
  kind: 'statement',
  text: `Dues are paid {${id}}.`,
  terms: [{ id, label: 'Each quarter', type: 'schedule', value }, ...terms],
})
const putIn = (handbook: Handbook, policy: StatementPolicy): Handbook => {
  handbook.policies[policy.id] = policy
  if (handbook.pnp.chapters.some(({ policies }) => policies.includes(policy.id))) return handbook
  const chapter = handbook.pnp.chapters.find(({ id }) => id === 'paying')
  if (chapter) chapter.policies.push(policy.id)
  else handbook.pnp.chapters.push({ id: 'paying', title: 'Paying', policies: [policy.id], procedures: [] })
  return handbook
}

describe('how the dues are paid', () => {
  it('is written for once a year too, so that an app knows the month, and nobody is asked anything more', async () => {
    const handbook = collecting({})
    expect(told(handbook)).toEqual({ yearly: { every: 1, unit: 'year', months: ['march'] } })
    expect(said(handbook, HOW)).toContain('Dues are paid every year in March, all at once.')
    expect(JSON.stringify([handbook.policies['collecting-dues'], handbook.policies['when-dues-are-due'], handbook.policies['what-a-newcomer-pays'].kind, handbook.procedures])).not.toMatch(/\bparts?\b/)
    expect(handbook.procedures['collecting-the-dues'].steps.map(({ id }) => id)).toEqual(['collect', 'newcomer', 'how-much', 'record'])
    expect(dues(handbook)).toEqual([])
    await adoptable(handbook, 'once a year')
    expect((await asker(handbook))(PAYMENT, {})).toMatchObject({ terms: { yearly: { every: 1, unit: 'year', months: ['march'] } } })
    // Not with a month of their own words: nothing here could be read by a service. Unless it said so before, which would not be true any more.
    const spring = emptyHandbook('Maple')
    addStarter(spring, 'good-standing')
    collecting({ month: 'in the first week of spring' }, spring)
    expect(spring.policies).not.toHaveProperty(HOW)
    expect(said(spring, 'collecting-dues')).toContain('they are collected in the first week of spring')
    // And "paid in January" is said beside neither.
    expect(said(spring, 'dues')).not.toMatch(/January/)
    const parts = sent(collecting({ ways: ['season'] }), { ways: ['yearly'], month: 'the first week of spring' })
    expect(told(parts)).toEqual({ yearly: { every: 1, unit: 'year' } })
    expect(said(parts, HOW)).toContain('Dues are paid every year, in the first week of spring, all at once.')
    expect(shown(parts)).toMatchObject({ ways: ['yearly'], month: 'the first week of spring' })
  }, 60_000)

  it('is something a group has all the same, whose documents are from before it was written', () => {
    const before = collecting({})
    delete before.policies[HOW]
    delete before.written![`policies/${HOW}.json`]
    for (const chapter of before.pnp.chapters) chapter.policies = chapter.policies.filter((id) => id !== HOW)
    expect(isAdded(before, COLLECTING)).toBe(true)
    // Nothing says otherwise, until they answer again: then the month is there, and is what they said.
    expect(dues(before)).toEqual([])
    expect(problemsIn(before).filter(({ level }) => level === 'error')).toEqual([])
    expect(told(sent(before))).toEqual({ yearly: { every: 1, unit: 'year', months: ['march'] } })
  })

  it.each([
    ['each month', { ways: ['monthly'], 'monthly-amount': '6' }, { monthly: { every: 1, unit: 'month' }, 'monthly-amount': 6 }, 'Dues are paid every month, in parts of $6. A part is due by the end of its month.'],
    ['over the season', { ways: ['season'] }, { season: { every: 1, unit: 'month', months: SEASON } }, 'Dues are paid every month from April to October, in equal parts. A part is due by the end of its month.'],
    [
      'once a year or over the season',
      { ways: ['yearly', 'season'], month: 'May' },
      { yearly: { every: 1, unit: 'year', months: ['may'] }, season: { every: 1, unit: 'month', months: SEASON } },
      'Dues are paid every year in May, all at once, or every month from April to October, in equal parts. Whoever pays in parts says so before the first is due. A part is due by the end of its month.',
    ],
    [
      'in all three ways',
      { ways: ['yearly', 'monthly', 'season'], 'monthly-amount': '6', 'season-amount': '12.5', 'season-from': 'november', 'season-to': 'february' },
      { yearly: { every: 1, unit: 'year', months: ['march'] }, monthly: { every: 1, unit: 'month' }, 'monthly-amount': 6, season: { every: 1, unit: 'month', months: ['january', 'february', 'november', 'december'] }, 'season-amount': 12.5 },
      undefined,
    ],
  ] as [string, Given, Record<string, unknown>, string | undefined][])('is one statement, with each way as a service reads it: %s', async (what, given, terms, words) => {
    const handbook = collecting(given)
    expect(told(handbook)).toEqual(terms)
    if (words) expect(said(handbook, HOW).replace(/\s+/g, ' ')).toContain(words)
    // Nobody has to do it: it is no routine, nothing is said to be carried out by nobody, and nothing disagrees.
    expect(routinesOf(handbook)).toEqual([])
    expect(dues(handbook)).toEqual([])
    await adoptable(handbook, what)
    // As the policy that every service runs answers it: the statement, told nothing.
    const ask = await asker(handbook)
    expect(ask(PAYMENT, {})).toMatchObject({ statement: expect.any(String), terms })
    // And good standing by what is due so far.
    const standing = { 'dues-waived': false, 'member-hours': 20 }
    expect(ask('membership.fairgarden.org/policies/good-standing', { ...standing, 'dues-paid': false, 'dues-up-to-date': true })).toMatchObject({ allow: true })
    expect(ask('membership.fairgarden.org/policies/good-standing', { ...standing, 'dues-paid': false, 'dues-up-to-date': false })).toMatchObject({ allow: false })
    // Not told, it is no.
    expect(ask('membership.fairgarden.org/policies/good-standing', { ...standing, 'dues-paid': false })).toMatchObject({ allow: false, missing: ['dues-up-to-date'] })
    // Nor is it one for those who ask whether a routine is due.
    for (const routine of Object.keys(terms)) expect(ask('operations.fairgarden.org/policies/routines', { routine, 'days-since': 40, month: 'may' })).toMatchObject({ outcome: null, missing: ['routine'] })
  }, 60_000)

  it('has the policies on collecting, and on a newcomer, and the steps agree with it', () => {
    const both = collecting({ ways: ['yearly', 'season'] })
    expect(said(both, 'collecting-dues')).toContain('they are collected in March or, where they are paid in parts, each part in its month')
    expect(said(both, 'what-a-newcomer-pays')).toContain('each part that is left, from the month they join on')
    expect(both.procedures['collecting-the-dues'].steps[0]).toMatchObject({ action: 'asks each member how they will pay, and writes it down', policies: [{ policy: HOW }] })
    const parts = collecting({ ways: ['season'] })
    expect(JSON.stringify([parts.policies['collecting-dues'], parts.policies['what-a-newcomer-pays'], parts.procedures])).not.toMatch(/March|half/)
    // Asked again, once a year alone, it is as it was before anybody offered parts.
    const back = collecting({ ways: ['yearly'] }, both)
    const fresh = collecting({})
    expect(back.policies).toEqual(fresh.policies)
    expect(back.procedures).toEqual(fresh.procedures)
  })

  it('is said once: what the dues are says no month of its own any more, in whichever order they are written', () => {
    const [first, last] = [emptyHandbook('Maple'), emptyHandbook('Maple')]
    addStarter(first, 'good-standing')
    expect(said(first, 'dues')).toContain(', paid in January. Someone who joins later in the year pays for the months that are left.')
    buildStarter(first, COLLECTING, answering(COLLECTING.questions!, { ways: ['yearly', 'season'] }))
    buildStarter(last, COLLECTING, answering(COLLECTING.questions!, { ways: ['yearly', 'season'] }))
    addStarter(last, 'good-standing')
    // Once a year alone, collected in March, "paid in January" is not said either.
    const [once, after] = [emptyHandbook('Maple'), emptyHandbook('Maple')]
    addStarter(once, 'good-standing')
    buildStarter(once, COLLECTING, usualAnswers(COLLECTING.questions!))
    buildStarter(after, COLLECTING, usualAnswers(COLLECTING.questions!))
    addStarter(after, 'good-standing')
    // And so where both are taken up as they are, with nothing asked.
    const taken = emptyHandbook('Maple')
    for (const { id } of [{ id: 'good-standing' }, COLLECTING]) addStarter(taken, id)
    for (const handbook of [first, last, once, after, taken]) {
      expect(said(handbook, 'dues')).not.toMatch(/paid in|January/)
      // Nor what a newcomer pays, which another policy has: the months that are left are not the parts that are.
      expect(said(handbook, 'dues')).not.toMatch(/months that are left/)
      expect(said(handbook, 'dues')).toContain('Dues are $20 a year for each member. A member who finds the dues hard to pay')
      expect(handbook.policies.dues.terms!.map(({ id }) => id)).toEqual(['amount'])
      expect(dues(handbook)).toEqual([])
      expect(updatesIn(handbook)).toEqual([])
    }
    // In the group's own words, nothing is taken out of them: they are told of it.
    const own = emptyHandbook('Maple')
    addStarter(own, 'good-standing')
    const statement = own.policies.dues as StatementPolicy
    own.policies.dues = { ...statement, text: 'Our dues are {amount} a year, due by the end of {month}.' }
    collecting({ ways: ['season'] }, own)
    expect(said(own, 'dues')).toContain('due by the end of January')
    expect(dues(own)).toEqual([['dues', 'dues-paid-otherwise']])
    // Once a year, in that very month, is the same thing twice, and nothing to settle.
    expect(paidOtherwise(putIn(own, theirWay({ every: 1, unit: 'year', months: ['january'] })))).toBeUndefined()
    expect(paidOtherwise(putIn(own, theirWay({ every: 1, unit: 'year', months: ['june'] })))).toMatchObject({ dues: { id: 'dues' }, paid: { id: HOW } })
  })

  it('has a way of the group’s own, by the quarter, which answering the questions again leaves there', async () => {
    const quarter: Schedule = { every: 3, unit: 'month', months: ['january', 'april', 'july', 'october'] }
    const handbook = putIn(collecting({}), theirWay(quarter, [{ id: 'quarter-amount', label: 'A quarter', type: 'money', value: 16 }]))
    expect(partsIn(quarter)).toEqual(['january', 'april', 'july', 'october'])
    // None named, they are counted from January; and of those that are named, every so many from the first.
    expect(partsIn({ every: 3, unit: 'month' })).toEqual(['january', 'april', 'july', 'october'])
    expect(partsIn({ every: 2, unit: 'month', months: [...SEASON] })).toEqual(['april', 'june', 'august', 'october'])
    for (const value of [{ every: 1, unit: 'year' }, { every: 2, unit: 'week' }, { every: 13, unit: 'month' }] as Schedule[]) expect(partsIn(value)).toBeUndefined()
    expect(offersParts(handbook)).toBe(true)
    expect(routinesOf(handbook)).toEqual([])
    const ask = await asker(handbook)
    expect(ask(PAYMENT, {})).toMatchObject({ terms: { quarter, 'quarter-amount': 16 } })
    // It is not one of those that are asked: with those ticked, it is beside them.
    collecting({ ways: ['yearly'] }, handbook)
    expect(told(handbook)).toEqual({ yearly: { every: 1, unit: 'year', months: ['march'] }, quarter, 'quarter-amount': 16 })
    expect(said(handbook, HOW)).toContain('in parts of $16')
    // In their words, what a part is as well; and what all of it comes to at once, which is not asked, stays too.
    expect(handbook.policies[HOW].terms!.at(-1)).toMatchObject({ label: 'A quarter' })
    handbook.policies[HOW].terms!.push({ id: 'yearly-amount', label: 'All at once', type: 'money', value: 55 })
    collecting({ ways: ['yearly'], month: 'May' }, handbook)
    expect(told(handbook)).toEqual({ yearly: { every: 1, unit: 'year', months: ['may'] }, 'yearly-amount': 55, quarter, 'quarter-amount': 16 })
    expect(said(handbook, HOW).replace(/\s+/g, ' ')).toContain('Dues are paid every year in May, all at once for $55, or every 3 months')
    await adoptable(handbook, 'with a quarter of its own')
  }, 60_000)

  it('is no routine wherever it is said: by its standard too, and only that one', () => {
    const own = putIn(collecting({}), { ...theirWay({ every: 1, unit: 'month' }, [], 'installments'), id: 'installments', standard: PAYMENT })
    expect(waysToPay(own)?.ways.map(({ id }) => id)).toEqual(['installments'])
    expect(routinesOf(own)).toEqual([])
    // Nor can a procedure carry it out.
    own.procedures['collecting-the-dues'].carriesOut = { policy: 'installments', term: 'installments' }
    expect(problemsIn(own).filter(({ code }) => code === 'carries-out-unknown')).toHaveLength(1)
    // By that id, for something else, it is one.
    const other = putIn(collecting({}), { ...theirWay({ every: 1, unit: 'month' }), standard: 'operations.fairgarden.org/policies/looking-after' })
    expect(routinesOf(other).map(({ id }) => id)).toEqual(['quarter'])
  })

  it('is what its questions start from, where the group said it in its own words', () => {
    const own = putIn(emptyHandbook('Maple'), {
      ...theirWay({ every: 1, unit: 'month', months: ['november', 'december', 'january'] }, [{ id: 'season-amount', label: 'A part', type: 'money', value: 9 }], 'season'),
    })
    const now = Object.fromEntries(questionsIn(own, formFor(COLLECTING)!).map((question) => [question.id, question.value]))
    expect(now).toMatchObject({ ways: ['season'], 'season-from': 'november', 'season-to': 'january', 'season-amount': 9, 'monthly-amount': 0, month: 'March' })
    // One of its own, by no name that is asked for, is nothing they have to answer: it stays.
    expect(questionsIn(putIn(emptyHandbook('Maple'), theirWay({ every: 3, unit: 'month' })), formFor(COLLECTING)!).find(({ id }) => id === 'ways')).toMatchObject({ value: [] })
  })
})

describe('a payment plan of the group’s own', () => {
  const amount = (id: string, value: number) => ({ id, label: 'Each time', type: 'money' as const, value })
  const some: Schedule = { every: 1, unit: 'month', months: ['april', 'june', 'august'] }

  it.each([
    ['in some months that do not run on, called the season', 'season', some],
    ['every second month, called every month', 'monthly', { every: 2, unit: 'month' }],
    ['every second month of the season', 'season', { every: 2, unit: 'month', months: [...SEASON] }],
    ['a quarter, called every month', 'monthly', { every: 3, unit: 'month' }],
    ['twice a year, called once', 'yearly', { every: 1, unit: 'year', months: ['march', 'september'] }],
  ] as [string, string, Schedule][])('is not read as an answer that says less, and stays as it is: %s', (_what, id, value) => {
    const handbook = putIn(emptyHandbook('Maple'), theirWay(value, [amount(`${id}-amount`, 20)], id))
    expect(shown(handbook)).toMatchObject({ ways: [], 'monthly-amount': 0, 'season-amount': 0 })
    // Only how long a newcomer has is changed.
    sent(handbook, { grace: '45' })
    expect(told(handbook)).toEqual({ [id]: value, [`${id}-amount`]: 20 })
    expect(handbook.policies[HOW].terms).toMatchObject([{ label: 'Each quarter' }, { label: 'Each time' }])
    // And beside it, one that is asked for by that name has another.
    sent(handbook, { ways: [id], 'monthly-amount': '5', 'season-amount': '5' })
    const terms = told(handbook)
    expect(terms).toMatchObject({ [id]: value, [`${id}-amount`]: 20 })
    expect(Object.keys(terms)).toContain(`${id}-2`)
    expect(shown(handbook).ways).toEqual([id])
    // Which is the one that the form goes on with, and takes away again.
    sent(handbook, { ways: [] })
    expect(told(handbook)).toEqual({ [id]: value, [`${id}-amount`]: 20 })
  })

  it('is read as an answer that says the same, whatever it is called, and keeps its name', () => {
    const handbook = putIn(emptyHandbook('Maple'), theirWay({ every: 1, unit: 'month', months: [...SEASON] }, [amount('summer-amount', 9)], 'summer'))
    expect(shown(handbook)).toMatchObject({ ways: ['season'], 'season-from': 'april', 'season-to': 'october', 'season-amount': 9 })
    sent(handbook, { grace: '45' })
    expect(handbook.policies[HOW].terms).toEqual([{ id: 'summer', label: 'Each quarter', type: 'schedule', value: { every: 1, unit: 'month', months: [...SEASON] } }, amount('summer-amount', 9)])
    // Other months are another thing than what they called it.
    sent(handbook, { 'season-from': 'may', 'season-amount': '10' })
    expect(handbook.policies[HOW].terms).toMatchObject([{ id: 'summer', label: 'In parts, over the season', value: { months: SEASON.slice(1) } }, { id: 'summer-amount', label: 'Each time', value: 10 }])
    // Unticked, it is gone, though its policy is called something else too.
    const other = putIn(emptyHandbook('Maple'), { ...theirWay({ every: 1, unit: 'month' }, [], 'installments'), id: 'installments', standard: PAYMENT })
    expect(shown(sent(other))).toMatchObject({ ways: ['monthly'] })
    sent(other, { ways: ['yearly'] })
    expect(told(other)).toEqual({ yearly: { every: 1, unit: 'year', months: ['march'] } })
    expect(other.policies).not.toHaveProperty(HOW)
    expect(other.policies.installments.title).toBe('How we pay')
    // Of two that an answer could say, one is asked about, and the other is the group's own.
    const two = putIn(emptyHandbook('Maple'), { ...theirWay({ every: 1, unit: 'month', months: [...SEASON] }, [amount('summer-amount', 60)], 'summer') })
    two.policies[HOW].terms!.push({ id: 'winter', label: 'Over the winter', type: 'schedule', value: { every: 1, unit: 'month', months: ['november', 'december', 'january', 'february', 'march'] } }, amount('winter-amount', 10))
    const before = told(two)
    expect(told(sent(two, { grace: '45' }))).toEqual(before)
  })

  it('has the words and the values that would go named, before anybody answers', () => {
    const handbook = putIn(emptyHandbook('Maple'), {
      ...theirWay(some, [amount('season-amount', 20), { id: 'reminder', label: 'Days between reminders', type: 'number', value: 10, unit: 'days' }, { id: 'where', label: 'Where it is handed in', type: 'text', value: 'the shed' }], 'season'),
      text: 'Dues are paid {season}, in parts of {season-amount}. Nobody is asked twice within {reminder}. A part is due by the end of its month.',
      notes: 'Whoever is away pays before they go.',
    })
    // What says the ways, and what the questions write as well, is no loss.
    expect(lost(handbook)).toEqual(['Nobody is asked twice within 10 days.', 'Whoever is away pays before they go.', 'Where it is handed in: the shed'])
    expect(leftOut(handbook, questionsIn(handbook, form), form.build)).toMatchObject([{ policy: HOW, title: 'How we pay', statement: true }])
    // And once it is as the questions wrote it, there is nothing of theirs to lose.
    sent(handbook)
    expect(lost(handbook)).toEqual([])
    expect(lost(collecting({ ways: ['yearly', 'season'] }))).toEqual([])
    // One in another's documents is not written over.
    const held = putIn(emptyHandbook('Maple'), { ...theirWay(some, [], 'season'), text: 'Dues are paid {season}. Nobody is asked twice.' })
    held.origins.parent = { id: 'parent', name: 'Maple Trust', kind: 'parent', namespace: 'trust', digests: { [`policies/${HOW}.json`]: 'x' } } as never
    held.policies[HOW] = { ...held.policies[HOW], from: 'parent' } as never
    expect(told(sent(held))).toHaveProperty('season')
  })
})

describe('what the dues are for a year', () => {
  const YEAR = { 'a-year': '30' }
  const year = (handbook: Handbook) => shown(handbook)['a-year']

  it('is asked with how they are paid, written in the template’s words, and shown when it is asked again', () => {
    const handbook = collecting({ ...YEAR, ways: ['yearly', 'season'] })
    expect(said(handbook, 'dues')).toBe('Dues are $30 a year for each member. A member who finds the dues hard to pay can ask the members to waive them.')
    expect([yearsDues(handbook), year(handbook), dues(handbook), updatesIn(handbook)]).toEqual([30, 30, [], []])
    expect(handbook.pnp.chapters.find(({ policies }) => policies.includes('dues'))?.title).toBe('Dues')
    // Answered again, the amount alone changes; and with none, nothing says one.
    expect(said(sent(handbook, { 'a-year': '35' }), 'dues')).toContain('Dues are $35 a year')
    expect(sent(handbook, { 'a-year': '0' }).policies).not.toHaveProperty('dues')
    expect([yearsDues(handbook), year(handbook)]).toEqual([undefined, 0])
    expect(collecting({}).policies).not.toHaveProperty('dues')
  })

  it('is what the group’s own words say, with the amount changed in them and nothing else', () => {
    const own = emptyHandbook('Maple')
    addStarter(own, 'good-standing')
    own.policies.dues = { ...(own.policies.dues as StatementPolicy), text: 'Each of us gives {amount} by the first frost.', terms: [{ id: 'amount', label: 'What we give', type: 'money', value: 20 }] }
    expect(year(own)).toBe(20)
    const by = own.written!['policies/dues.json'].by
    // Left as it is, it is still whoever's wrote it.
    expect(said(sent(own), 'dues')).toBe('Each of us gives $20 by the first frost.')
    expect(own.written!['policies/dues.json'].by).toBe(by)
    expect(said(sent(own, YEAR), 'dues')).toBe('Each of us gives $30 by the first frost.')
    // And where they name no amount, there is none to change.
    const none = emptyHandbook('Maple')
    none.policies.dues = { id: 'dues', title: 'Dues', topic: 'money', kind: 'statement', text: 'Each of us gives what they can.' } as StatementPolicy
    expect(said(sent(none, YEAR), 'dues')).toBe('Each of us gives what they can.')
  })
})

describe('the ways to pay, changed since they were asked', () => {
  const season = (handbook: Handbook): Handbook => {
    const statement = handbook.policies[HOW] as StatementPolicy
    handbook.policies[HOW] = { ...statement, text: 'Dues are paid {yearly}, all at once, or {season}, in parts of {season-amount}.', terms: [...statement.terms!, { id: 'season', label: 'In parts, over the season', type: 'schedule', value: { every: 1, unit: 'month', months: [...SEASON] } }, { id: 'season-amount', label: 'A part', type: 'money', value: 9 }] }
    return handbook
  }

  it('are what the form shows, and what its answers write, and not what was answered before', () => {
    const handbook = season(collecting({ grace: '20' }))
    // Collected in March alone, as was answered, though parts are offered: the documents say two things, and are told of it.
    expect(dues(handbook)).toEqual([['collecting-dues', 'dues-collected-otherwise']])
    expect(problemsIn(handbook).find(({ code }) => code === 'dues-collected-otherwise')).toMatchObject({ level: 'advice', what: 'How the dues are paid' })
    expect(shown(handbook)).toMatchObject({ ways: ['yearly', 'season'], month: 'March', 'season-from': 'april', 'season-to': 'october', 'season-amount': 9, grace: 20 })
    sent(handbook, { grace: '45' })
    expect(dues(handbook)).toEqual([])
    expect(told(handbook)).toEqual({ yearly: { every: 1, unit: 'year', months: ['march'] }, season: { every: 1, unit: 'month', months: [...SEASON] }, 'season-amount': 9 })
    expect(said(handbook, 'collecting-dues')).toContain('each part in its month')
    expect(said(handbook, 'what-a-newcomer-pays')).toContain('each part that is left')
    expect(handbook.procedures['collecting-the-dues'].steps[0]).toMatchObject({ policies: [{ policy: HOW }] })
    // As they wrote it, what was answered says all of it, the unit it was typed in as well.
    expect(shown(collecting({ ways: ['season'], 'season-from': 'may', 'season-to': 'may' }))).toMatchObject({ ways: ['season'], 'season-from': 'may', 'season-to': 'may' })
  })

  it('are advised on where they are collected in another month, or no part is offered any more, and only as the questions wrote that', () => {
    const month = collecting({})
    const statement = month.policies[HOW] as StatementPolicy
    month.policies[HOW] = { ...statement, terms: [{ ...statement.terms![0], value: { every: 1, unit: 'year', months: ['april'] } }] as StatementPolicy['terms'] }
    expect(dues(month)).toEqual([['collecting-dues', 'dues-collected-otherwise']])
    expect(shown(month)).toMatchObject({ month: 'April' })
    expect(dues(sent(month))).toEqual([])
    expect(said(month, 'collecting-dues')).toContain('they are collected in April')
    const parts = collecting({ ways: ['yearly', 'monthly'] })
    parts.policies[HOW] = { ...parts.policies[HOW], text: 'Dues are paid {yearly}.', terms: parts.policies[HOW].terms!.filter(({ id }) => id === 'yearly') } as StatementPolicy
    expect(dues(parts)).toEqual([['collecting-dues', 'dues-collected-otherwise']])
    // Changed since, it is still read where it says it as the questions have it, and is the group's own to put right.
    const changed = collecting({ month: 'April' })
    const rule = changed.policies['collecting-dues'] as PermissionPolicy
    const inMonth = (words: string) => void (changed.policies['collecting-dues'] = { ...rule, facts: rule.facts.map((fact) => (fact.id === 'in-collection-month' ? { ...fact, label: `they are collected in ${words}` } : fact)) as PermissionPolicy['facts'] })
    for (const words of ['April or, for whoever asks the clerk, whenever they can', 'any month but March', 'May, by whoever joined since', 'April or May', 'the spring']) {
      inMonth(words)
      expect(onDues(changed), words).toEqual([])
    }
    inMonth('May')
    expect(onDues(changed)).toEqual([{ policy: 'collecting-dues', code: 'dues-collected-otherwise', what: 'How the dues are paid', own: true }])
    // In the group's own words, nothing is said of it: nobody here can read those.
    const own = season(collecting({}))
    own.policies['collecting-dues'] = { ...own.policies['collecting-dues'], purpose: 'So that everybody knows.' }
    expect(dues(own)).toEqual([])
    // Whatever is answered, what is written goes together.
    for (const given of [{}, { month: 'the first week of May' }, { ways: ['season'], 'season-from': 'may', 'season-to': 'may' }, { ways: ['yearly', 'season'], 'season-from': 'may', 'season-to': 'may' }, { ways: ['monthly'] }, { ways: ['yearly', 'monthly', 'season'] }] as Given[]) expect(dues(collecting(given)), JSON.stringify(given)).toEqual([])
  })
})

describe('what the documents say by now, wherever the ways to pay are written from it', () => {
  /** Documents from before how the dues are paid was written, collected in April as was answered. */
  const april = (): Handbook => {
    const handbook = collecting({ month: 'April' })
    delete handbook.policies[HOW]
    for (const chapter of handbook.pnp.chapters) chapter.policies = chapter.policies.filter((id) => id !== HOW)
    delete handbook.written![`policies/${HOW}.json`]
    for (const note of Object.values(handbook.written!)) note.of = 'older'
    return handbook
  }
  const collectedIn = (handbook: Handbook, words: string): Handbook => {
    const rule = handbook.policies['collecting-dues'] as PermissionPolicy
    handbook.policies['collecting-dues'] = { ...rule, facts: rule.facts.map((fact) => (fact.id === 'in-collection-month' ? { ...fact, label: words } : fact)) as PermissionPolicy['facts'] }
    return handbook
  }
  const offered = (handbook: Handbook) => (updatesIn(handbook).flatMap(({ things }) => things).find(({ id }) => id === HOW)?.next as StatementPolicy | undefined)?.terms

  it('is what “Updates” offers: a month changed by hand, and not the one that was answered', () => {
    expect(offered(april())).toMatchObject([{ value: { months: ['april'] } }])
    const handbook = collectedIn(april(), 'they are collected in May')
    expect(offered(handbook)).toMatchObject([{ value: { every: 1, unit: 'year', months: ['may'] } }])
    expect(shown(handbook)).toMatchObject({ month: 'May' })
    expect(takeUpdate(handbook, `policies/${HOW}.json`)).toBe(true)
    expect(said(handbook, HOW)).toContain('every year in May')
    expect(dues(handbook)).toEqual([])
    // Changed again once it is there, the two differ, and that is said.
    expect(dues(collectedIn(handbook, 'they are collected in June'))).toEqual([['collecting-dues', 'dues-collected-otherwise']])
  })

  it('is no update to the rule that somebody changed the month in, since nothing of the example’s is another', () => {
    const rules = (handbook: Handbook) => updatesIn(handbook).flatMap(({ things }) => things).filter(({ id }) => id === 'collecting-dues')
    const handbook = collectedIn(april(), 'they are collected in May')
    expect(rules(handbook)).toEqual([])
    // One that is improved is offered, with the month that it says by now.
    const note = handbook.written!['policies/collecting-dues.json']
    handbook.written!['policies/collecting-dues.json'] = { ...note, digest: 'as it was written then' }
    expect(rules(handbook)).toMatchObject([{ edited: 'yes', next: { facts: [{ label: 'they are collected in May' }, {}] } }])
  })

  it('is asked for where it cannot be read, and neither offered nor guessed', () => {
    const handbook = collectedIn(april(), 'the clerk has come by for them')
    expect(updatesIn(handbook).flatMap(({ by, things }) => (by === 'starter:dues-each-year' ? things : []))).toEqual([])
    expect(questionsIn(handbook, form).find(({ id }) => id === 'month')).toMatchObject({ value: '', unread: true })
    // The same of a statement that names no month.
    const first = putIn(collecting({}), { ...theirWay({ every: 1, unit: 'year' }, [], 'yearly'), text: 'Dues are paid {yearly}, at the first meeting.' })
    expect(questionsIn(first, form).find(({ id }) => id === 'month')).toMatchObject({ value: '', unread: true })
    expect(lost(first)).toEqual(['Dues are paid every year, at the first meeting.'])
    // Left empty, it is asked again, whatever the form says it is; and not where nobody pays once a year.
    const left = (given: Given) => unanswered(readBy(first, form), answering(readBy(first, form), given))
    expect(left({ ways: ['yearly'], month: '' })).toEqual(['month'])
    expect(left({ ways: ['season'], month: '' })).toEqual([])
    expect(left({ ways: ['yearly'], month: 'April' })).toEqual([])
    expect(() => sent(first)).toThrow(IncompleteError)
    expect(told(sent(first, { month: 'April' }))).toEqual({ yearly: { every: 1, unit: 'year', months: ['april'] } })
    // Anywhere else the usual answer stands, as it always has.
    expect(shown(emptyHandbook('Maple Street Garden'))).toMatchObject({ month: 'March' })
    expect(readBy(emptyHandbook('Maple Street Garden'), form)).toEqual(form.questions)
  })

  it('is said over the form too: the ways of the group’s own, which stay', () => {
    // As its page has it: the example in the group's own words.
    const besides = (handbook: Handbook) => questionsIn(handbook, formFor(named(handbook, COLLECTING))!).flatMap((question) => (question.kind === 'several' && question.besides ? question.besides : []))
    expect(besides(collecting({ ways: ['yearly', 'season'] }))).toEqual([])
    const handbook = putIn(collecting({}), theirWay({ every: 3, unit: 'month' }, [{ id: 'quarter-amount', label: 'A quarter', type: 'money', value: 5 }]))
    expect(besides(handbook)).toEqual(['$5 each quarter'])
    // By its months as well, where it is called what the template calls one; and with when it is, where its name does not say.
    const two = putIn(collecting({}), theirWay({ every: 1, unit: 'month', months: ['april', 'may'] }, [{ id: 'autumn', label: 'In parts, over the season', type: 'schedule', value: { every: 1, unit: 'month', months: ['october', 'november'] } }, { id: 'helpers', label: 'Helpers of the shed:', type: 'schedule', value: { every: 2, unit: 'week' } }], 'season'))
    expect(besides(two)).toEqual(['every month in October and November', 'Helpers of the shed (every 2 weeks)'])
    // In their own words, whatever they call whoever votes.
    const called = putIn(collecting({}), { ...theirWay({ every: 3, unit: 'month' }), terms: [{ id: 'quarter', label: 'Each quarter, for new members', type: 'schedule', value: { every: 3, unit: 'month' } }] })
    called.organization.member = { one: 'voting member', many: 'voting members' }
    expect(besides(called)).toEqual(['each quarter, for new members'])
    // A name that only begins like one says nothing of when.
    const label = (words: string) => besides(putIn(collecting({}), { ...theirWay({ every: 3, unit: 'month' }), terms: [{ id: 'quarter', label: words, type: 'schedule', value: { every: 3, unit: 'month' } }] }))
    for (const words of ['Every member who can', 'Once they are asked', 'Each Mayor’s Fund garden', 'Twice what others pay', 'Each week’s host']) expect(label(words), words).toEqual([`${words} (every 3 months)`])
    for (const words of ['Every other month', 'Four times a year, by check', 'Twice a year', 'Each March and June', 'Every 3 months']) expect(label(words), words).toEqual([words.startsWith('Four') ? `${words} (every 3 months)` : words.replace(/^./, (first) => first.toLowerCase())])
  })

  it('is written once, where an answer comes to be the same as a way of the group’s own', () => {
    const seasons = () => putIn(collecting({}), { ...theirWay({ every: 1, unit: 'month', months: ['april', 'may'] }, [{ id: 'autumn', label: 'In the autumn', type: 'schedule', value: { every: 1, unit: 'month', months: ['october', 'november'] } }], 'season'), text: 'Dues are paid {season} or {autumn}.' })
    const once = sent(seasons(), { 'season-from': 'october', 'season-to': 'november' })
    expect(once.policies[HOW].terms).toMatchObject([{ id: 'autumn', label: 'In the autumn' }])
    expect(once.policies[HOW].terms).toHaveLength(1)
    // Two others stay two.
    expect(Object.keys(told(sent(seasons(), { 'season-to': 'june' })))).toEqual(['season', 'autumn'])
    const twice = putIn(collecting({}), { ...theirWay({ every: 1, unit: 'year', months: ['march'] }, [{ id: 'late', label: 'In September', type: 'schedule', value: { every: 1, unit: 'year', months: ['september'] } }], 'yearly'), text: 'Dues are paid {yearly} or {late}.' })
    expect(told(sent(twice, { month: 'September' }))).toEqual({ late: { every: 1, unit: 'year', months: ['september'] } })
  })

  /** Two that pay at the same time, and not the same. */
  const two = (value: Schedule, [one, other]: readonly [readonly [id: string, label: string, amount: number], readonly [id: string, label: string, amount: number]], text: string) =>
    putIn(collecting({}), {
      ...theirWay(value),
      text,
      terms: [one, other].flatMap(([id, label, amount]) => [
        { id, label, type: 'schedule' as const, value },
        { id: `${id}-amount`, label: 'A part', type: 'money' as const, value: amount },
      ]),
    })

  it.each([
    ['a small plot and a large one, every month', { every: 1, unit: 'month' }, [['small', 'A small plot', 5], ['large', 'A large plot', 10]], 'A small plot pays {small-amount} {small}. A large plot pays {large-amount} {large}.', 'monthly-amount', 'A large plot ($10 every month)'],
    ['a household and a senior, each March', { every: 1, unit: 'year', months: ['march'] }, [['family', 'A household', 60], ['senior', 'A senior', 30]], 'Dues are paid {family}, {family-amount}, or {senior}, {senior-amount}.', undefined, 'A senior ($30 every year in March)'],
  ] as const)('leaves two ways that differ only in what they come to: %s', (_, value, both, text, asked, besides) => {
    const handbook = two(value as Schedule, both, text)
    const ways = structuredClone(handbook.policies[HOW].terms)
    // As the form has it: one in its boxes, and the other named as one that stays.
    if (asked) expect(shown(handbook)[asked]).toBe(both[0][2])
    expect(questionsIn(handbook, form).find(({ id }) => id === 'ways')).toMatchObject({ besides: [besides] })
    expect(sent(handbook).policies[HOW].terms).toEqual(ways)
    expect(sent(handbook).policies[HOW].terms).toEqual(ways)
  })

  it('writes one that the form adds beside one of theirs in the same months only where it comes to something else', () => {
    const handbook = () => two({ every: 1, unit: 'month', months: ['april', 'may'] }, [['season', 'In spring', 5], ['autumn', 'For those who come late', 10]], 'Dues are paid {season}, or {autumn}.')
    const autumn = (given: Given) => {
      const to = handbook()
      const [late] = to.policies[HOW].terms!.filter(({ id }) => id === 'autumn')
      Object.assign(late, { value: { every: 1, unit: 'month', months: ['october', 'november'] } })
      return Object.keys(told(sent(to, { 'season-from': 'october', 'season-to': 'november', ...given })))
    }
    expect(autumn({ 'season-amount': '5' })).toEqual(['season', 'season-amount', 'autumn', 'autumn-amount'])
    expect(autumn({ 'season-amount': '10' })).toEqual(['autumn', 'autumn-amount'])
    expect(autumn({ 'season-amount': '0' })).toEqual(['autumn', 'autumn-amount'])
  })

  it('loses none of theirs that the form does not name, whatever they are', () => {
    // The same few hundred each time.
    let seed = 20261225
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const some = (most: number) => Math.floor(random() * most)
    const pick = <T>(among: readonly T[]): T => among[some(among.length)]
    const months = (): Schedule['months'] => {
      const [from, length] = [some(MONTHS.length), 1 + some(6)]
      const named = pick([[], MONTHS.filter((_, at) => (at - from + MONTHS.length) % MONTHS.length < length), MONTHS.filter(() => random() < 0.3)])
      return named.length > 0 ? named : undefined
    }
    const schedule = (): Schedule => {
      const [named, [every, unit]] = [months(), pick([[1, 'month'], [1, 'month'], [1, 'year'], [1, 'year'], [2, 'month'], [3, 'month'], [6, 'month'], [2, 'week'], [2, 'year']] as const)]
      return { every, unit, ...(named ? { months: named } : {}) }
    }
    const bases = [collecting({}), collecting({ ways: ['yearly', 'season'] })]
    let written = 0
    for (let run = 0; run < 400; run += 1) {
      const handbook = structuredClone(pick(bases))
      const ids = ['yearly', 'monthly', 'season', 'quarter', 'spring', 'parts'].map((id) => [random(), id] as const).sort(([a], [b]) => a - b).slice(0, 1 + some(3)).map(([, id]) => id)
      // In a few of them, two at the same time.
      const same = random() < 0.3 ? schedule() : undefined
      const terms = ids.flatMap((id) => [
        { id, label: `By ${id}`, type: 'schedule' as const, value: structuredClone(same ?? schedule()) },
        ...(random() < 0.5 ? [{ id: `${id}-amount`, label: `Of ${id}`, type: 'money' as const, value: 1 + some(50) }] : []),
      ])
      putIn(handbook, { ...theirWay({ every: 1, unit: 'year' }), text: `Dues are paid ${ids.map((id) => `{${id}}`).join(', or ')}.`, terms })
      const questions = questionsIn(handbook, form)
      const what = JSON.stringify(terms)
      // Once a year, and no month: that is asked for, and nothing is written without.
      if (questions.some((question) => question.kind === 'text' && question.unread)) {
        expect(() => sent(structuredClone(handbook)), what).toThrow(IncompleteError)
        continue
      }
      const gone = lost(handbook)
      const now = sent(handbook).policies[HOW].terms!
      const names = (list: readonly { id: string }[]) => list.map(({ id }) => id).sort()
      expect(gone, what).toEqual([])
      expect(names(now), what).toEqual(names(terms))
      for (const term of terms) expect(now.find(({ id }) => id === term.id), what).toEqual(term)
      const once = JSON.stringify(handbook.policies)
      expect(JSON.stringify(sent(handbook).policies), what).toBe(once)
      written += 1
    }
    expect(written).toBeGreaterThan(250)
  }, 60_000)
})

describe('when what the dues are says they are paid', () => {
  const saying = (text: string, value: Schedule = { every: 1, unit: 'month', months: [...SEASON] }) => {
    const handbook = emptyHandbook('Maple')
    addStarter(handbook, 'good-standing')
    handbook.policies.dues = { ...(handbook.policies.dues as StatementPolicy), text }
    return paidOtherwise(putIn(handbook, theirWay(value, [], 'season'))) !== undefined
  }

  it.each([
    ['Dues are {amount} a year for each member, paid in {month}. Someone who joins later pays less.', 'january'],
    ['Dues are {amount} a year for each family, and half of that alone, paid in {month}.', 'january'],
    ['Our dues are {amount} a year, due by the end of {month}.', 'january'],
    ['Dues are {amount} a year, due March 1.', 'march'],
    ['Dues are {amount} a year. Dues are paid all at once in March.', 'march'],
    ['The dues are payable once a year, in May.', 'may'],
    ['Annual dues are due on April 15th.', 'april'],
  ] as const)('is found where there is no doubt of it: %s', (text, month) => {
    expect(saying(text)).toBe(true)
    expect(saying(text, { every: 1, unit: 'year', months: ['june'] })).toBe(true)
    // The same month, or none that is named, is the same thing.
    expect(saying(text, { every: 1, unit: 'year', months: [month] })).toBe(false)
    expect(saying(text, { every: 1, unit: 'year' })).toBe(false)
  })

  it('is found where they are said to be paid every month, and nobody can pay in parts', () => {
    expect(saying('Dues are {amount} a year, paid every month from April to October.', { every: 1, unit: 'year', months: ['march'] })).toBe(true)
    expect(saying('Dues are {amount} a year, paid every month from April to October.')).toBe(false)
  })

  it.each([
    'Whoever has not paid by June gets a kind note.',
    'The deposit is paid in April.',
    'Dues are paid in parts, the first due in April.',
    'Dues are {amount} a year. A key is paid in May.',
    'Dues are not due in March any more.',
    'Dues are {amount} a year for each member who has not paid in March.',
    'Dues are paid in April or May.',
    'Dues are paid in March, except by whoever joins later.',
    'The dues of whoever left are due in June.',
  ])('is not guessed at: %s', (text) => {
    expect(saying(text)).toBe(false)
  })

  it('is the same thing by the first of the month after', () => {
    expect(saying('Dues are due by April 1.', { every: 1, unit: 'year', months: ['march'] })).toBe(false)
    expect(saying('Dues are due by January 1st.', { every: 1, unit: 'year', months: ['december'] })).toBe(false)
    expect(saying('Dues are due by April 2.', { every: 1, unit: 'year', months: ['march'] })).toBe(true)
  })
})

describe('the form for the ways to pay', () => {
  it('does not take nothing ticked, since there has to be some way to pay, unless the group has one of its own', () => {
    const handbook = collecting({ ways: ['season'] })
    const words = structuredClone(handbook)
    expect(() => sent(handbook, { ways: [] })).toThrow(IncompleteError)
    expect(handbook).toEqual(words)
    expect(() => sent(emptyHandbook('Maple'), { ways: [] })).toThrow(IncompleteError)
    expect(() => sent(putIn(emptyHandbook('Maple'), theirWay({ every: 3, unit: 'month' })), { ways: [] })).not.toThrow()
  })

  it('says one month as once a year, and every month of the year once', async () => {
    const one = collecting({ ways: ['season'], 'season-from': 'may', 'season-to': 'may', 'season-amount': '9' })
    expect(said(one, HOW)).toContain('Dues are paid every year in May, all at once for $9.')
    expect(said(one, 'collecting-dues')).toContain('they are collected in May')
    expect(JSON.stringify([one.policies[HOW], one.policies['collecting-dues'], one.procedures])).not.toMatch(/\bparts?\b|March/i)
    expect(offersParts(one)).toBe(false)
    expect(scheduleInEnglish({ every: 1, unit: 'month', months: ['may'] })).toBe('every year in May')
    expect(scheduleInEnglish({ every: 1, unit: 'week', months: ['may'] })).toBe('every week in May')
    await adoptable(one, 'one month')
    const all = collecting({ ways: ['monthly', 'season'], 'season-from': 'january', 'season-to': 'december' })
    expect(told(all)).toEqual({ monthly: { every: 1, unit: 'month' } })
    const both = collecting({ ways: ['yearly', 'season'], 'season-from': 'may', 'season-to': 'may' })
    expect(said(both, 'collecting-dues')).toContain('they are collected in March or May')
  }, 60_000)

  it('counts the parts, and knows what a year is, to say what they come to', () => {
    const handbook = collecting({ ways: ['season'] })
    const asked = (id: string): Extract<Question, { kind: 'number' }> => questionsIn(handbook, form).find((question): question is Extract<Question, { kind: 'number' }> => question.id === id && question.kind === 'number')!
    // Nothing says what the dues are yet, and nothing is said of a year.
    expect(asked('season-amount').comesTo).toEqual({ parts: { from: 'season-from', to: 'season-to' }, year: 'a-year' })
    addStarter(handbook, 'good-standing')
    const questions = questionsIn(handbook, form)
    const { comesTo } = asked('season-amount')
    expect(comesTo).toMatchObject({ whole: 20 })
    expect(asked('monthly-amount').comesTo).toEqual({ parts: 12, whole: 20, year: 'a-year' })
    expect(partsOf(questions, comesTo!, () => undefined)).toBe(7)
    expect(partsOf(questions, comesTo!, (id) => ({ 'season-from': 'november', 'season-to': 'february' })[id])).toBe(4)
    expect(partsOf(questions, comesTo!, (id) => ({ 'season-to': 'april' })[id])).toBe(1)
    expect(partsOf(questions, comesTo!, (id) => ({ 'season-from': 'may', 'season-to': 'april' })[id])).toBe(12)
    expect(partsOf(questions, asked('monthly-amount').comesTo!, () => undefined)).toBe(12)
    expect(inAll(7, 9)).toBe(63)
    expect(inAll(7, 12.55)).toBe(87.85)
    expect(eachOf(7, 63)).toEqual({ each: 9, exact: true })
    expect(eachOf(7, 60)).toEqual({ each: 8.57, exact: false })
  })
})

describe('good standing, where dues are paid in parts', () => {
  const offering = (handbook: Handbook) => putIn(handbook, theirWay({ every: 1, unit: 'month', months: [...SEASON] }, [], 'season'))

  it('is advised on once in documents that ask for the whole year’s dues, and nothing of theirs is changed', async () => {
    const handbook = before()
    expect(dues(handbook)).toEqual([])
    const words = structuredClone(handbook.policies['member-in-good-standing'])
    offering(handbook)
    // The month the dues are paid in is said otherwise as well, in what they are.
    expect(dues(handbook)).toEqual([['dues', 'dues-paid-otherwise'], ['member-in-good-standing', 'dues-whole-to-vote']])
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('dues-whole')).map(({ level }) => level)).toEqual(['advice'])
    expect(handbook.policies['member-in-good-standing']).toEqual(words)
    // They go on as they are: told only what is due so far, that is a no.
    const ask = await asker(handbook)
    expect(ask('membership.fairgarden.org/policies/good-standing', { 'dues-up-to-date': true, 'dues-waived': false, 'member-hours': 20 })).toMatchObject({ allow: false, missing: ['dues-paid'] })
    // Once a year, whatever the month, is no part.
    expect(dues(putIn(before(), theirWay({ every: 1, unit: 'year', months: ['january'] })))).toEqual([])
    // Answered again, it goes by what is due so far.
    buildBasic(handbook, STANDING, answering(STANDING.questions))
    expect(dues(handbook)).toEqual([['dues', 'dues-paid-otherwise']])
  })

  it('has the questions answered again only where they wrote the rule as it is, and else that one thing changed', () => {
    // As the questions wrote it, before they asked for what is due so far.
    const written = emptyHandbook('Maple')
    buildBasic(written, STANDING, answering(STANDING.questions))
    const old = asItWas(written)
    for (const id of ['member-in-good-standing', 'who-may-vote']) old.written![`policies/${id}.json`].digest = digestOfThing(old.policies[id])
    offering(old)
    const whole = () => onDues(old).find(({ code }) => code === 'dues-whole-to-vote')
    expect(whole()).toEqual({ policy: 'member-in-good-standing', code: 'dues-whole-to-vote' })
    // One who may vote changed since would be written over with it.
    old.policies['who-may-vote'] = { ...old.policies['who-may-vote'], notes: 'By a card that is held up.' }
    expect(whole()).toMatchObject({ own: true })
    // What another wrote, or nobody noted, is the group's own.
    expect(onDues(offering(before())).find(({ code }) => code === 'dues-whole-to-vote')).toMatchObject({ own: true })
  })

  it('counts what is due so far in place of all of it, and leaves the rest of a rule of the group’s own as it is', async () => {
    const handbook = emptyHandbook('Maple Trust')
    const yes = (id: string, label: string, negative: string) => ({ id, type: 'yes-no' as const, label, negative })
    const rule: PermissionPolicy = {
      id: 'a-garden-in-good-standing',
      title: 'A garden in good standing',
      topic: 'membership',
      kind: 'permission',
      standard: 'membership.fairgarden.org/policies/good-standing',
      subject: 'A garden',
      verb: 'is',
      action: 'in good standing',
      facts: [
        { ...yes('dues-paid', 'the garden has paid the dues the Board has set', 'the garden has not paid the dues the Board has set'), help: 'As the treasurer has it.' },
        yes('meets-additional-criteria', 'the garden meets the Board’s additional criteria', 'the garden does not meet the Board’s additional criteria'),
        yes('rules-kept', 'the garden keeps the rules', 'the garden does not keep the rules'),
      ],
      requirements: [
        { id: 'a', condition: { match: 'all', tests: [{ fact: 'dues-paid', is: true }] }, reason: 'Its dues are not paid.' },
        { id: 'b', condition: { match: 'all', tests: [{ fact: 'meets-additional-criteria', is: true }] } },
        { id: 'c', condition: { match: 'all', tests: [{ fact: 'rules-kept', is: true }] }, unless: { match: 'all', tests: [{ fact: 'dues-paid', is: true }] } },
      ],
      examples: [
        { id: 'all', title: 'All of it', facts: { 'dues-paid': true, 'meets-additional-criteria': true, 'rules-kept': true }, expect: { allow: true } },
        { id: 'unpaid', title: 'Not paid', facts: { 'dues-paid': false, 'meets-additional-criteria': true, 'rules-kept': true }, expect: { allow: false, because: ['a'] } },
        { id: 'no-criteria', title: 'Not those', facts: { 'dues-paid': true, 'meets-additional-criteria': false, 'rules-kept': true }, expect: { allow: false, because: ['b'] } },
      ],
    }
    putIn(handbook, rule as never)
    offering(handbook)
    expect(onDues(handbook)).toEqual([{ policy: rule.id, code: 'dues-whole-to-stand', own: true }])
    expect(countsSoFar(handbook, rule.id)).toBe(false)
    // Every text of it that speaks of the dues, and as it is: they are the group's own.
    const { standing } = wholeOnlyThough(handbook)!
    expect(textsOnDues(handbook, standing).map(({ at, now, then, own }) => [at, now === then, own, now])).toEqual([
      ['asked', true, true, 'the garden has paid the dues the Board has set'],
      ['asked-not', true, true, 'the garden has not paid the dues the Board has set'],
      ['help', true, true, 'As the treasurer has it.'],
      ['told:a', true, true, 'Its dues are not paid.'],
      ['example:unpaid', true, true, 'Not paid'],
    ])
    // Left as they are, nothing else is another: with that one fact called as before, it is the rule there was.
    expect(JSON.parse(JSON.stringify(countSoFar(handbook, standing)).replaceAll('dues-up-to-date', 'dues-paid'))).toEqual(rule)
    const so = 'the garden has paid what is due so far of the dues the Board has set'
    const counted = countSoFar(handbook, standing, { asked: so, 'asked-not': 'the garden is behind with the dues the Board has set', help: '', 'told:a': 'What is due so far is not paid.' })
    expect(counted.facts[0]).toEqual({ id: 'dues-up-to-date', type: 'yes-no', label: so, negative: 'the garden is behind with the dues the Board has set' })
    expect(counted.requirements).toMatchObject([{ reason: 'What is due so far is not paid.' }, { id: 'b' }, { id: 'c' }])
    handbook.policies[rule.id] = counted
    expect(onDues(handbook)).toEqual([])
    expect(countsSoFar(handbook, rule.id)).toBe(true)
    await adoptable(handbook, 'counting so far', new Set([...ALLOWED_ADVICE, 'belongs-in-bylaws', 'policy-unused', 'standard-untold', 'examples-skip-requirement']))
    const ask = await asker(handbook)
    const facts = { 'meets-additional-criteria': true, 'rules-kept': true }
    expect(ask(rule.standard!, { ...facts, 'dues-up-to-date': true, 'dues-paid': false })).toMatchObject({ allow: true })
    expect(ask(rule.standard!, { ...facts, 'dues-up-to-date': false, 'dues-paid': false })).toMatchObject({ allow: false })
    // Nobody gains by it where nothing is told: that is still a no.
    expect(ask(rule.standard!, facts)).toMatchObject({ allow: false, missing: ['dues-up-to-date'] })
    // Where it asks both, what it said of the one that stays is there once, and the other's words are nobody's to change.
    const both: PermissionPolicy = { ...rule, facts: [...rule.facts, yes('dues-up-to-date', 'it is up to date', 'it is not up to date')], requirements: [{ id: 'a', condition: { match: 'all', tests: [{ fact: 'dues-paid', is: true }, { fact: 'dues-up-to-date', is: true }] } }] }
    expect(textsOnDues(handbook, both).map(({ at }) => at)).toEqual(['example:unpaid'])
    const twice = countSoFar(handbook, both)
    expect(twice.facts.map(({ id }) => id)).toEqual(['meets-additional-criteria', 'rules-kept', 'dues-up-to-date'])
    expect(twice.requirements[0].condition.tests).toEqual([{ fact: 'dues-up-to-date', is: true }])
  }, 60_000)

  it('puts none of a group’s own words another way: only the texts that the templates wrote are filled in as they are by now', () => {
    const handbook = offering(before())
    const { standing } = wholeOnlyThough(handbook)!
    const texts = (label: string, negative: string, reason: string, more: Partial<PermissionPolicy> = {}) => {
      const [first, ...others] = standing.requirements
      const [paid, ...facts] = standing.facts
      return textsOnDues(handbook, { ...standing, facts: [{ ...paid, label, negative } as never, ...facts], requirements: [{ ...first, reason }, ...others], ...more })
    }
    // As the templates had it.
    const asWritten = textsOnDues(handbook, standing)
    expect(asWritten.map(({ at, then, own }) => [at, then, own])).toEqual([
      ['asked', DUE_SO_FAR.label, false],
      ['asked-not', DUE_SO_FAR.negative, false],
      ['told:dues', expect.stringMatching(/^What is due so far of this year's dues is not paid yet\./), false],
    ])
    expect(asWritten.every(({ now }) => !now.includes('so far'))).toBe(true)
    expect(countSoFar(handbook, standing).facts[0]).toMatchObject({ id: 'dues-up-to-date', ...DUE_SO_FAR })
    // Each text that a template writes there is known, whatever it was answered: as it said it before, it comes to what it says now.
    const example = emptyHandbook('Maple')
    addStarter(example, 'good-standing')
    const answered = ([{}, { waivable: 'no' }, { waivable: 'yes', 'dues-set-by': 'members' }] as Given[]).map((given) => {
      const by = emptyHandbook('Maple')
      buildBasic(by, STANDING, answering(STANDING.questions, given))
      return by
    })
    for (const now of [example, ...answered]) {
      const rule = now.policies['member-in-good-standing'] as PermissionPolicy
      const old = asItWas(rule)
      expect(countSoFar(now, old)).toEqual(rule)
    }
    // In the group's own, each stays to the letter.
    for (const [label, negative, reason] of [
      ['the member has paid their dues in full', 'the member has not paid their dues in full', 'Pay all of this year’s dues to be in good standing.'],
      ["the member has paid this year's dues by April 1", "the member had not paid this year's dues by April 1", 'The whole year’s dues are due by April 1.'],
      ["the member has paid all of the year's dues", "the member has not paid all of the year's dues", 'All of the $20 is in, and nothing less.'],
      ['the member has paid the full annual dues', 'the member has not paid the full annual dues', 'The dues are not paid.'],
    ]) {
      const found = texts(label, negative, reason)
      expect(found.map(({ at, now, then, own }) => [at, now, then, own])).toEqual([['asked', label, label, true], ['asked-not', negative, negative, true], ['told:dues', reason, reason, true]])
    }
    // With its purpose and its notes, where those are about the dues, and not where they are about something else.
    const about = texts(DUE_SO_FAR.label, DUE_SO_FAR.negative, 'Pay up.', { purpose: 'So that the dues come in.', notes: 'Ask the clerk.' })
    expect(about.map(({ at }) => at)).toEqual(['asked', 'asked-not', 'told:dues', 'purpose'])
    // In a group's own word for whoever votes, the templates' texts are still theirs.
    const sending = offering(before())
    sending.organization.member = { one: 'keyholder', many: 'keyholders' }
    const worded = JSON.parse(JSON.stringify(wholeOnlyThough(sending)!.standing).replaceAll('member has', 'keyholder has')) as PermissionPolicy
    expect(textsOnDues(sending, worded).find(({ at }) => at === 'asked')).toMatchObject({ now: "the keyholder has paid this year's dues", then: "the keyholder has paid what is due so far of this year's dues", own: false })
  })

  it('has the titles of the examples that speak of the dues to look over too, and not those that the templates wrote', async () => {
    const handbook = offering(before())
    const { standing } = wholeOnlyThough(handbook)!
    // As the templates had them, each is as true of what is due so far.
    expect(standing.examples.length).toBeGreaterThan(3)
    expect(textsOnDues(handbook, standing).filter(({ at }) => at.startsWith('example'))).toEqual([])
    const facts = { 'dues-waived': false, 'member-hours': 20 }
    const half = 'Has paid half of the $20 by June, and the rest is to come'
    const examples: PermissionPolicy['examples'] = [
      ...standing.examples,
      { id: 'half', title: half, facts: { ...facts, 'dues-paid': false }, expect: { allow: false, because: ['dues'] } },
      { id: 'all-in', title: 'All of the dues are in by March', facts: { ...facts, 'dues-paid': true }, expect: { allow: true } },
      { id: 'many', title: 'Comes every weekend', facts: { ...facts, 'dues-paid': true }, expect: { allow: true } },
    ]
    const own = { ...standing, examples }
    expect(textsOnDues(handbook, own).slice(3)).toEqual([
      { at: 'example:half', kind: 'example-not', now: half, then: half, own: true },
      { at: 'example:all-in', kind: 'example', now: 'All of the dues are in by March', then: 'All of the dues are in by March', own: true },
    ])
    const titles = (policy: PermissionPolicy) => policy.examples.slice(standing.examples.length).map(({ title }) => title)
    const said = countSoFar(handbook, own, { 'example:half': 'Has paid nothing by June', 'example:all-in': '' })
    // Each has to be called something: an empty one is as it was.
    expect(titles(said)).toEqual(['Has paid nothing by June', 'All of the dues are in by March', 'Comes every weekend'])
    handbook.policies[standing.id] = said
    await adoptable(handbook, 'its examples', new Set([...ALLOWED_ADVICE, 'belongs-in-bylaws', 'dues-paid-otherwise']))
  }, 60_000)

  it('has only its texts changed, where it counts what is due so far already', () => {
    const handbook = offering(before())
    const { standing } = wholeOnlyThough(handbook)!
    const first = countSoFar(handbook, standing, { asked: 'the member is up to date', help: 'Ask the clerk.' })
    // What somebody else has it say by then is what is there to look over, and the templates' own texts are not taken for the group's.
    expect(textsOnDues(handbook, first).map(({ at, now, then, own }) => [at, now === then, own])).toEqual([['asked', true, true], ['asked-not', true, false], ['told:dues', true, false]])
    expect(countSoFar(handbook, first)).toEqual(first)
    const second = countSoFar(handbook, first, { 'told:dues': 'Pay what is due.' })
    expect(second).toEqual({ ...first, requirements: first.requirements.map((one) => (one.id === 'dues' ? { ...one, reason: 'Pay what is due.' } : one)) })
    const helped = countSoFar(handbook, { ...first, facts: first.facts.map((fact) => (fact.id === 'dues-up-to-date' ? { ...fact, help: 'By the books.' } : fact)) as PermissionPolicy['facts'] }, { help: '' })
    expect(helped).toEqual(first)
  })

  it('names the files to change, where the documents are kept in a repository that nothing here can change', () => {
    const handbook = offering(before())
    const id = 'member-in-good-standing'
    const named = (policy = id) => [changedInFile(handbook, policy), testsToChange(handbook, policy)]
    expect(named()).toEqual([undefined, undefined])
    handbook.repository = { digest: 'x', builtAt: '2026-12-01T00:00:00.000Z', holds: { [`policies/${id}`]: 'x', 'policies/dues': 'x' } }
    // Said over the documents in force, with where it is; and not in a draft, where nobody could do anything about it.
    expect(onDues(handbook)).toContainEqual({ policy: id, code: 'dues-whole-to-vote', own: true })
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('dues-whole'))).toEqual([])
    const [file, tests] = named()
    // By where it is in the folder; and with the tests beside it, which go by the same facts.
    const folder = new Set(folderOf(handbook).keys())
    expect([...folder]).toContain(file)
    expect(tests).toBe(`${id}_test.rego`)
    expect(folderOf(handbook).get(file!.replace(`${id}.rego`, tests!))).toMatch(/"dues-paid": true/)
    // What the dues are has none, unless others follow these documents.
    const beside = named('dues')[0]!.replace('dues.rego', 'dues_test.rego')
    expect(folder.has(named('dues')[0]!)).toBe(true)
    expect([named('dues')[1], folder.has(beside)]).toEqual([undefined, false])
    handbook.policies.dues = { ...handbook.policies.dues, bindsFollowers: true }
    expect([named('dues')[1], folderOf(handbook).has(beside)]).toEqual(['dues_test.rego', true])
    handbook.repository!.changeable = true
    expect(named()).toEqual([undefined, undefined])
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('dues-whole'))).toHaveLength(1)
  })

  it('names what another policy answers too, among what answering the questions would leave out of a rule', () => {
    const handbook = emptyHandbook('Maple')
    buildBasic(handbook, STANDING, answering(STANDING.questions))
    const criteria = { ...structuredClone(handbook.policies['who-may-vote']), id: 'the-boards-criteria', title: 'The Board’s criteria', standard: undefined }
    delete criteria.standard
    handbook.policies[criteria.id] = criteria
    const [standing, voting] = [handbook.policies['member-in-good-standing'], handbook.policies['who-may-vote']] as PermissionPolicy[]
    standing.facts.push({ id: 'meets-criteria', type: 'yes-no', label: 'the member meets the Board’s additional criteria', negative: 'the member does not meet the Board’s additional criteria', policy: criteria.id })
    standing.requirements.push({ id: 'criteria', condition: { match: 'all', tests: [{ fact: 'meets-criteria', is: true }] } })
    const build = (into: Handbook, answers: Answers) => buildBasic(into, STANDING, answers)
    expect(leftOut(handbook, STANDING.questions, build)).toEqual([{ policy: standing.id, title: standing.title, facts: ['the member meets the Board’s additional criteria'] }])
    // Voting goes by good standing, whatever the group calls its rule for it: the questions write the same.
    const own = { ...standing, id: 'our-standing', standard: 'membership.fairgarden.org/policies/good-standing' }
    delete handbook.policies['member-in-good-standing']
    handbook.policies[own.id] = own
    handbook.policies['who-may-vote'] = JSON.parse(JSON.stringify(voting).replaceAll('member-in-good-standing', own.id)) as PermissionPolicy
    expect(leftOut(handbook, STANDING.questions, build).map(({ policy }) => policy)).toEqual([own.id])
  })

  it('says that somebody could not vote only where voting goes by it', () => {
    const handbook = offering(before())
    delete handbook.policies['who-may-vote']
    expect(dues(handbook)).toContainEqual(['member-in-good-standing', 'dues-whole-to-stand'])
  })

  it('is advised on where a rule asks for both, and not where either will do', () => {
    const handbook = offering(before())
    const standing = handbook.policies['member-in-good-standing'] as PermissionPolicy
    const asked = standing.requirements.find(({ condition }) => condition.tests.some(({ fact }) => fact === 'dues-paid'))!
    standing.facts.push({ id: 'dues-up-to-date', type: 'yes-no', label: 'the member is up to date', negative: 'the member is not up to date' })
    standing.requirements.push({ id: 'requirement-9', condition: { match: 'all', tests: [{ fact: 'dues-up-to-date', is: true }] } })
    expect(dues(handbook)).toContainEqual(['member-in-good-standing', 'dues-whole-to-vote'])
    standing.requirements.pop()
    asked.condition = { match: 'any', tests: [...asked.condition.tests, { fact: 'dues-up-to-date', is: true }] }
    expect(dues(handbook)).toEqual([['dues', 'dues-paid-otherwise']])
  })

  it('is read back as the same answer from a rule that asks whether the dues are paid', () => {
    const own = before()
    const rule = own.policies['member-in-good-standing'] as PermissionPolicy
    own.policies = { ours: { ...rule, id: 'ours', standard: 'membership.fairgarden.org/policies/good-standing' } }
    const build = (handbook: Handbook, answers: Answers) => buildBasic(handbook, STANDING, answers)
    expect(readBack(own, STANDING.questions, build).choices).not.toHaveProperty('dues')
    expect(leftOut(own, STANDING.questions, build).flatMap(({ facts }) => facts).filter((fact) => /dues/.test(fact))).toEqual([])
    // Where they ask for none, that is what is read.
    const none = emptyHandbook('Maple')
    buildBasic(none, STANDING, answering(STANDING.questions, { dues: 'no' }))
    const without = none.policies['member-in-good-standing'] as PermissionPolicy
    none.policies = { ours: { ...without, id: 'ours', standard: 'membership.fairgarden.org/policies/good-standing' } }
    expect(readBack(none, STANDING.questions, build).choices).toMatchObject({ dues: 'no' })
  })

  it('is said of the organizations that send delegates, in a federation', () => {
    const handbook = emptyHandbook('Maple Federation')
    handbook.organization.sends = { one: 'garden', many: 'gardens' }
    buildBasic(handbook, STANDING, answering(STANDING.questions))
    expect(JSON.stringify(handbook.policies['member-in-good-standing'])).toContain("the garden that sent the member has paid what is due so far of this year's dues")
    const standing = JSON.parse(JSON.stringify(handbook.policies['member-in-good-standing']).replaceAll('dues-up-to-date', 'dues-paid')) as PermissionPolicy
    handbook.policies['member-in-good-standing'] = standing
    expect(onDues(offering(handbook)).find(({ code }) => code === 'dues-whole-to-vote')).toMatchObject({ what: 'a garden' })
  })
})
