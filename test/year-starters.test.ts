import { describe, expect, it } from 'vitest'
import { addCommittee } from '../lib/forms/outline.ts'
import { LEAD_APPROVES, lookedAfter } from '../lib/handbook/approval.ts'
import { buildBasic } from '../lib/handbook/basics.ts'
import { LEADING_BASIC } from '../lib/handbook/basics/board.ts'
import { touchedBy } from '../lib/handbook/changes.ts'
import { formFor, questionsIn } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf } from '../lib/handbook/folder.ts'
import { policyText } from '../lib/handbook/english.ts'
import { executiveMeetingOf, monthsMetBy, regularMeetingsOf } from '../lib/handbook/meeting-days.ts'
import { emptyHandbook, type Handbook, type Id, type Policy } from '../lib/handbook/model.ts'
import { homesOf } from '../lib/handbook/placement.ts'
import type { Question } from '../lib/handbook/questions.ts'
import { STARTERS, saidAs, type Starter } from '../lib/handbook/starters.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { businessOf } from '../lib/handbook/the-year.ts'
import { updatesIn } from '../lib/handbook/updates.ts'
import { adoptable, answering, type Given } from './helpers/answering.ts'

/** The questions that write a day, a season and the year, as somebody who never saw a rule answers them. */

const starter = (id: Id): Starter => STARTERS.find((each) => each.id === id)!
const asks = (handbook: Handbook, id: Id): Question[] => questionsIn(handbook, formFor(starter(id))!)
const valueOf = (handbook: Handbook, id: Id, question: Id): unknown => asks(handbook, id).find((each) => each.id === question)?.value
/** Its page, sent with everything as it is there but for what was changed. */
const answer = (handbook: Handbook, id: Id, given: Given = {}): Handbook => {
  const form = formFor(starter(id))!
  form.build(handbook, answering(asks(handbook, id), given))
  return handbook
}
const group = (given: Given = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Street Tenants', purpose: 'To look after our building', ...given }))
  addCommittee(handbook, 'Repairs Committee')
  return handbook
}
const wordsOf = (handbook: Handbook, id: Id): string => policyText(handbook.policies[id], handbook.organization)
const advice = (handbook: Handbook) => problemsIn(handbook).filter(({ code }) => code.startsWith('agenda'))
const REPAIRS = 'committee:repairs-committee'

