import { describe, expect, it } from 'vitest'
import { BASICS, buildBasic, standingIn } from '../lib/handbook/basics.ts'
import { addBlank, BLANKS } from '../lib/handbook/blanks.ts'
import { checklistOf, questionsIn, standingOfItem } from '../lib/handbook/checklist.ts'
import { check } from '../lib/handbook/checks.ts'
import { changedFiles, filesOf, treeOf } from '../lib/handbook/files.ts'
import { FIRST_ITEMS, FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type Handbook } from '../lib/handbook/model.ts'
import { unanswered, type Question } from '../lib/handbook/questions.ts'
import { addStarter, buildStarter, isAdded, STARTERS, type Starter } from '../lib/handbook/starters.ts'
import { adoptable, ALLOWED_ADVICE, answering, variations, type Given } from './helpers/answering.ts'
import './handbook/fixtures.ts'

/**
 * Writing by answering. Hardly anybody should have to write a rule or a
 * procedure by hand, so whatever is answered has to come out as something
 * their group could adopt as it is.
 */

const ASKED = STARTERS.filter((starter): starter is Starter & Required<Pick<Starter, 'questions' | 'fill'>> => starter.questions !== undefined)
const named = <T extends { id: string }>(things: readonly T[]) => things.map((thing) => [thing.id, thing] as const)

const built = (starter: Starter, given: Given = {}, handbook = emptyHandbook('Test')): Handbook => {
  buildStarter(handbook, starter, answering(starter.questions!, given))
  return handbook
}

/** What somebody sees at once, and what is folded away. */
const asksLittle = (questions: readonly Question[], what: string) => {
  const inView = questions.filter(({ more, when }) => !more && !when)
  expect(inView.length, what).toBeGreaterThan(0)
  expect(inView.length, what).toBeLessThanOrEqual(8)
  expect(new Set(questions.map(({ id }) => id)).size, what).toBe(questions.length)
  // What another's answer brings up is never in view without the other.
  for (const { when, more, id } of questions) if (when && !more) expect(questions.find(({ id }) => id === when.question)?.more, `${what}.${id}`).toBeUndefined()
}

describe('every list of questions', () => {
  it('has a few in view, and the rest out of the way', () => {
    for (const { id, questions } of [...BASICS, ...ASKED, ...BLANKS]) asksLittle(questions, id)
    asksLittle(FIRST_QUESTIONS, 'the first draft')
  })
})

describe('an example, written from answers', () => {
  it.each(named(ASKED))('is the example itself, as usually answered: %s', async (_, starter) => {
    const handbook = built(starter)
    expect(isAdded(handbook, starter)).toBe(true)
    const added = emptyHandbook('Test')
    addStarter(added, starter.id)
    expect({ ...handbook, answers: undefined }).toEqual({ ...added, answers: undefined })
    await adoptable(handbook, starter.id)
    const before = structuredClone(handbook)
    built(starter, {}, handbook)
    expect(handbook).toEqual(before)
  })

  it.each(named(ASKED))('holds whatever is answered to each question: %s', async (_, starter) => {
    for (const question of starter.questions) {
      for (const value of variations(question)) {
        // Over what was answered before, as somebody who changes their mind does it.
        const what = `${starter.id}.${question.id} = ${JSON.stringify(value)}`
        await adoptable(built(starter, { [question.id]: value }, built(starter)), what, starter.shares ? new Set([...ALLOWED_ADVICE, 'policy-unused']) : undefined)
      }
    }
  }, 120_000)

  it('keeps a rule that another one writes too, and what the bylaws say', () => {
    const handbook = emptyHandbook('Test')
    const [spending, paying, joining] = ['spending-money', 'paying-members-back', 'who-belongs'].map((id) => ASKED.find((starter) => starter.id === id)!)
    built(spending, { small: '40', planned: '0' }, handbook)
    const { 'who-approves-spending': theirs } = structuredClone(handbook.policies)
    built(paying, {}, handbook)
    expect(handbook.policies['who-approves-spending']).toEqual(theirs)

    buildBasic(handbook, BASICS.find(({ id }) => id === 'who-belongs')!, answering(BASICS.find(({ id }) => id === 'who-belongs')!.questions, { hours: '0', first: ['vouched'], decides: 'committee' }))
    const rule = structuredClone(handbook.policies['becoming-a-member'])
    built(joining, {}, handbook)
    expect(handbook.policies['becoming-a-member']).toEqual(rule)
    // The steps are the ones that rule needs, and no others.
    expect(handbook.procedures['someone-asks-to-join'].steps.map(({ id }) => id)).toEqual(['write-back', 'vouch', 'committee', 'add', 'first-listed', 'first-read'])
  })

  it('follows what the bylaws were answered about an election', () => {
    const handbook = emptyHandbook('Test')
    const electing = BASICS.find(({ id }) => id === 'electing')!
    buildBasic(handbook, electing, answering(electing.questions, { ballot: 'hands', win: 'runoff' }))
    built(ASKED.find(({ id }) => id === 'officers')!, {}, handbook)
    const steps = new Map(handbook.procedures['electing-officers'].steps.map((step) => [step.id, step]))
    expect(steps.get('vote')?.action).toMatch(/show of hands/)
    expect(steps.get('declare')?.policies[0].otherwise).toMatch(/between the two/)
  })
})

