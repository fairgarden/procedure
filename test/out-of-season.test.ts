import { describe, expect, it } from 'vitest'
import { addCommittee } from '../lib/forms/outline.ts'
import { meetsIn } from '../lib/handbook/between-meetings.ts'
import { boardName } from '../lib/handbook/bodies.ts'
import { formFor, questionsIn } from '../lib/handbook/checklist.ts'
import { byName, settledIn, unheldIn, type Coming, type Meets, type WayOut } from '../lib/handbook/coming-up.ts'
import { canonical, filesOf } from '../lib/handbook/files.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf, handbookFromFolder } from '../lib/handbook/folder.ts'
import { fillIn, policyText } from '../lib/handbook/english.ts'
import { routine } from '../lib/handbook/library/terms.ts'
import { emptyHandbook, Handbook as HandbookSchema, MONTHS, type Handbook, type Id, type Month, type StatementPolicy } from '../lib/handbook/model.ts'
import type { Question } from '../lib/handbook/questions.ts'
import { STARTERS } from '../lib/handbook/starters.ts'
import { settingsSaid } from '../lib/handbook/settings-said.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { businessOf, yearByMonth } from '../lib/handbook/the-year.ts'
import { adoptable, answering, type Given } from './helpers/answering.ts'
import { asker } from './helpers/asking.ts'
import { findingsIn } from './helpers/comparing.ts'

/** What becomes of something in a month without a meeting for it: see `coming-up.ts`, `between-meetings.ts` and the starter of the year. */

const SEASON: Month[] = ['march', 'april', 'may', 'june', 'july', 'august', 'september', 'october']
const EXECUTIVE = { body: 'executive', who: 'The executive committee', many: false } as const
const members = (more: Partial<Meets> = {}): Meets => ({ who: 'The members', many: true, months: SEASON, acting: [EXECUTIVE], ...more })
const coming = (month: string, more: Partial<Coming> = {}): Coming => ({ often: 'year', month, done: 'report', meets: members(), ...more })
const ways = (of: Coming) => unheldIn(of)?.ways.map(({ label }) => label)