describe('the regular meeting', () => {
  const ID = 'regular-meetings'
  /** As it was answered while its day was typed. */
  const typed = (day: string, season: string, rule?: (policy: Policy) => void): Handbook => {
    const handbook = answer(emptyHandbook('Test'), ID)
    handbook.answers![saidAs(starter(ID))] = { day, season, fallback: 'the following Sunday', quorum: '30', executive: '4', posted: 'yes' }
    const policy = handbook.policies['holding-the-regular-meeting']
    delete policy.terms
    delete policy.notes
    rule?.(policy)
    handbook.written!['policies/holding-the-regular-meeting.json'].of = 'before'
    return handbook
  }

  it('has a day and a season that a program can read, each said once', async () => {
    const handbook = answer(emptyHandbook('Test'), ID, { week: 'last', day: 'saturday', starts: '09:00', lasts: '90', 'first-month': 'april', 'last-month': 'november' })
    expect(regularMeetingsOf(handbook)).toEqual([{ who: 'members', policy: 'holding-the-regular-meeting', often: 'monthly', week: 'last', day: 'saturday', starts: '09:00', ends: '10:30', months: ['april', 'may', 'june', 'july', 'august', 'september', 'october', 'november'] }])
    await adoptable(handbook, 'a season')
    const all = answer(emptyHandbook('Test'), ID, { year: 'all' })
    expect(monthsMetBy(all, 'membership')).toHaveLength(12)
    // With no season, nothing asks whether it is in one.
    expect(JSON.stringify(all.policies['holding-the-regular-meeting'])).not.toContain('in-season')
    await adoptable(all, 'all year')
  })

  it('starts from the day the members meet on, where the documents name one already', () => {
    const handbook = group({ week: 'third', day: 'thursday', starts: '19:00', lasts: '120', year: 'some', 'first-month': 'may', 'last-month': 'september' })
    for (const [question, value] of Object.entries({ often: 'monthly', week: 'third', day: 'thursday', starts: '19:00', lasts: '120', year: 'some', 'first-month': 'may', 'last-month': 'september' })) expect(valueOf(handbook, ID, question), question).toBe(value)
  })

  it('reads a day and a season that somebody typed before they were picked', () => {
    for (const [day, season, read] of [
      ['the second Monday of the month', 'from March through October', { week: 'second', day: 'monday', year: 'some', 'first-month': 'march', 'last-month': 'october' }],
      ['On the last Saturday of each month', 'April – November', { week: 'last', day: 'saturday', year: 'some', 'first-month': 'april', 'last-month': 'november' }],
      ['first tuesday', '', { week: 'first', day: 'tuesday', year: 'all' }],
    ] as const) {
      const handbook = typed(day, season)
      const questions = asks(handbook, ID)
      for (const [id, value] of Object.entries(read)) expect(questions.find((question) => question.id === id), `${day}: ${id}`).toMatchObject({ value })
      // The time was never asked: nobody guesses it, and it is brought up as new. What could be read is not.
      expect(questions.filter(({ fresh }) => fresh).map(({ id }) => id)).toEqual(['starts', 'lasts'])
    }
  })

  it('asks again for what cannot be read, and offers nothing that would guess it', () => {
    const handbook = typed('two weeks after we were paid', 'while the weather holds')
    const fresh = asks(handbook, ID).filter((question) => question.fresh)
    expect(fresh.map(({ id }) => id)).toEqual(['often', 'year', 'first-month', 'last-month', 'week', 'day', 'starts', 'lasts'])
    const offered = updatesIn(handbook).find(({ by }) => by === `starter:${ID}`)
    expect(offered?.questions.length).toBeGreaterThan(0)
    expect(offered?.things).toEqual([])
  })
})

describe('the executive’s meetings', () => {
  const ID = 'leaders-meetings-and-committees'

  it('say no more than they did, for whoever answers no more', () => {
    const handbook = answer(group(), ID)
    expect(wordsOf(handbook, 'the-executives-meetings')).toContain('The executive meets every 2 months, and as needed out of season.')
    expect(handbook.policies['the-executives-meetings'].terms).toHaveLength(1)
    // Nobody who answered before is told of the two that are new.
    const said = handbook.answers![saidAs(starter(ID))]
    for (const id of ['year', 'same-day', 'week', 'day', 'starts', 'lasts', 'first-month', 'last-month']) delete said[id]
    expect(asks(handbook, ID).filter(({ fresh }) => fresh)).toEqual([])
  })

  it('are on a day of their own, and in a season, where that is answered', async () => {
    const handbook = answer(group(), ID, { 'same-day': 'yes', week: 'fourth', day: 'monday', starts: '19:00', lasts: '60', year: 'some', 'first-month': 'april', 'last-month': 'november' })
    expect(wordsOf(handbook, 'the-executives-meetings')).toContain('The executive meets every 2 months from April to November, on the fourth Monday, from 7 p.m. to 8 p.m., and as needed out of season.')
    expect(executiveMeetingOf(handbook)).toEqual({ who: 'executive', policy: 'the-executives-meetings', often: 'every-two-months', week: 'fourth', day: 'monday', starts: '19:00', ends: '20:00', months: ['april', 'june', 'august', 'october'] })
    expect(monthsMetBy(handbook, 'executive')).toEqual(['april', 'june', 'august', 'october'])
    await adoptable(handbook, 'a day of its own')
  })

  it('go by the rule of the group’s own, where there is one, and the steps carry out nothing it does not say', () => {
    const handbook = group()
    buildBasic(handbook, LEADING_BASIC, answering(LEADING_BASIC.questions, { 'same-day': 'yes' }))
    expect(Object.keys(handbook.policies)).toContain('when-the-executive-meets')
    answer(handbook, ID)
    expect(Object.keys(handbook.policies)).not.toContain('the-executives-meetings')
    expect(handbook.procedures['holding-an-executive-meeting'].carriesOut).toBeUndefined()
    expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])
  })
})