describe('the checklist', () => {
  it('has questions for everything on it', () => {
    expect(checklistOf(emptyHandbook('Test')).filter(({ form }) => !form).map(({ id }) => id)).toEqual([])
  })

  it('can be answered from top to bottom, and starts from what was answered before', async () => {
    const handbook = emptyHandbook('Test')
    for (const item of checklistOf(handbook)) item.form!.build(handbook, answering(item.form!.questions))
    for (const item of checklistOf(handbook)) expect(standingOfItem(handbook, item), item.id).toBe('settled')
    await adoptable(handbook, 'the whole checklist')

    const spending = checklistOf(handbook).find(({ id }) => id === 'spending')!
    spending.form!.build(handbook, answering(spending.form!.questions, { small: '75' }))
    expect(questionsIn(handbook, spending.form!).find(({ id }) => id === 'small')?.value).toBe(75)
    expect(questionsIn(handbook, spending.form!).find(({ id }) => id === 'planned')?.value).toBe(1000)
  })

  it('does not call what was answered a change', () => {
    const before = emptyHandbook('Test')
    const after = { ...before, answers: { meetings: { often: 'monthly' } } }
    expect(changedFiles(treeOf(filesOf(before)), treeOf(filesOf(after)))).toEqual([])
  })
})

describe('something nobody has an example of', () => {
  const filled: Record<string, Given> = {
    request: { want: 'use the kitchen', first: [{ what: 'they have been shown how to use the oven' }] },
    job: { name: 'Opening up', when: 'Every Saturday at nine', steps: [{ what: 'Unlocks the gate' }, { what: 'reads the meter', who: 'the treasurer' }], wrong: 'Call the president' },
    rule: { name: 'Dogs', text: 'Dogs are welcome on a lead' },
  }

  it.each(named(BLANKS))('holds whatever is answered to each question: %s', async (id, blank) => {
    expect(unanswered(blank.questions, answering(blank.questions)).length).toBeGreaterThan(0)
    for (const question of blank.questions) {
      for (const value of variations(question)) {
        if (value === '' && question.kind === 'text' && question.needed) continue
        const handbook = emptyHandbook('Test')
        addBlank(handbook, blank, answering(blank.questions, { ...filled[id], [question.id]: value }))
        await adoptable(handbook, `${id}.${question.id} = ${JSON.stringify(value)}`, new Set(['chapter-unowned', 'organization-without-time-zone', 'policy-unused', 'belongs-in-bylaws']))
      }
    }
  }, 120_000)

  it('can be filled in again and again, and reads like something a person wrote', async () => {
    const handbook = emptyHandbook('Test')
    const [request, job, rule] = BLANKS
    expect(addBlank(handbook, request, answering(request.questions, filled.request))).toBe('procedures/asking-to-use-the-kitchen')
    expect(addBlank(handbook, request, answering(request.questions, filled.request))).toBe('procedures/asking-to-use-the-kitchen-2')
    expect(addBlank(handbook, job, answering(job.questions, filled.job))).toBe('procedures/opening-up')
    expect(addBlank(handbook, rule, answering(rule.questions, filled.rule))).toBe('policies/dogs')
    expect(handbook.policies['who-may-use-the-kitchen']).toMatchObject({ subject: 'A member', action: 'use the kitchen' })
    expect(handbook.procedures['opening-up'].steps.map(({ actor, action }) => `${actor} ${action}`)).toEqual([
      'Whoever is on duty unlocks the gate',
      'The treasurer reads the meter',
      'Whoever notices that something is wrong call the president',
    ])
    await adoptable(handbook, 'all of them', new Set(['chapter-unowned', 'organization-without-time-zone', 'policy-unused']))
  })
})