describe('a month without a meeting', () => {
  it('is asked about by its name, with who takes it, when it waits for, and when it would be before that', () => {
    expect(unheldIn(coming('january'))).toEqual({
      says: 'The members don’t meet in January.',
      months: ['january'],
      ways: [
        { value: 'taken', label: 'The executive committee takes it, in January' },
        { value: 'later', label: 'It waits, and comes up in March' },
        { value: 'earlier', label: 'It comes up earlier, in October' },
      ],
    })
    expect(unheldIn(coming('march'))).toBeUndefined()
    // Every three months is asked once, for those without a meeting.
    expect(unheldIn(coming('february', { often: 'quarter' }))).toMatchObject({ says: 'The members don’t meet in February or November.', months: ['february', 'november'] })
    expect(ways(coming('february', { often: 'quarter' }))).toEqual(['The executive committee takes it, in February and November', 'It waits, and comes up in March', 'It comes up earlier, in October'])
    // Nobody says when they meet; or they do in every month; or it is in none in particular.
    expect(unheldIn(coming('january', { meets: undefined }))).toBeUndefined()
    expect(unheldIn(coming('any'))).toBeUndefined()
    expect(unheldIn(coming('january', { often: 'month' }))).toBeUndefined()
  })

  it('goes over the winter as it does over the summer', () => {
    const winter = members({ months: ['january', 'february', 'november', 'december'] })
    expect(ways(coming('june', { meets: winter }))).toEqual(['The executive committee takes it, in June', 'It waits, and comes up in November', 'It comes up earlier, in February'])
    expect(settledIn(coming('march', { often: 'quarter', meets: winter }), 'later')).toEqual({ months: ['november', 'december'] })
  })

  it('is never the executive committee’s for an election, for nominations, or for what the documents leave to the members', () => {
    for (const done of ['election', 'nominations']) expect(unheldIn(coming('january', { done }))?.ways.map(({ value }) => value)).toEqual(['later', 'earlier'])
    expect(unheldIn(coming('january', { done: 'motion', theirs: true }))?.ways.map(({ value }) => value)).toEqual(['later', 'earlier'])
    // Any other motion can be, as far as the documents let it.
    expect(unheldIn(coming('january', { done: 'motion' }))?.ways[0]).toEqual({ value: 'taken', label: 'The executive committee takes it, in January', note: 'It can only decide what your documents let it.' })
  })

  it('is nobody’s to take where nobody acts for them, or doesn’t meet then either', () => {
    expect(ways(coming('january', { meets: members({ acting: undefined }) }))).toEqual(['It waits, and comes up in March', 'It comes up earlier, in October'])
    expect(ways(coming('january', { meets: members({ acting: [{ ...EXECUTIVE, months: SEASON }] }) }))).toHaveLength(2)
    expect(ways(coming('january', { meets: members({ acting: [{ ...EXECUTIVE, months: ['january'] }] }) }))).toHaveLength(3)
  })

  it('stays the bylaws’ to say, where they set it', () => {
    expect(unheldIn(coming('january', { done: 'election', set: 'january' }))).toEqual({ says: 'The members don’t meet in January. Meet then as well, or change what your bylaws say.', months: ['january'], ways: [] })
    expect(settledIn(coming('january', { done: 'election', set: 'january' }), 'later')).toEqual({ months: ['january'] })
    // Another than theirs is to be moved like any.
    expect(unheldIn(coming('december', { done: 'election', set: 'january' }))?.ways).toHaveLength(2)
  })

  it('is settled in the months there are meetings in, once each', () => {
    const quarters = (picked: string | undefined, more: Partial<Coming> = {}) => settledIn(coming('january', { often: 'quarter', ...more }), picked)
    expect(quarters('taken')).toEqual({ months: ['january', 'april', 'july', 'october'], taken: [{ body: 'executive', months: ['january'], because: true }] })
    expect(quarters('later')).toEqual({ months: ['march', 'april', 'july', 'october'] })
    // One before would be in October, where there is one already.
    expect(quarters('earlier')).toEqual({ months: ['april', 'july', 'october'] })
    // Until somebody says, it is where they put it.
    expect(quarters('')).toEqual({ months: ['january', 'april', 'july', 'october'] })
    // What was picked and isn't offered any more is as the first that is.
    expect(quarters('taken', { ways: ['taken', 'later'], meets: members({ acting: undefined }) })).toEqual({ months: ['march', 'april', 'july', 'october'] })
    // One way alone is nobody's to pick.
    expect(settledIn(coming('january', { ways: ['earlier'] }), undefined)).toEqual({ months: ['october'] })
  })

  it('has every way of settling it in months with a meeting, or with whoever takes it', () => {
    for (const often of ['quarter', 'half-year', 'year'])
      for (const month of MONTHS)
        for (const months of [SEASON, ['january', 'july'], ['december'], ['november', 'december', 'january', 'february', 'march']] as Month[][])
          for (const way of ['taken', 'later', 'earlier'] as WayOut[]) {
            const { months: found, taken } = settledIn(coming(month, { often, meets: members({ months }) }), way)!
            expect(found.length, `${often} ${month} ${way}`).toBeGreaterThan(0)
            expect(found.filter((each) => !months.includes(each) && !taken?.some((one) => one.months.includes(each))), `${often} ${month} ${way}`).toEqual([])
          }
  })
})

const YEAR = 'what-the-year-brings'
const POLICY = 'the-year'
const starter = (id: Id) => STARTERS.find((each) => each.id === id)!
const asks = (handbook: Handbook, id: Id = YEAR): Question[] => questionsIn(handbook, formFor(starter(id))!)
const answer = (handbook: Handbook, given: Given = {}, id: Id = YEAR): Handbook => {
  formFor(starter(id))!.build(handbook, answering(asks(handbook, id), given))
  return handbook
}
/** A group that meets from March to October. */
const group = (given: Given = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Street Tenants', purpose: 'To look after our building', year: 'some', 'first-month': 'march', 'last-month': 'october', ...given }))
  addCommittee(handbook, 'Repairs Committee')
  return handbook
}
const NONE = Object.fromEntries(['budget', 'money', 'nominations', 'election', 'reports', 'dues', 'insurance'].map((id) => [id, 'no']))
const wordsOf = (handbook: Handbook, id: Id = POLICY) => policyText(handbook.policies[id], handbook.organization)
const lines = (handbook: Handbook, id: Id = POLICY) => (businessOf(handbook).get(id) ?? []).map(({ id: line, body, months, for: whose }) => [line, body, months?.join(' '), ...(whose ? [whose] : [])])
/** What is asked of a month of the year, as the form does. */
const said = (handbook: Handbook, id: string, month: string) => {
  const questions = asks(handbook)
  const [of, then] = [id, `${id}-then`].map((each) => questions.find((question) => question.id === each) as Extract<Question, { kind: 'choice' }>)
  expect(then.unheld).toEqual({ of: id })
  return unheldIn({ ...of.comesUp!, month, ways: then.options.map(({ value }) => value as WayOut) })
}