describe('when the executive committee meets', () => {
  const EXAMPLE = 'leaders-meetings-and-committees'
  const OWN = 'when-the-executive-meets'
  const onADay = (handbook: Handbook, given: Given = {}): Handbook => {
    buildBasic(handbook, LEADING_BASIC, answering(LEADING_BASIC.questions, { 'same-day': 'yes', ...given }))
    return handbook
  }
  const placeOf = (handbook: Handbook, policy: Id) => {
    const { place } = homesOf(handbook).get(policy)!
    return { place, chapter: handbook.pnp.chapters.find(({ policies }) => policies.includes(policy))?.title }
  }
  const placing = (handbook: Handbook) => problemsIn(handbook).filter(({ about, code }) => about.kind === 'policy' && [OWN, 'the-executives-meetings'].includes(about.id) && code.startsWith('belongs-in'))

  it.each([
    ['its item on the checklist', OWN, () => onADay(group())],
    ['its example', 'the-executives-meetings', () => answer(group(), EXAMPLE)],
  ])('is its own to adopt, as %s writes it, and the members’ in no part', (_, policy, write) => {
    const handbook = write()
    expect(placeOf(handbook, policy)).toEqual({ place: 'pnp', chapter: 'Officers' })
    expect([...folderOf(handbook).keys()].filter((file) => file.endsWith(`${policy}.rego`))).toEqual([`executive/officers/${policy}/${policy}.rego`])
    expect(placing(handbook)).toEqual([])
    // Another day is a change of its own documents alone, which it approves.
    const later = structuredClone(handbook)
    later.policies[policy].title = 'On another day'
    const touched = touchedBy(handbook, later)
    expect([touched.bylaws, [...lookedAfter(later, touched).keys()]]).toEqual([false, [LEAD_APPROVES]])
  })

  it('stays in the bylaws where those say it, and is written again there', () => {
    const handbook = onADay(group())
    const [article] = handbook.bylaws.articles.filter(({ sections }) => sections.some(({ policy }) => policy === 'acting-between-meetings'))
    for (const chapter of handbook.pnp.chapters) chapter.policies = chapter.policies.filter((id) => id !== OWN)
    article.sections.push({ id: OWN, title: 'When it meets', policy: OWN, covers: LEADING_BASIC.id })
    expect(placing(handbook)).toEqual([])
    expect(updatesIn(handbook).filter(({ by }) => by === `basic:${LEADING_BASIC.id}`)).toEqual([])
    onADay(handbook, { week: 'fourth', day: 'monday' })
    expect(placeOf(handbook, OWN).place).toBe('bylaws')
    expect(wordsOf(handbook, OWN)).toContain('on the fourth Monday')
    expect(handbook.pnp.chapters.flatMap(({ policies }) => policies)).not.toContain(OWN)
  })

  it('is in a chapter of its own, where the one it would go in is the members’ to adopt, or a committee’s', () => {
    for (const whose of [{ adoptedBy: 'membership' }, { owner: 'repairs-committee' }] as const) {
      for (const write of [onADay, (handbook: Handbook) => answer(handbook, EXAMPLE)]) {
        const handbook = group()
        handbook.pnp.chapters.push({ id: 'officers', title: 'Officers', procedures: [], policies: [], ...whose })
        write(handbook)
        const [policy] = Object.keys(handbook.policies).filter((id) => [OWN, 'the-executives-meetings'].includes(id))
        expect(placeOf(handbook, policy)).toEqual({ place: 'pnp', chapter: 'Executive Committee' })
        expect(handbook.pnp.chapters.find(({ id }) => id === 'officers')).toMatchObject({ policies: [], procedures: [], ...whose })
      }
    }
  })
})