describe('a first draft', () => {
  const enough = { name: 'Maple Street Garden', purpose: 'To look after a shared garden' }

  it('needs only a name and a purpose, and settles the least a group has to', async () => {
    expect(unanswered(FIRST_QUESTIONS, answering(FIRST_QUESTIONS))).toEqual(['name', 'purpose'])
    const handbook = emptyHandbook()
    writeFirst(handbook, answering(FIRST_QUESTIONS, enough), 'America/New_York')
    expect(BASICS.filter((basic) => standingIn(handbook, basic) === 'settled').map(({ id }) => id)).toEqual([...FIRST_ITEMS])
    expect(handbook.organization).toMatchObject({ name: 'Maple Street Garden', timeZone: 'America/New_York' })
    expect(handbook.bylaws.changes).toMatchObject({ noticeDays: 14, votes: { numerator: 2, denominator: 3 } })
    // Nothing that was not asked: no hours, no age, no limit on terms. What the bylaws cannot do without, and Robert's Rules has no answer to, is asked.
    for (const id of ['meeting-notice', 'special', 'dues-set-by', 'vacancy', 'executive-meets', 'change-notice', 'change-votes']) {
      expect(FIRST_QUESTIONS.find((question) => question.id === id), id).toMatchObject({ more: true })
    }
    const { 'becoming-a-member': joining, 'member-in-good-standing': standing, 'who-may-serve': serving } = handbook.policies
    expect([joining, standing, serving].map((policy) => (policy.kind === 'permission' ? policy.requirements.map(({ id }) => id) : []))).toEqual([['welcomed'], ['dues'], ['good-standing', 'one-office']])
    await adoptable(handbook, 'a first draft')
  })

  it('holds whatever is answered', async () => {
    for (const question of FIRST_QUESTIONS) {
      for (const value of variations(question)) {
        const handbook = emptyHandbook()
        writeFirst(handbook, answering(FIRST_QUESTIONS, { ...enough, [question.id]: value || 'Test' }), 'Nowhere/At_all')
        expect(handbook.organization.timeZone).toBeUndefined()
        await adoptable(handbook, `${question.id} = ${JSON.stringify(value)}`)
      }
    }
  }, 120_000)

  it('is taken further by the rest of the checklist', async () => {
    const handbook = emptyHandbook()
    writeFirst(handbook, answering(FIRST_QUESTIONS, enough))
    for (const item of checklistOf(handbook)) if (standingOfItem(handbook, item) === 'open') item.form!.build(handbook, answering(item.form!.questions))
    const { report } = await check(handbook)
    expect(report.passed).toBe(true)
    await adoptable(handbook, 'a first draft, and the rest of the list')
  })
})