describe('the year of a group that doesn’t meet in the winter', () => {
  it('starts with what each can wait for', async () => {
    const handbook = answer(group({ month: 'october' }), Object.fromEntries(['budget', 'money', 'nominations', 'reports', 'dues', 'insurance'].map((id) => [id, 'january'])))
    expect(Object.fromEntries(lines(handbook).map(([id, ...rest]) => [id, rest]))).toEqual({
      dues: ['membership', 'march'],
      reports: ['membership', 'march'],
      money: ['membership', 'april july october'],
      'money-between': ['executive', 'january', 'membership'],
      insurance: ['executive', 'january'],
      budget: ['membership', 'october'],
      nominations: ['membership', 'october'],
      election: ['membership', 'october'],
    })
    expect(wordsOf(handbook)).toContain('- The treasurer’s report: every year in April, July, and October, reported on at the members’ meeting, and in January to the executive committee\n')
    expect(wordsOf(handbook)).toContain('- The yearly reports of the officers and the committees: every year in March, reported on at the members’ meeting')
    expect(await findingsIn(handbook)).toEqual([])
    await adoptable(handbook, 'a year in a season')
    // What was picked stays picked, and what it comes to is in the documents.
    expect(asks(handbook).find(({ id }) => id === 'dues')?.value).toBe('january')
  })

  it('goes by what is answered instead', async () => {
    const handbook = answer(group(), { ...NONE, money: 'january', 'money-then': 'later', dues: 'february', 'dues-then': 'taken', budget: 'december', 'budget-then': 'taken' })
    expect(lines(handbook)).toEqual([
      ['dues', 'executive', 'february', 'membership'],
      ['money', 'membership', 'march april july october'],
      ['budget', 'executive', 'december', 'membership'],
    ])
    expect(wordsOf(handbook)).toContain('- Renewing the dues: every year in February, reported on at a meeting of the executive committee, between the members’ meetings\n')
    expect(wordsOf(handbook)).toContain('- The budget for the coming year: every year in December, voted on at a meeting of the executive committee, between the members’ meetings')
    await adoptable(handbook, 'a year that was moved')
  })

  it('offers each only what can become of it', () => {
    const handbook = group({ month: 'october' })
    const offered = (id: string) => said(handbook, id, 'december')?.ways.map(({ value }) => value)
    expect(Object.fromEntries(['budget', 'money', 'nominations', 'election', 'reports', 'dues'].map((id) => [id, offered(id)]))).toEqual({
      budget: ['taken', 'earlier'],
      money: ['taken', 'later'],
      nominations: ['earlier'],
      election: ['later', 'earlier'],
      reports: ['taken', 'later'],
      dues: ['taken', 'later'],
    })
    // The executive committee has the insurance itself, and nobody says when it meets.
    expect(offered('insurance')).toBeUndefined()
  })

  it('leaves the budget to the members where the documents do', () => {
    const handbook = answer(group(), {}, 'budget')
    expect(said(handbook, 'budget', 'december')?.ways.map(({ value }) => value)).toEqual(['earlier'])
    answer(handbook, { ...NONE, budget: 'december', 'budget-then': 'taken' })
    expect(lines(handbook)).toEqual([['budget', 'membership', 'october']])
    // Whoever has it adopted by the executive committee has left it open here.
    const theirs = answer(group(), { 'adopted-by': 'executive' }, 'budget')
    expect(said(theirs, 'budget', 'december')?.ways.map(({ value }) => value)).toEqual(['taken', 'earlier'])
  })

  it('doesn’t move an election that the bylaws have in a month without a meeting, and says so', async () => {
    const handbook = group({ month: 'january' })
    expect(asks(handbook).find(({ id }) => id === 'election')?.value).toBe('january')
    expect(said(handbook, 'election', 'january')).toEqual({ says: 'The members don’t meet in January. Meet then as well, or change what your bylaws say.', months: ['january'], ways: [] })
    answer(handbook, { ...NONE, election: 'january', nominations: 'january' })
    expect(lines(handbook)).toEqual([['election', 'membership', 'january'], ['nominations', 'membership', 'october']])
    expect(await findingsIn(handbook)).toEqual([expect.objectContaining({ id: 'nobody-meets', title: 'The election of the officers', months: ['january'] })])
  })

  it('asks for the group’s own, and leaves them where they put them until they say', async () => {
    const row = (then: string) => ({ what: 'The winter plans', often: 'year', month: 'november', before: 'membership', done: 'discussion', then })
    const handbook = answer(group(), { ...NONE, others: [row('')] })
    expect(lines(handbook)).toEqual([['the-winter-plans', 'membership', 'november']])
    expect(await findingsIn(handbook)).toEqual([expect.objectContaining({ id: 'nobody-meets', line: 'the-winter-plans', months: ['november'] })])
    expect(lines(answer(handbook, { ...NONE, others: [row('taken')] }))).toEqual([['the-winter-plans', 'executive', 'november', 'membership']])
    expect(wordsOf(handbook)).toContain('every year in November, talked about at a meeting of the executive committee, between the members’ meetings')
    expect(lines(answer(handbook, { ...NONE, others: [row('later')] }))).toEqual([['the-winter-plans', 'membership', 'march']])
    expect(lines(answer(handbook, { ...NONE, others: [row('earlier')] }))).toEqual([['the-winter-plans', 'membership', 'october']])
    expect(await findingsIn(handbook)).toEqual([])
    // Twice a year, one of the two at a meeting.
    answer(handbook, { ...NONE, others: [{ ...row('taken'), what: 'The state of the roof', often: 'half-year', month: 'june', done: 'motion' }] })
    expect(lines(handbook)).toEqual([['the-state-of-the-roof', 'membership', 'june'], ['the-state-of-the-roof-between', 'executive', 'december', 'membership']])
    expect(wordsOf(handbook)).toContain('- The state of the roof: every year in June, voted on at the members’ meeting, and in December by the executive committee')
    await adoptable(handbook, 'something of their own')
  })

  it('asks the same of a committee that meets in a season, and of what comes round again', () => {
    const handbook = group()
    handbook.committees['repairs-committee'].meets = { often: 'monthly', week: 'first', day: 'friday', months: ['april', 'may', 'june'] }
    const rows = asks(handbook, 'what-comes-round').find(({ id }) => id === 'work')
    expect(rows).toMatchObject({ meets: { membership: { many: true }, [byName('Repairs Committee')]: { who: 'The Repairs Committee', many: false, months: ['april', 'may', 'june'] } } })
    const work = (more: Given) => ({ work: [{ what: 'Checking the alarms', often: 'half-year', month: 'may', how: '', ...more }] })
    const POLICY = 'what-comes-round-again'
    answer(handbook, work({ before: 'committee', committee: 'Repairs Committee', done: 'report', then: 'later' }), 'what-comes-round')
    expect(lines(handbook, POLICY)).toEqual([['checking-the-alarms', 'committee:repairs-committee', 'april may']])
    // Nobody takes a committee's place.
    answer(handbook, work({ before: 'committee', committee: 'Repairs Committee', done: 'report', then: 'taken' }), 'what-comes-round')
    expect(lines(handbook, POLICY)).toEqual([['checking-the-alarms', 'committee:repairs-committee', 'april may']])
    answer(handbook, work({ before: 'membership', done: 'report', then: 'taken' }), 'what-comes-round')
    expect(lines(handbook, POLICY)).toEqual([['checking-the-alarms', 'membership', 'may'], ['checking-the-alarms-between', 'executive', 'november', 'membership']])
    expect(wordsOf(handbook, POLICY)).toContain('- Checking the alarms: every year in May, reported on at the members’ meeting, and in November to the executive committee')
  })
})

