import { describe, expect, it } from 'vitest'
import { BASICS, buildBasic, standingIn } from '../lib/handbook/basics.ts'
import { addBlank, BLANKS } from '../lib/handbook/blanks.ts'
import { askedFor, checklistOf, formFor, questionsIn, standingOfItem } from '../lib/handbook/checklist.ts'
import { check } from '../lib/handbook/checks.ts'
import { changedFiles, filesOf, treeOf } from '../lib/handbook/files.ts'
import { FIRST_ITEMS, FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type PermissionPolicy, type Policy } from '../lib/handbook/model.ts'
import { unanswered, unitKey, type Answers, type Question } from '../lib/handbook/questions.ts'
import { changesSaidBy } from '../lib/handbook/amending.ts'
import { leftOut } from '../lib/handbook/readback.ts'
import { addStarter, buildStarter, isAdded, standardOf, STARTERS, type Starter } from '../lib/handbook/starters.ts'
import { updatesIn } from '../lib/handbook/updates.ts'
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
  // What becomes of something in a month without a meeting is asked of that month alone.
  const inView = questions.filter((question) => !question.more && !question.when && !(question.kind === 'choice' && question.unheld))
  expect(inView.length, what).toBeGreaterThan(0)
  expect(inView.length, what).toBeLessThanOrEqual(8)
  expect(new Set(questions.map(({ id }) => id)).size, what).toBe(questions.length)
  // A unit a number is answered in is kept beside it, under a name no other question has.
  const units = questions.flatMap((question) => (question.kind === 'number' && question.units ? [unitKey(question.id)] : []))
  expect(units.filter((key) => questions.some(({ id }) => id === key)), what).toEqual([])
  // What another's answer brings up is never in view without the other.
  for (const { when, more, id } of questions) if (when && !more) expect(questions.find(({ id }) => id === when.question)?.more, `${what}.${id}`).toBeUndefined()
}

describe('every list of questions', () => {
  it('has a few in view, and the rest out of the way', () => {
    for (const { id, questions } of [...BASICS, ...ASKED, ...BLANKS]) asksLittle(questions, id)
    asksLittle(FIRST_QUESTIONS, 'the first draft')
  })
})

/** What is advised of an example by what it is, and rightly: rules that others go by, or something every year that nobody said a month for. */
const allowedOf = ({ id, shares }: Starter) => new Set([...ALLOWED_ADVICE, ...(shares ? ['policy-unused'] : []), ...(id === 'what-the-year-brings' ? ['agenda-without-month'] : [])])