describe('the year', () => {
  const ID = 'what-the-year-brings'
  const POLICY = 'the-year'
  const year = (handbook: Handbook) => Object.fromEntries((businessOf(handbook).get(POLICY) ?? []).map(({ id, ...line }) => [id, line]))

  it('starts from what the documents say: when the officers are elected, and the months the members meet in', async () => {
    const handbook = group({ month: 'october', year: 'some', 'first-month': 'march', 'last-month': 'october' })
    expect(Object.fromEntries(asks(handbook, ID).flatMap(({ id, kind, value }) => (kind === 'choice' ? [[id, value]] : [])))).toEqual({
      budget: 'october',
      money: 'january',
      nominations: 'september',
      election: 'october',
      reports: 'october',
      dues: 'march',
      insurance: 'december',
      // What stands first where the month picked has no meeting.
      'budget-then': 'earlier',
      'money-then': 'taken',
      'nominations-then': 'earlier',
      'election-then': 'earlier',
      'reports-then': 'later',
      'dues-then': 'later',
      'insurance-then': 'earlier',
    })
    answer(handbook, ID)
    expect(year(handbook)).toMatchObject({
      budget: { as: 'motion', body: 'membership', from: 'position:treasurer', motion: 'That the budget for the coming year be adopted as presented.', months: ['october'] },
      money: { as: 'report', body: 'membership', from: 'position:treasurer', months: ['april', 'july', 'october'] },
      'money-between': { routine: 'money', as: 'report', body: 'executive', for: 'membership', from: 'position:treasurer', months: ['january'] },
      nominations: { as: 'nominations', months: ['september'] },
      election: { as: 'election', months: ['october'] },
      insurance: { as: 'motion', body: 'executive', months: ['december'] },
    })
    expect(wordsOf(handbook, POLICY)).toContain('- The treasurer’s report: every year in April, July, and October, reported on at the members’ meeting, and in January to the executive committee\n')
    // Nothing is written down for a meeting that isn't held.
    expect(advice(handbook)).toEqual([])
    await adoptable(handbook, 'a year with a season')
  })

  it('goes by a fiscal year that is not the calendar’s', () => {
    const handbook = answer(group(), 'budget', { 'starts-in': 'july' })
    expect(valueOf(handbook, ID, 'budget')).toBe('june')
    expect(valueOf(handbook, ID, 'money')).toBe('july')
  })

  it('has each line kept, moved or left out, and stays as it was answered', async () => {
    const handbook = answer(group(), ID, { insurance: 'no', dues: 'no', budget: 'may' })
    expect(Object.keys(year(handbook)).sort()).toEqual(['budget', 'election', 'money', 'nominations', 'reports'])
    expect(valueOf(handbook, ID, 'budget')).toBe('may')
    expect(valueOf(handbook, ID, 'insurance')).toBe('no')
    await adoptable(handbook, 'a year of five')
    answer(handbook, ID, Object.fromEntries(['budget', 'money', 'nominations', 'election', 'reports'].map((id) => [id, 'no'])))
    expect(handbook.policies[POLICY]).toBeUndefined()
  })

  it('is before the board where it acts, and before the directors where they are all who vote', () => {
    const led = answer(group({ votes: 'elect' }), ID)
    expect(year(led)).toMatchObject({ insurance: { body: 'board' }, budget: { body: 'membership' } })
    expect(wordsOf(led, POLICY)).toContain('voted on at a meeting of the Board of Directors')
    const alone = answer(group({ votes: 'board' }), ID)
    expect(Object.values(year(alone)).every(({ body }) => body === 'membership')).toBe(true)
    expect(year(alone).dues).toBeUndefined()
    expect(wordsOf(alone, POLICY)).not.toMatch(/members|executive/)
  })

  it('takes whatever else comes round, sorted into the months', async () => {
    const handbook = answer(group(), ID, {
      ...Object.fromEntries(['money', 'nominations', 'election', 'reports', 'dues', 'insurance'].map((id) => [id, 'no'])),
      others: [
        { what: 'clearing the gutters', often: 'year', month: 'november', before: 'task', committee: 'the Repairs Committee' },
        { what: 'Checking the smoke alarms', often: 'half-year', month: 'october', before: 'committee', done: 'report', committee: 'Repairs Committee' },
        { what: 'the day out', often: 'year', month: 'june', before: 'membership', done: 'discussion', committee: 'Repairs Committee' },
      ],
    })
    expect(handbook.policies[POLICY].terms!.map(({ id }) => id)).toEqual(['checking-the-smoke-alarms', 'the-day-out', 'clearing-the-gutters', 'budget'])
    expect(year(handbook)).toMatchObject({
      'clearing-the-gutters': { as: 'task', body: 'membership', to: REPAIRS, months: ['november'] },
      'checking-the-smoke-alarms': { as: 'report', body: REPAIRS, months: ['april', 'october'] },
    })
    // Whatever else was sent of it, a committee is only of what is for one.
    expect(year(handbook)['the-day-out']).toEqual({ routine: 'the-day-out', title: 'The day out', as: 'discussion', body: 'membership', every: 1, unit: 'year', months: ['june'] })
    expect(wordsOf(handbook, POLICY)).toContain('- Clearing the gutters: every year in November, work for the Repairs Committee')
    expect(wordsOf(handbook, POLICY)).toContain('- The day out: every year in June, talked about at the members’ meeting\n')
    await adoptable(handbook, 'the rest of the year')
  })

  it('has to be told which committee’s meeting it is', () => {
    const { lacks } = starter(ID)
    const others = (row: Record<string, string>) => answering(starter(ID).questions!, { others: [{ what: 'The alarms', often: 'year', month: 'may', ...row }] })
    expect(lacks!(others({ before: 'committee', committee: '' }), group())).toEqual([{ question: 'others', row: 0, column: 'committee', why: 'committee' }])
    expect(lacks!(others({ before: 'committee', committee: 'Repairs Committee' }), group())).toEqual([])
    // Work can be sent to whichever committee the members pick.
    expect(lacks!(others({ before: 'task', committee: '' }), group())).toEqual([])
  })

  it('offers only the meetings that the organization has', () => {
    const meetings = (handbook: Handbook) => {
      const others = asks(handbook, ID).find(({ id }) => id === 'others')
      return others?.kind === 'rows' ? others.columns.find(({ id }) => id === 'before')!.options!.map(({ value }) => value) : []
    }
    expect(meetings(group())).toEqual(['membership', 'executive', 'committee', 'task'])
    expect(meetings(group({ votes: 'elect' }))).toEqual(['membership', 'board', 'committee', 'task'])
  })
})