describe('whoever acts between the meetings', () => {
  it('is the board where there is no executive committee, by its name', async () => {
    const handbook = answer(group({ votes: 'elect' }), { ...NONE, money: 'january', reports: 'december', 'reports-then': 'taken' })
    const name = boardName(handbook.organization)
    expect(said(handbook, 'money', 'january')?.ways[0].label).toBe(`The ${name} takes it, in January`)
    expect(lines(handbook)).toEqual([
      ['money', 'membership', 'april july october'],
      ['money-between', 'board', 'january', 'membership'],
      ['reports', 'board', 'december', 'membership'],
    ])
    expect(wordsOf(handbook)).toContain(`and in January to the ${name}`)
    expect(wordsOf(handbook)).toContain(`reported on at a meeting of the ${name}`)
    await adoptable(handbook, 'a board that acts')
  })

  it('is the executive committee of a board that votes alone, as its bylaws have one', async () => {
    const handbook = group({ votes: 'board' })
    expect(said(handbook, 'money', 'january')).toMatchObject({ says: 'The directors don’t meet in January.', ways: [{ label: 'The executive committee takes it, in January' }, { label: 'It waits, and comes up in March' }] })
    answer(handbook, { ...NONE, money: 'january' })
    expect(wordsOf(handbook)).toContain('- The treasurer’s report: every year in April, July, and October, reported on at the board meeting, and in January to the executive committee')
    await adoptable(handbook, 'a board alone')
  })

  it('is nobody where that board has none, which only leaves the months', () => {
    const handbook = group({ votes: 'board' })
    handbook.organization.leads = 'board'
    expect(meetsIn(handbook).membership).toMatchObject({ who: 'The directors', many: true })
    expect(meetsIn(handbook).membership.acting).toBeUndefined()
    expect(said(handbook, 'money', 'january')).toEqual({ says: 'The directors don’t meet in January.', months: ['january'], ways: [{ value: 'later', label: 'It waits, and comes up in March' }] })
    answer(handbook, { ...NONE, money: 'january' })
    expect(lines(handbook)).toEqual([['money', 'membership', 'march april july october']])
  })
})