// Each compiles what it wrote, in a process of its own, so several can at once.
describe('an example, written from answers', () => {
  it.concurrent.each(named(ASKED))('is the example itself, as usually answered: %s', async (_, starter) => {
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

  it.concurrent.each(named(ASKED))('holds whatever is answered to each question: %s', async (_, starter) => {
    for (const question of starter.questions) {
      for (const value of variations(question)) {
        // Over what was answered before, as somebody who changes their mind does it.
        const what = `${starter.id}.${question.id} = ${JSON.stringify(value)}`
        await adoptable(built(starter, { [question.id]: value }, built(starter)), what, allowedOf(starter))
        // And on a fresh draft, where it writes its rules in the bylaws too, from this answer.
        await adoptable(built(starter, { [question.id]: value }), `${what}, fresh`, allowedOf(starter))
      }
      // A number counted in another unit, at its least and its most.
      for (const unit of question.kind === 'number' && question.units ? question.units.options.map(({ value }) => value) : []) {
        for (const value of variations(question)) {
          await adoptable(built(starter, { [question.id]: value, [unitKey(question.id)]: unit }, built(starter)), `${starter.id}.${question.id} = ${String(value)} ${unit}`, allowedOf(starter))
        }
      }
    }
  }, 120_000)

  it('takes out the steps for what is not on its list any more, and keeps any somebody has worked on', () => {
    const starter = ASKED.find(({ id }) => id === 'what-comes-round')!
    const work = (...what: string[]) => ({ work: what.map((each) => ({ what: each, often: 'year', how: '' })) })
    const handbook = built(starter, work('File the report', 'Renew the insurance', 'Wash the windows'))
    const { steps } = handbook.procedures['wash-the-windows']
    steps.push({ id: 'ladder', actor: 'Somebody else', action: 'holds the ladder', policies: [] })
    built(starter, work('File the report'), handbook)
    expect(Object.keys(handbook.procedures).sort()).toEqual(['file-the-report', 'wash-the-windows'])
    expect(handbook.pnp.chapters.flatMap(({ procedures }) => procedures)).not.toContain('renew-the-insurance')
    // Theirs now: it no longer says that it carries out something the policy does not have.
    expect(handbook.procedures['wash-the-windows']).toMatchObject({ steps: [{}, {}, { id: 'ladder' }] })
    expect(handbook.procedures['wash-the-windows'].carriesOut).toBeUndefined()
  })

  it('holds answers that only go together: trash every night, from any hour, beside recycling on any of them', async () => {
    const trash = ASKED.find((starter) => starter.id === 'water-and-trash')!
    const every = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    for (const recycling of ['saturday', 'tuesday']) {
      for (const after of ['0', '20']) await adoptable(built(trash, { nights: every, recycling, after }), `every night, recycling on ${recycling}, after ${after}`)
    }
  }, 60_000)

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
    // What kind of non-profit it is brings up what one of that kind comes to need.
    for (const item of checklistOf(handbook)) if (standingOfItem(handbook, item) === 'open') item.form!.build(handbook, answering(item.form!.questions))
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
    program: { name: 'Repair Café', about: 'Bring what is broken' },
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
    // How many directors there are is for one with a board, and what kind of non-profit it is for one that says.
    expect(BASICS.filter((basic) => standingIn(handbook, basic) === 'settled').map(({ id }) => id)).toEqual(FIRST_ITEMS.filter((id) => id !== 'directors' && id !== 'kind-of-organization'))
    expect(handbook.organization).toMatchObject({ name: 'Maple Street Garden', timeZone: 'America/New_York' })
    expect(handbook.bylaws.changes).toMatchObject({ noticeDays: 14, votes: { numerator: 2, denominator: 3 } })
    // Nothing that was not asked: no hours, no age, no limit on terms. What the bylaws cannot do without, and Robert's Rules has no answer to, is asked.
    for (const id of ['meeting-notice', 'special', 'dues-set-by', 'vacancy', 'executive-meets', 'change-notice', 'change-votes', 'change-at-meeting']) {
      expect(FIRST_QUESTIONS.find((question) => question.id === id), id).toMatchObject({ more: true })
    }
    const { 'becoming-a-member': joining, 'member-in-good-standing': standing, 'who-may-serve': serving } = handbook.policies
    expect([joining, standing, serving].map((policy) => (policy.kind === 'permission' ? policy.requirements.map(({ id }) => id) : []))).toEqual([['welcomed'], ['dues'], ['good-standing', 'one-office']])
    await adoptable(handbook, 'a first draft')
  })

  it('has the words of a change to the bylaws changed at the meeting only where that is what was answered', () => {
    const said = (given: Record<string, unknown> = {}) => {
      const handbook = emptyHandbook()
      writeFirst(handbook, answering(FIRST_QUESTIONS, { ...enough, ...given }))
      return handbook.bylaws.changes.atMeeting
    }
    expect(said()).toBe('as-sent')
    expect(said({ 'change-at-meeting': 'within' })).toBe('within')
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

describe('a template answered where the group has its own rule for the same thing', () => {
  it('writes over that rule in its place, keeps its words, and asks whether they still say what it does', async () => {
    const handbook = built(ASKED.find(({ id }) => id === 'who-belongs')!)
    // The group's own rule for who approves spending, read from words its members adopted.
    const theirs: Policy = {
      id: 'approving-a-purchase',
      title: 'Approving a purchase',
      topic: 'money',
      kind: 'choice',
      lead: 'A purchase is approved by',
      standard: 'finances.fairgarden.org/policies/spending-approval',
      facts: [{ id: 'routine', type: 'yes-no', label: 'it is a routine bill', negative: 'it is not' }],
      outcomes: [
        { id: 'treasurer', label: 'the treasurer' },
        { id: 'members', label: 'the members' },
      ],
      cases: [{ id: 'bills', condition: { match: 'all', tests: [{ fact: 'routine', is: true }] }, outcome: 'treasurer' }],
      otherwise: 'members',
      examples: [
        { id: 'water', title: 'The water bill', facts: { routine: true }, expect: { outcome: 'treasurer' } },
        { id: 'bench', title: 'A bench', facts: { routine: false }, expect: { outcome: 'members' } },
      ],
    }
    handbook.policies[theirs.id] = theirs
    handbook.bylaws.articles.push({ id: 'money', title: 'Money', sections: [{ id: 'purchases', title: 'Purchases', text: 'The treasurer pays the bills; the members approve anything else.', policy: theirs.id }] })

    const spending = ASKED.find(({ id }) => id === 'spending-money')!
    built(spending, { small: '75' }, handbook)
    const rule = handbook.policies['approving-a-purchase'] as ChoicePolicy
    // Theirs, written from the answers: its id, title and place, the template's rules.
    expect(rule.title).toBe('Approving a purchase')
    expect(rule.standard).toBe('finances.fairgarden.org/policies/spending-approval')
    expect(rule.cases.map(({ id }) => id)).not.toEqual(['bills'])
    expect(Object.hasOwn(handbook.policies, 'who-approves-spending')).toBe(false)
    expect(handbook.bylaws.articles.find(({ id }) => id === 'money')!.sections).toEqual([{ id: 'purchases', title: 'Purchases', text: 'The treasurer pays the bills; the members approve anything else.', policy: theirs.id }])
    // Every step that turned on the template's turns on theirs.
    const steps = Object.values(handbook.procedures).flatMap(({ steps }) => steps.flatMap(({ policies }) => policies.map(({ policy }) => policy)))
    expect(steps).toContain('approving-a-purchase')
    expect(steps).not.toContain('who-approves-spending')
    // The words are the members': whether they still say what it does is for the group to settle.
    expect(handbook.inconsistencies).toEqual([expect.objectContaining({ title: 'The words for “Approving a purchase”', policies: ['approving-a-purchase'] })])
    expect(handbook.inconsistencies![0].question).toContain('Section')
    await adoptable(handbook, 'taken over', new Set([...ALLOWED_ADVICE, 'belongs-in-pnp']))
    // The template is in the draft, and the rule's questions are its, to answer again.
    expect(isAdded(handbook, spending)).toBe(true)
    expect(askedFor(handbook, 'policies', 'approving-a-purchase')).toBe('checklist/spending')
    // Answered again, it is still theirs, and noted once.
    built(spending, { small: '90' }, handbook)
    expect(Object.hasOwn(handbook.policies, 'who-approves-spending')).toBe(false)
    expect(handbook.inconsistencies).toHaveLength(1)
  }, 60_000)
})

describe('a template’s questions, where the group has a rule of its own for the same thing', () => {
  it('start from the numbers its own rule has, until the group answers them', () => {
    const open = ASKED.find(({ id }) => id === 'open-to-the-public')!
    const form = formFor(open)!
    expect(questionsIn(emptyHandbook('Test'), form).find(({ id }) => id === 'hours')).toMatchObject({ value: 10 })
    // A garden's own rule for the standard, under its own name: twenty hours a week.
    const handbook = built(ASKED.find(({ id }) => id === 'who-belongs')!)
    const ours = structuredClone(built(open).policies['keeping-the-garden-open']) as PermissionPolicy
    ours.id = 'our-open-hours'
    ours.standard = 'operations.fairgarden.org/policies/public-hours'
    ours.requirements = ours.requirements.map((requirement) => (requirement.id === 'hours' ? { ...requirement, condition: { match: 'all', tests: [{ fact: 'weekly-open-hours', compare: 'at-least', to: { number: 20 } }] } } : requirement))
    handbook.policies[ours.id] = ours
    expect(questionsIn(handbook, form).find(({ id }) => id === 'hours')).toMatchObject({ value: 20 })
    // What the group answered is what it answered.
    built(open, { hours: '12' }, handbook)
    expect(questionsIn(handbook, form).find(({ id }) => id === 'hours')).toMatchObject({ value: 12 })
  })
})

describe('what may be planted', () => {
  it('can limit some plants of their own, where they grow, beside or instead of one for every plant', async () => {
    const growing = ASKED.find(({ id }) => id === 'growing-on-a-plot')!
    // As a garden has it: no limit for every plant, sunflowers in individual plots no taller than 5 feet, nothing invasive in a raised bed, only annuals.
    const handbook = built(growing, { plant: '0', limits: [{ plant: 'Sunflowers in individual plots', feet: '5' }], invasive: 'raised', annuals: 'yes' })
    const rule = handbook.policies['what-may-be-planted'] as PermissionPolicy
    expect(rule.requirements.map(({ id }) => id)).toEqual(['not-invasive', 'height-sunflowers-in-individual-plots', 'annuals', 'shared-beds'])
    expect(rule.facts.find(({ id }) => id === 'plant-kind')).toMatchObject({ type: 'choice', choices: [{ id: 'sunflowers-in-individual-plots', label: 'sunflowers in individual plots' }, { id: 'something-else', label: 'anything else' }] })
    await adoptable(handbook, 'per-plant limits')
    // And beside a limit for everything else, which a plant with its own is let off.
    const both = built(growing, { plant: '4', limits: [{ plant: 'Sunflowers', feet: '8' }, { plant: 'Corn', feet: '6' }] })
    const height = (both.policies['what-may-be-planted'] as PermissionPolicy).requirements.find(({ id }) => id === 'height')!
    expect(height.unless).toEqual({ match: 'all', tests: [{ fact: 'plant-kind', among: ['sunflowers', 'corn'] }] })
    await adoptable(both, 'a limit for everything else, and two of their own')
  }, 60_000)
})

describe('a template answered over a rule that goes by more than it asks', () => {
  it('starts its switches where the group’s rule is, and says what it would still leave out', () => {
    const grounds = ASKED.find(({ id }) => id === 'the-grounds')!
    const form = formFor(grounds)!
    const handbook = built(ASKED.find(({ id }) => id === 'who-belongs')!)
    // A group's own rule for the space: no smoking, and no fireworks, which no question asks about.
    const ours = structuredClone(built(grounds, { smoking: 'yes' }).policies['what-the-space-allows']) as PermissionPolicy
    ours.id = 'our-grounds'
    ours.standard = 'operations.fairgarden.org/policies/space-use'
    ours.facts = [...ours.facts, { id: 'fireworks', type: 'yes-no', label: 'it sets off fireworks', negative: 'it does not' }]
    ours.requirements = [...ours.requirements, { id: 'no-fireworks', condition: { match: 'all', tests: [{ fact: 'fireworks', is: false }] } }]
    handbook.policies[ours.id] = ours
    const asked = questionsIn(handbook, form)
    expect(asked.find(({ id }) => id === 'smoking')).toMatchObject({ value: 'yes' })
    expect(leftOut(handbook, asked, form.build)).toEqual([{ policy: 'our-grounds', title: ours.title, facts: ['it sets off fireworks'] }])
    // Answered without the smoking rule, that would be left out too.
    expect(leftOut(handbook, asked.map((question): Question => (question.id === 'smoking' && question.kind === 'choice' ? { ...question, value: 'no' } : question)), form.build)[0].facts).toEqual(['it is smoking or vaping', 'it sets off fireworks'])
  })
})

describe('a template over a rule of the group’s own, as the reviews found', () => {
  /** A group's own rule for who approves spending, read from words its members adopted. */
  const withTheirs = (): Handbook => {
    const handbook = built(ASKED.find(({ id }) => id === 'who-belongs')!)
    handbook.policies['approving-a-purchase'] = {
      id: 'approving-a-purchase',
      title: 'Approving a purchase',
      topic: 'money',
      kind: 'choice',
      lead: 'A purchase is approved by',
      standard: 'finances.fairgarden.org/policies/spending-approval',
      facts: [{ id: 'routine', type: 'yes-no', label: 'it is a routine bill', negative: 'it is not' }],
      outcomes: [
        { id: 'treasurer', label: 'the treasurer' },
        { id: 'members', label: 'the members' },
      ],
      cases: [{ id: 'bills', condition: { match: 'all', tests: [{ fact: 'routine', is: true }] }, outcome: 'treasurer' }],
      otherwise: 'members',
      examples: [
        { id: 'water', title: 'The water bill', facts: { routine: true }, expect: { outcome: 'treasurer' } },
        { id: 'bench', title: 'A bench', facts: { routine: false }, expect: { outcome: 'members' } },
      ],
    }
    handbook.bylaws.articles.push({ id: 'money', title: 'Money', sections: [{ id: 'purchases', title: 'Purchases', text: 'The treasurer pays the bills; the members approve anything else.', policy: 'approving-a-purchase' }] })
    return handbook
  }

  it('never writes over it with a rule it only shares, or takes up as it is', () => {
    const handbook = withTheirs()
    const before = structuredClone(handbook.policies['approving-a-purchase'])
    built(ASKED.find(({ id }) => id === 'paying-members-back')!, {}, handbook)
    addStarter(handbook, 'spending-money')
    expect(handbook.policies['approving-a-purchase']).toEqual(before)
    expect(Object.hasOwn(handbook.policies, 'who-approves-spending')).toBe(false)
    const steps = Object.values(handbook.procedures).flatMap(({ steps }) => steps.flatMap(({ policies }) => policies.map(({ policy }) => policy)))
    expect(steps).toContain('approving-a-purchase')
    expect(steps).not.toContain('who-approves-spending')
  })

  it('offers no update that would put its own rule beside theirs again', () => {
    const handbook = withTheirs()
    built(ASKED.find(({ id }) => id === 'spending-money')!, { small: '75' }, handbook)
    // As if it had been written by an older release of the template.
    handbook.written = Object.fromEntries(Object.entries(handbook.written ?? {}).map(([path, written]) => [path, { ...written, of: 'an-older-release' }]))
    const offered = updatesIn(handbook, new Set()).flatMap(({ things }) => things.map(({ path }) => path))
    expect(offered).not.toContain('policies/who-approves-spending.json')
  })

  it('written from a bylaws question set, goes in their rule’s place, with their words', async () => {
    const handbook = withTheirs()
    // Their own rule for joining, read from their words.
    const joining = structuredClone(handbook.policies['becoming-a-member'])
    delete handbook.policies['becoming-a-member']
    for (const article of handbook.bylaws.articles) article.sections = article.sections.filter(({ policy }) => policy !== 'becoming-a-member')
    handbook.policies['becoming-a-participant'] = { ...joining, id: 'becoming-a-participant', title: 'Becoming a participant', standard: 'membership.fairgarden.org/policies/joining' }
    handbook.bylaws.articles.push({ id: 'joining', title: 'Joining', sections: [{ id: 'joining', title: 'Joining', text: 'Anyone who volunteers may apply.', policy: 'becoming-a-participant' }] })
    const basic = BASICS.find(({ id }) => id === 'who-belongs')!
    buildBasic(handbook, basic, answering(basic.questions, { first: ['application'], hours: '0', age: '0' }))
    expect(Object.hasOwn(handbook.policies, 'becoming-a-member')).toBe(false)
    expect((handbook.policies['becoming-a-participant'] as PermissionPolicy).requirements.map(({ id }) => id)).toContain('application')
    expect(handbook.bylaws.articles.find(({ id }) => id === 'joining')!.sections).toEqual([{ id: 'joining', title: 'Joining', text: 'Anyone who volunteers may apply.', policy: 'becoming-a-participant' }])
    expect(handbook.inconsistencies?.map(({ policies }) => policies)).toContainEqual(['becoming-a-participant'])
  })

  it('takes out what an answer no longer writes', () => {
    const committees = ASKED.find(({ id }) => id === 'committee-membership')!
    const handbook = built(committees, { everyone: 'yes' })
    expect(Object.hasOwn(handbook.policies, 'serving-on-a-committee')).toBe(true)
    built(committees, { everyone: 'no' }, handbook)
    expect(Object.hasOwn(handbook.policies, 'serving-on-a-committee')).toBe(false)
    expect(handbook.bylaws.articles.flatMap(({ sections }) => sections).some(({ policy }) => policy === 'serving-on-a-committee')).toBe(false)
  })
})

describe('a template’s questions, read back from a group’s own rule, as the second reviews found', () => {
  const asked = (id: string) => ASKED.find((starter) => starter.id === id)!
  /** A group whose own rules, under names of their own, say what the template says as answered so. */
  const theirs = (starter: Starter, given: Given, ids: readonly string[], change: (policy: Policy) => Policy = (policy) => policy): Handbook => {
    const handbook = built(asked('who-belongs'))
    const written = built(starter, given).policies
    for (const id of ids) handbook.policies[`our-${id}`] = change({ ...structuredClone(written[id]), id: `our-${id}`, standard: standardOf(written[id]) })
    return handbook
  }
  const valueOf = (handbook: Handbook, starter: Starter, id: string) => questionsIn(handbook, formFor(starter)!).find((question) => question.id === id)

  it('reads a share in the unit it is a whole number in, and a limit their rule has not, as none', () => {
    const regular = asked('regular-meetings')
    const handbook = theirs(regular, { quorum: '2', [unitKey('quorum')]: 'thirds', executive: '0' }, ['a-quorum'])
    expect(valueOf(handbook, regular, 'quorum')).toMatchObject({ value: 2, units: { value: 'thirds' } })
    expect(valueOf(handbook, regular, 'executive')).toMatchObject({ value: 0 })
    // Half the members, a whole percentage.
    expect(valueOf(theirs(regular, { quorum: '50' }, ['a-quorum']), regular, 'quorum')).toMatchObject({ value: 50, units: { value: 'percent' } })
  })

  it('reads a trial counted in weeks, with a volunteer’s shorter one beside it', () => {
    const trial = asked('joining-on-trial')
    const handbook = theirs(trial, { months: '6', [unitKey('months')]: 'weeks', 'volunteer-trial': '3', hours: '0' }, ['finishing-a-trial'])
    expect(valueOf(handbook, trial, 'months')).toMatchObject({ value: 6, units: { value: 'weeks' } })
    expect(valueOf(handbook, trial, 'volunteer-trial')).toMatchObject({ value: 3, units: { value: 'weeks' } })
    expect(valueOf(handbook, trial, 'hours')).toMatchObject({ value: 0 })
  })

  it('reads a number the usual answer leaves out, from the least that writes it', () => {
    const open = asked('open-to-the-public')
    expect(valueOf(theirs(open, { posted: '6' }, ['keeping-the-garden-open']), open, 'posted')).toMatchObject({ value: 6 })
  })

  it('reads a limit drawn from the other side of the same line', () => {
    const executive = asked('executive-body')
    // An officer in good standing comes to at least 60% of the meetings: the template’s asks one who comes to less to step down.
    const handbook = theirs(executive, { attendance: '60' }, ['asking-an-officer-to-step-down'], (policy) => JSON.parse(JSON.stringify(policy).replace('"less-than"', '"at-least"')))
    expect(valueOf(handbook, executive, 'attendance')).toMatchObject({ value: 60 })
  })

  it('tells who decides by the words for the same fact', () => {
    const events = asked('events')
    expect(valueOf(theirs(events, { 'endorsed-by': 'executive' }, ['holding-an-event']), events, 'endorsed-by')).toMatchObject({ value: 'executive' })
    expect(valueOf(theirs(events, { 'endorsed-by': 'members' }, ['holding-an-event']), events, 'endorsed-by')).toMatchObject({ value: 'members' })
  })

  it('never reads a limit for one plant as one for every plant', () => {
    const growing = asked('growing-on-a-plot')
    const handbook = theirs(growing, { plant: '0', limits: [{ plant: 'Sunflowers', feet: '8 ft' }] }, ['what-may-be-planted'])
    expect((handbook.policies['our-what-may-be-planted'] as PermissionPolicy).requirements.map(({ id }) => id)).toContain('height-sunflowers')
    expect(valueOf(handbook, growing, 'plant')?.value).not.toBe(8)
  })

  it('reads part of an hour where a question takes one, and never where it does not', () => {
    const basic = BASICS.find(({ id }) => id === 'who-belongs')!
    const form = { questions: basic.questions, saidAs: basic.id, build: (handbook: Handbook, answers: Answers) => buildBasic(handbook, basic, answers) }
    const handbook = emptyHandbook('Test')
    buildBasic(handbook, basic, answering(basic.questions, { hours: '1.5' }))
    expect((handbook.policies['becoming-a-member'] as PermissionPolicy).requirements.find(({ id }) => id === 'volunteered')?.condition).toEqual({ match: 'all', tests: [{ fact: 'applicant-hours', compare: 'at-least', to: { number: 1.5 } }] })
    const ours = structuredClone(handbook.policies['becoming-a-member'])
    const group = built(asked('open-to-the-public'))
    group.policies['our-joining'] = { ...ours, id: 'our-joining', standard: standardOf(ours) }
    expect(questionsIn(group, form).find(({ id }) => id === 'hours')).toMatchObject({ value: 1.5 })
    // Open hours a week are whole: a rule with ten and a half is not read back.
    const open = asked('open-to-the-public')
    const half = theirs(open, {}, ['keeping-the-garden-open'], (policy) => JSON.parse(JSON.stringify(policy).replace('"number":10}', '"number":10.5}')))
    expect(valueOf(half, open, 'hours')).toMatchObject({ value: 10 })
  })
})

describe('rules a template could not say before, as the gardens have them', () => {
  const asked = (id: string) => ASKED.find((starter) => starter.id === id)!
  const ruleOf = (handbook: Handbook, id: string) => handbook.policies[id] as PermissionPolicy
  const choiceOf = (handbook: Handbook, id: string) => handbook.policies[id] as ChoicePolicy

  it('climbs a ladder of the group’s own, with something serious starting further up, and something unsafe met at once', async () => {
    const steps = ['A verbal reminder', 'A first written notice', 'A final written notice', 'A suspension of privileges', 'Revocation for the season', 'Permanent revocation'].map((step) => ({ step }))
    const handbook = built(asked('steps-of-discipline'), { ladder: 'own', steps, 'serious-from': '4', 'at-once': 'Immediate suspension, or revocation for the season' })
    const next = choiceOf(handbook, 'the-next-step')
    expect(next.outcomes.map(({ label }) => label)).toEqual(['a verbal reminder', 'a first written notice', 'a final written notice', 'a suspension of privileges', 'revocation for the season', 'permanent revocation', 'immediate suspension, or revocation for the season'])
    expect(next.cases.map(({ id }) => id).slice(0, 3)).toEqual(['unsafe', 'serious', 'first'])
    expect(next.otherwise).toBe('permanent-revocation')
    expect(choiceOf(handbook, 'how-serious-it-is').outcomes[1].label).toBe('one that starts at a suspension of privileges')
    await adoptable(handbook, 'a ladder of its own')
    // Without a step for something serious, or anything met at once, how serious it is decides nothing, and is not asked.
    const plain = built(asked('steps-of-discipline'), { ladder: 'own', steps: steps.slice(0, 3), 'serious-from': '1' })
    expect(choiceOf(plain, 'the-next-step').facts.map(({ id }) => id)).toEqual(['last-step'])
    await adoptable(plain, 'a ladder of three')
  }, 60_000)

  it('closes at an hour for everyone but members, with no quiet hour and no later weekend', async () => {
    const handbook = built(asked('closing-time'), { quiet: '0', closed: '21', later: '0', opens: '0', 'members-stay': 'yes' })
    const rule = ruleOf(handbook, 'using-the-space-at-a-time')
    expect(rule.requirements).toEqual([expect.objectContaining({ id: 'closed', condition: { match: 'all', tests: [{ fact: 'hour', compare: 'less-than', to: { number: 21 } }] }, unless: { match: 'all', tests: [{ fact: 'is-member', is: true }] } })])
    await adoptable(handbook, 'closing for all but members')
  }, 60_000)

  it('lists who decides what, and who decides anything else', async () => {
    const handbook = built(asked('executive-body'), { decides: 'lists', 'members-decide': 'Amending the bylaws\nApproving a new outside partnership', 'executive-decides': 'Assigning garden plots', 'anything-else': 'asks', vacancy: 'empty' })
    const who = choiceOf(handbook, 'who-decides-what')
    expect(who.facts[0]).toMatchObject({ id: 'decision-kind', choices: [{ id: 'amending-the-bylaws' }, { id: 'approving-a-new-outside-partnership' }, { id: 'assigning-garden-plots' }, { id: 'other' }] })
    expect(who.otherwise).toBe('asks')
    expect(ruleOf(handbook, 'electing-to-a-vacancy').facts.map(({ id }) => id)).toEqual(['office-empty', 'elected-at-next-meeting'])
    await adoptable(handbook, 'who decides what, in lists')
  }, 60_000)

  it('says what keeps an officer in good standing apart from when one may be asked to step down', async () => {
    const standing = built(asked('executive-body'), { absence: 'standing', attendance: '75', absences: '3' })
    const rule = ruleOf(standing, 'an-officer-in-good-standing')
    expect(rule.requirements.map(({ id }) => id)).toEqual(['attended', 'not-away'])
    expect(Object.hasOwn(standing.policies, 'asking-an-officer-to-step-down')).toBe(false)
    await adoptable(standing, 'an officer in good standing')
    // A group's own rule for good standing is never written over with the opposite.
    const theirs = built(asked('who-belongs'))
    theirs.policies['our-officers'] = { ...structuredClone(rule), id: 'our-officers', title: 'Our officers', standard: standardOf(rule) }
    expect(questionsIn(theirs, formFor(asked('executive-body'))!).find(({ id }) => id === 'absence')).toMatchObject({ value: 'standing' })
  }, 60_000)

  it('has only the kinds of member a group has, called what it calls them', async () => {
    const handbook = built(asked('kinds-of-member'), { reduced: 'no', tiers: [], 'full-name': 'A garden member', 'friend-name': 'A volunteer' })
    expect(choiceOf(handbook, 'the-kinds-of-member').outcomes).toEqual([
      { id: 'full', label: 'a garden member' },
      { id: 'friend', label: 'a volunteer' },
      { id: 'visitor', label: 'a visitor' },
    ])
    await adoptable(handbook, 'members and volunteers')
  }, 60_000)

  it('calls a special meeting through the officers alone, with no set notice', async () => {
    const handbook = built(asked('special-meetings'), { share: '0', notice: '0', 'through-an-officer': 'yes' })
    expect(ruleOf(handbook, 'calling-a-special-meeting').requirements.map(({ id }) => id)).toEqual(['asked', 'called'])
    expect(ruleOf(handbook, 'calling-a-special-meeting').facts.map(({ id }) => id)).toEqual(['officer-calling', 'officers-agree'])
    await adoptable(handbook, 'the officers alone')
  }, 60_000)

  it('rejoins after the season with every requirement met, or by a vote, whatever they were removed for', async () => {
    const handbook = built(asked('when-membership-is-at-risk'), { rejoin: 'either', requirements: 'yes', allows: 'no' })
    expect(ruleOf(handbook, 'rejoining-after-removal').requirements.map(({ id, unless }) => [id, unless])).toEqual([
      ['back', undefined],
      ['requirements', { match: 'all', tests: [{ fact: 'members-voted', is: true }] }],
    ])
    await adoptable(handbook, 'rejoining with every requirement')
  }, 60_000)

  it('asks approval of a change, and keeps open hours whatever the season or the weather', async () => {
    const proposals = built(asked('activity-proposals'), { changes: 'approved' })
    expect(ruleOf(proposals, 'changing-an-approved-proposal').facts.map(({ id }) => id)).toEqual(['executive-told', 'change-approved'])
    await adoptable(proposals, 'a change approved again')
    const open = built(asked('open-to-the-public'), { hours: '20', posted: '10', excepted: [] })
    expect(ruleOf(open, 'keeping-the-garden-open').requirements.every(({ unless }) => unless === undefined)).toBe(true)
    await adoptable(open, 'open in any weather')
  }, 60_000)

  it('counts good standing by the meetings someone came to, and a change to the bylaws by the members present', async () => {
    const handbook = emptyHandbook('Test')
    const standing = BASICS.find(({ id }) => id === 'good-standing')!
    buildBasic(handbook, standing, answering(standing.questions, { attendance: 'present', meetings: '3' }))
    expect(ruleOf(handbook, 'member-in-good-standing').facts.find(({ id }) => id === 'meetings-attended')?.label).toBe('the number of meetings they came to')
    const changing = BASICS.find(({ id }) => id === 'changing-the-bylaws')!
    buildBasic(handbook, changing, answering(changing.questions, { votes: 'majority', of: 'present', notice: '14' }))
    expect(handbook.bylaws.changes.votes).toEqual({ numerator: 1, denominator: 2, atLeast: false, of: 'present' })
    expect(ruleOf(handbook, 'changing-the-bylaws').requirements.find(({ id }) => id === 'votes')?.condition.tests[0]).toMatchObject({ to: { share: { of: 'members-taking-part' } } })
    expect(changesSaidBy(handbook.policies['changing-the-bylaws'])).toEqual(handbook.bylaws.changes)
  })
})

describe('a template’s questions, read back from rules shaped otherwise than its own', () => {
  const asked = (id: string) => ASKED.find((starter) => starter.id === id)!
  const valueOf = (handbook: Handbook, starter: Starter, id: string) => questionsIn(handbook, formFor(starter)!).find((question) => question.id === id)?.value

  it('reads a closing hour for all but members, with no quiet hour, no later weekend and no hour to open by', () => {
    const closing = asked('closing-time')
    const handbook = built(asked('who-belongs'))
    handbook.policies['our-hours'] = {
      id: 'our-hours',
      title: 'Our hours',
      topic: 'spaces',
      kind: 'permission',
      standard: 'operations.fairgarden.org/policies/hours-of-use',
      subject: 'Someone',
      action: 'be in the garden at that hour',
      facts: [{ id: 'is-member', type: 'yes-no', label: 'they are a garden member', negative: 'they are not' }, { id: 'hour', type: 'number', label: 'the hour, on a 24-hour clock' }],
      requirements: [{ id: 'closing', condition: { match: 'any', tests: [{ fact: 'is-member', is: true }, { fact: 'hour', compare: 'less-than', to: { number: 21 } }] } }],
      examples: [],
    } as Policy
    expect(['quiet', 'closed', 'later', 'opens', 'members-stay', 'members-only'].map((id) => valueOf(handbook, closing, id))).toEqual([0, 21, 0, 0, 'yes', 'no'])
  })

  it('reads limits on spending cut the other way round: over so much to the members, and anything less to the executive', () => {
    const spending = asked('spending-money')
    const handbook = built(asked('who-belongs'))
    handbook.policies['our-purchases'] = {
      id: 'our-purchases',
      title: 'Approving a purchase',
      topic: 'money',
      kind: 'choice',
      standard: 'finances.fairgarden.org/policies/spending-approval',
      lead: 'A purchase is approved by',
      facts: [{ id: 'expense-cost', type: 'money', label: 'its cost' }],
      outcomes: [
        { id: 'members', label: 'the members', authority: 'membership' },
        { id: 'officers', label: 'the leadership', authority: 'executive' },
      ],
      cases: [{ id: 'large', condition: { match: 'all', tests: [{ fact: 'expense-cost', compare: 'more-than', to: { number: 60 } }] }, outcome: 'members' }],
      otherwise: 'officers',
      examples: [],
    } as Policy
    expect(['small', 'planned', 'unplanned'].map((id) => valueOf(handbook, spending, id))).toEqual([0, 60, 'executive'])
  })
})

describe('a template answered again, over what it keeps in the bylaws', () => {
  const kinds = ASKED.find(({ id }) => id === 'kinds-of-member')!

  it('writes its own again from the new answers', () => {
    const handbook = built(kinds)
    built(kinds, { reduced: 'no', friends: 'no' }, handbook)
    expect((handbook.policies['the-kinds-of-member'] as ChoicePolicy).outcomes.map(({ id }) => id)).toEqual(['full', 'new', 'trial', 'visitor'])
    expect(Object.hasOwn(handbook.policies, 'becoming-a-friend')).toBe(false)
  })

  it('writes over a rule of the group’s own of the same name in its place, called what it was, with their words to look over', async () => {
    const handbook = built(ASKED.find(({ id }) => id === 'who-belongs')!)
    const theirs = structuredClone(built(kinds).policies['the-kinds-of-member']) as ChoicePolicy
    handbook.policies['the-kinds-of-member'] = { ...theirs, title: 'Members and volunteers', purpose: 'Members take on the garden; volunteers help.' }
    handbook.bylaws.articles.push({ id: 'garden-membership', title: 'Garden membership', sections: [{ id: 'kinds', title: 'Kinds', text: 'There are garden members and volunteers.', policy: 'the-kinds-of-member' }] })
    built(kinds, { reduced: 'no', tiers: [], 'full-name': 'a garden member', 'friend-name': 'a volunteer' }, handbook)
    const rule = handbook.policies['the-kinds-of-member'] as ChoicePolicy
    expect([rule.title, rule.purpose]).toEqual(['Members and volunteers', 'Members take on the garden; volunteers help.'])
    expect(rule.outcomes.map(({ id }) => id)).toEqual(['full', 'friend', 'visitor'])
    expect(handbook.bylaws.articles.find(({ id }) => id === 'garden-membership')!.sections[0].text).toBe('There are garden members and volunteers.')
    expect(handbook.inconsistencies?.map(({ policies }) => policies)).toContainEqual(['the-kinds-of-member'])
  })
})