describe('what comes round again', () => {
  const ID = 'what-comes-round'
  const POLICY = 'what-comes-round-again'

  it('is as it was, for whoever says no more than how often', () => {
    const handbook = answer(group(), ID, { work: [{ what: 'Renewing the insurance', often: 'year', how: '' }] })
    expect(handbook.policies[POLICY].terms).toEqual([{ id: 'renewing-the-insurance', label: 'Renewing the insurance', type: 'schedule', value: { every: 1, unit: 'year' }, by: 'the secretary' }])
    expect(businessOf(handbook).size).toBe(0)
  })

  it('comes before the meeting that was picked, from whoever sees that it is done', async () => {
    const handbook = answer(group(), ID, {
      work: [
        { what: 'Renewing the insurance', often: 'year', month: 'november', before: 'membership', done: 'motion', how: '' },
        { what: 'Checking the alarms', often: 'quarter', month: 'february', before: 'task', committee: 'Repairs Committee', how: '' },
        { what: 'Backing up the files', often: 'month', month: 'may', before: 'no', how: '' },
      ],
    })
    expect(businessOf(handbook).get(POLICY)).toEqual([
      { routine: 'renewing-the-insurance', id: 'renewing-the-insurance', title: 'Renewing the insurance', as: 'motion', body: 'membership', from: 'position:secretary', every: 1, unit: 'year', months: ['november'] },
      { routine: 'checking-the-alarms', id: 'checking-the-alarms', title: 'Checking the alarms', as: 'task', body: 'membership', to: REPAIRS, every: 1, unit: 'year', months: ['february', 'may', 'august', 'november'] },
    ])
    // A month is asked only of what is not every month.
    expect(handbook.policies[POLICY].terms!.at(-1)).toMatchObject({ value: { every: 1, unit: 'month' } })
    await adoptable(handbook, 'what comes round')
  })
})