/** The treasurer's report in the winter, as the documents have it. */
const written = (): Handbook => answer(group(), { ...NONE, money: 'january' })

describe('a routine that two bodies have between them', () => {
  it('says the months of each once, and says them all where the words don’t name the other’s', () => {
    const { terms } = written().policies[POLICY]
    const options = { currency: 'USD' }
    expect(fillIn('{money} and {money-between}', terms, options)).toBe('every year in April, July, and October and in January')
    expect(fillIn('{money}', terms, options)).toBe('every year in January, April, July, and October')
    expect(fillIn('{money-later}', terms, options)).toBe('{money-later}')
    const wrong = written()
    ;(wrong.policies[POLICY] as StatementPolicy).text += ' {money-later}'
    expect(problemsIn(wrong)).toContainEqual(expect.objectContaining({ code: 'value-missing', what: '{money-later}' }))
  })

  it('has each in its own months, by month and in the comments, and comes back from its folder as it was', () => {
    const handbook = written()
    const year = yearByMonth(handbook, handbook.policies[POLICY]).map(({ month, items }) => [month, items.flatMap(({ business }) => business.map(({ body }) => body))])
    expect(year).toEqual([['january', ['executive']], ['april', ['membership']], ['july', ['membership']], ['october', ['membership']]])
    const folder = folderOf(handbook)
    const [comments] = [...folder].flatMap(([file, text]) => (file.endsWith('/the-year/comments.md') ? [text.replace(/\s+/g, ' ')] : []))
    expect(comments).toContain('- The treasurer’s report: every year in April, July, and October, a report to the members, brought by the Treasurer')
    expect(comments).toContain('- The treasurer’s report: every year in January, a report to the executive committee, brought by the Treasurer, for the members, who don’t meet then')
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(HandbookSchema.parse(handbook))))
    expect(settingsSaid(handbook, `policies/${POLICY}.json`).map(({ text }) => text)).toContainEqual(expect.stringContaining('for the members, who don’t meet then, in January'))
  })

  it('is told to Meetings as two, with whom the other is for', async () => {
    const ask = await asker(written())
    const business = (body: string, month: Month) => (ask('meetings.fairgarden.org/policies/recurring-business', { body, month })?.terms as { business: unknown[] }).business
    expect(business('membership', 'january')).toEqual([])
    expect(business('executive', 'january')).toEqual([expect.objectContaining({ routine: 'money', id: 'money-between', as: 'report', for: 'membership', months: ['january'], from: 'position:treasurer' })])
    expect(business('membership', 'april')).toEqual([expect.objectContaining({ routine: 'money', id: 'money', months: ['april', 'july', 'october'] })])
    expect(business('executive', 'april')).toEqual([])
  }, 120_000)

  it('has no month that the routine is not in, nor whom it is for where that is whose meeting it is', () => {
    const handbook = group()
    const of = (months: Month[]) =>
      routine('plans', 'The plans', { every: 1, unit: 'year', months: ['april'] }, undefined, [{ id: 'plans', title: 'The plans', as: 'discussion', body: 'membership', months, for: 'membership' }])
    const policy = (months: Month[]): StatementPolicy => ({ id: 'plans', title: 'The plans', topic: 'meetings', kind: 'statement', purpose: 'So they are talked about.', text: '{plans}', terms: [of(months)] })
    handbook.policies.plans = policy(['april'])
    expect(businessOf(handbook).get('plans')![0]).not.toHaveProperty('for')
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('agenda-'))).toEqual([])
    handbook.policies.plans = policy(['april', 'may'])
    expect(problemsIn(handbook)).toContainEqual(expect.objectContaining({ code: 'agenda-month-not-its', level: 'error', what: 'The plans' }))
  })
})
