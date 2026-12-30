import { describe, expect, it } from 'vitest'
import { addCommittee } from '../lib/forms/outline.ts'
import { check } from '../lib/handbook/checks.ts'
import { findingInEnglish, findingsIn } from '../lib/handbook/consistent.ts'
import { canonical, filesOf } from '../lib/handbook/files.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf, handbookFromFolder } from '../lib/handbook/folder.ts'
import { routine } from '../lib/handbook/library/terms.ts'
import { whenTheExecutiveMeets } from '../lib/handbook/library/meeting.ts'
import { monthsMetBy } from '../lib/handbook/meeting-days.ts'
import { emptyHandbook, Handbook as HandbookSchema, type AgendaLine, type Handbook, type Id, type MeetingBody, type Month, type Schedule, type StatementPolicy, type Term } from '../lib/handbook/model.ts'
import { settingsSaid } from '../lib/handbook/settings-said.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { businessOf, yearByMonth } from '../lib/handbook/the-year.ts'
import { answering, type Given } from './helpers/answering.ts'
import { asker } from './helpers/asking.ts'

/** What the year puts before a meeting by itself, and how Meetings is told: see `the-year.ts` and `policies/recurring-business.rego`. */

const YEAR = 'the-year'
const every = (months?: Month[], unit: Schedule['unit'] = 'year', often = 1): Schedule => ({ every: often, unit, ...(months ? { months } : {}) })
const line = (id: Id, title: string, as: AgendaLine['as'], given: Partial<AgendaLine> = {}): AgendaLine => ({ id, title, as, body: 'membership', ...given })
const statement = (id: Id, title: string, terms: Term[]): StatementPolicy => ({ id, title, topic: 'meetings', kind: 'statement', purpose: 'So nobody has to remember.', text: terms.map((term) => `{${term.id}}`).join(' '), terms })

/** A group of neighbors with a Repairs Committee, and a year of its own. */
const group = (terms: Term[] = [], first: Given = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Street Tenants', purpose: 'To look after our building', ...first }))
  addCommittee(handbook, 'Repairs Committee')
  if (terms.length > 0) handbook.policies[YEAR] = statement(YEAR, 'The year', terms)
  expect(HandbookSchema.safeParse(handbook).success).toBe(true)
  return handbook
}
/** The members meet in these months only, as their rule on it says. */
const inSeason = (handbook: Handbook, months: Month[]): Handbook => {
  const policy = handbook.policies['monthly-meeting-day'] as StatementPolicy
  policy.terms!.push({ id: 'months', label: 'In which months', type: 'months', value: months })
  return handbook
}
const SEASON: Month[] = ['march', 'april', 'may', 'june', 'july', 'august', 'september', 'october']
const REPAIRS = 'committee:repairs-committee' as const

const budget = routine('budget', 'Adopting the budget', every(['november']), undefined, [line('budget', 'The budget', 'motion', { from: 'position:treasurer', motion: 'That the budget be adopted as presented' })])
const reports = routine('reports', 'Hearing how the money stands', every(['february', 'may', 'august', 'november'], 'month', 3), undefined, [line('money', 'The financial report', 'report')])
const gutters = routine('gutters', 'Clearing the gutters', every(['november']), undefined, [line('gutters', 'Clearing the gutters', 'task', { to: REPAIRS })])

describe('what the year brings to a meeting', () => {
  it('is what each routine says, with when it comes round', () => {
    const handbook = group([budget, reports, gutters, routine('stairs', 'Sweeping the stairs', every(undefined, 'week'))])
    expect([...businessOf(handbook)]).toEqual([
      [
        YEAR,
        [
          { routine: 'budget', id: 'budget', title: 'The budget', as: 'motion', body: 'membership', from: 'position:treasurer', motion: 'That the budget be adopted as presented', every: 1, unit: 'year', months: ['november'] },
          { routine: 'reports', id: 'money', title: 'The financial report', as: 'report', body: 'membership', every: 3, unit: 'month', months: ['february', 'may', 'august', 'november'] },
          { routine: 'gutters', id: 'gutters', title: 'Clearing the gutters', as: 'task', body: 'membership', to: REPAIRS, every: 1, unit: 'year', months: ['november'] },
        ],
      ],
    ])
    // Words to vote on are of what is voted on.
    const told = group([routine('news', 'The news', every(['may']), undefined, [line('news', 'The news', 'report', { motion: 'That it be so' })])])
    expect(businessOf(told).get(YEAR)).toEqual([expect.not.objectContaining({ motion: expect.anything() })])
  })

  it('has work as a committee’s own where the documents have given it to that committee', () => {
    const work = (by?: string, given: Partial<AgendaLine> = {}) => routine('gutters', 'Clearing the gutters', every(['november']), by, [line('gutters', 'Clearing the gutters', 'task', given)])
    const said = (handbook: Handbook) => businessOf(handbook).get(YEAR)!.map(({ to, standing }) => [to, standing ?? false])
    expect(said(group([work()]))).toEqual([[undefined, false]])
    expect(said(group([work(undefined, { to: REPAIRS })]))).toEqual([[REPAIRS, false]])
    // By who sees to it, named or not in the line.
    expect(said(group([work('the Repairs Committee')]))).toEqual([[REPAIRS, true]])
    expect(said(group([work('the Repairs Committee', { to: REPAIRS })]))).toEqual([[REPAIRS, true]])
    // Another than the one that sees to it as a rule: somebody has to say so.
    expect(said(group([work('the Events Committee', { to: REPAIRS })]))).toEqual([[REPAIRS, false]])
    expect(said(group([work('the Treasurer')]))).toEqual([[undefined, false]])
    // A committee sends nothing to itself.
    expect(said(group([work(undefined, { to: REPAIRS, body: REPAIRS })]))).toEqual([[REPAIRS, true]])
    // By whose procedure says how: only once it is in that committee's own chapter.
    const handbook = group([work()])
    handbook.procedures['clearing-the-gutters'] = { id: 'clearing-the-gutters', title: 'Clearing the gutters', purpose: 'Rain runs off.', carriesOut: { policy: YEAR, term: 'gutters' }, outcome: 'They are clear', steps: [{ id: 'clear', actor: 'Two people', action: 'clear them', policies: [] }] }
    handbook.pnp.chapters.push({ id: 'repairs', title: 'Repairs', procedures: ['clearing-the-gutters'], policies: [] })
    expect(said(handbook)).toEqual([[undefined, false]])
    handbook.pnp.chapters.at(-1)!.owner = 'repairs-committee'
    expect(said(handbook)).toEqual([[REPAIRS, true]])
  })

  it('is a list by month, with what is no meeting’s business beside the rest', () => {
    const handbook = group([
      budget,
      reports,
      routine('stairs', 'Sweeping the stairs', every(undefined, 'week')),
      routine('insurance', 'Renewing the insurance', every()),
      routine('cookout', 'The summer cookout', every(['july'])),
    ])
    const said = yearByMonth(handbook, handbook.policies[YEAR]).map(({ month, every: which, items }) => [month ?? which, ...items.map(({ label, business }) => `${label}${business.length > 0 ? ` (${business.length})` : ''}`)])
    expect(said).toEqual([
      ['month', 'Sweeping the stairs'],
      ['february', 'Hearing how the money stands (1)'],
      ['may', 'Hearing how the money stands (1)'],
      ['july', 'The summer cookout'],
      ['august', 'Hearing how the money stands (1)'],
      ['november', 'Adopting the budget (1)', 'Hearing how the money stands (1)'],
      ['unknown', 'Renewing the insurance'],
    ])
    // Nothing of it where none of it comes before a meeting: its words say it already.
    const quiet = group([routine('stairs', 'Sweeping the stairs', every(undefined, 'week'))])
    expect(yearByMonth(quiet, quiet.policies[YEAR])).toEqual([])
  })

  it('is in the comments beside the words, which stay as they are', () => {
    const handbook = group([budget, gutters])
    const [brought, bare] = [handbook, group([{ ...budget, agenda: undefined } as Term, { ...gutters, agenda: undefined } as Term])].map((each) => folderOf(each))
    const [comments] = [...brought].flatMap(([file, text]) => (file.endsWith('/the-year/comments.md') ? [text.replace(/\s+/g, ' ')] : []))
    expect(comments).toContain('### Brought before a meeting - The budget: every year in November, voted on by the members, brought by the Treasurer - Clearing the gutters: every year in November, work that the members can send to the Repairs Committee')
    const pages = (folder: ReadonlyMap<string, string>) => [...folder].filter(([file]) => file.endsWith('page.md'))
    expect(pages(brought)).toEqual(pages(bare))
    expect(canonical(filesOf(handbookFromFolder(brought)))).toBe(canonical(filesOf(HandbookSchema.parse(handbook))))
  })

  it('is said of a change where the words don’t have it', () => {
    const said = (terms: Term[], text?: string) => {
      const handbook = group(terms)
      if (text) (handbook.policies[YEAR] as StatementPolicy).text = text
      return settingsSaid(handbook, `policies/${YEAR}.json`).filter(({ text }) => text.includes('brings before a meeting'))
    }
    expect(said([budget])).toEqual([{ text: 'What “Adopting the budget” brings before a meeting: “The budget”, voted on by the members, brought by the Treasurer, in these words: “That the budget be adopted as presented”' }])
    // What everybody reads in them already is only worth a word as it changes.
    expect(said([budget], 'The budget is adopted {budget}.')).toEqual([expect.objectContaining({ onlyChanged: true })])
    expect(said([{ ...budget, agenda: undefined } as Term])).toEqual([])
  })
})

describe('what does not go with the rest', () => {
  const found = (handbook: Handbook) => problemsIn(handbook).filter(({ code }) => code.startsWith('agenda-') || code === 'routine-without-procedure')

  it('is something in a month that its body does not meet in', async () => {
    const handbook = inSeason(group([budget, reports, gutters]), SEASON)
    const findings = await findingsIn(handbook)
    expect(findings.map((finding) => findingInEnglish(handbook, finding))).toEqual([
      // Both wait for one meeting. Work for a committee is wanted before its month, and waits for nothing.
      'The financial report: The members don’t meet in February or November. It would wait until March. Give it to the executive committee, or move it to March.',
      // A vote is decided there, and a report heard.
      'The budget: The members don’t meet in November. It would wait until March. Give it to the executive committee, where your documents let it decide that, or move it to March.',
    ])
    expect((await check(handbook)).report.problems.filter(({ finding }) => finding)).toEqual([
      { code: 'policies-inconsistent', level: 'advice', about: { kind: 'policy', id: YEAR }, what: 'The financial report', finding: findings[0] },
      expect.objectContaining({ code: 'policies-inconsistent', what: 'The budget' }),
    ])
    // All year, or where nobody says when they meet: nothing waits.
    expect(await findingsIn(group([budget, reports, gutters]))).toEqual([])
    const silent = group([budget])
    delete silent.policies['monthly-meeting-day']
    expect(await findingsIn(silent)).toEqual([])
    // What comes up all the time is up again at the next one.
    expect(await findingsIn(inSeason(group([routine('money', 'Hearing how the money stands', every(undefined, 'month'), undefined, [line('money', 'The financial report', 'report')])]), SEASON))).toEqual([])
  })

  it('is a body, somebody, or a committee that is not here; two by one name; and a month that nobody said', () => {
    const wrong = routine('year', 'The year', every(), undefined, [
      line('one', 'One', 'motion', { body: 'board' }),
      line('two', 'Two', 'report', { from: 'position:beekeeper' }),
      line('two', 'Three', 'task', { to: 'committee:chess' }),
    ])
    expect(found(group([wrong])).map(({ code, level, what }) => [what, code, level])).toEqual([
      ['One', 'agenda-body-unknown', 'error'],
      ['One', 'agenda-without-month', 'advice'],
      ['Two', 'agenda-from-unknown', 'error'],
      ['Two', 'agenda-without-month', 'advice'],
      ['Three', 'agenda-to-unknown', 'error'],
      ['Three', 'agenda-line-twice', 'error'],
      ['Three', 'agenda-without-month', 'advice'],
    ])
  })

  it('is none of ours where it is a parent’s', async () => {
    const handbook = inSeason(group([budget]), SEASON)
    handbook.origins.federation = { id: 'federation', name: 'The Federation', kind: 'parent', holds: { [`policies/${YEAR}`]: 'as it was' } }
    expect(await findingsIn(handbook)).toEqual([])
  })
})

const NAME = 'meetings.fairgarden.org/policies/recurring-business'
interface Terms {
  known: boolean
  meets?: boolean
  months?: Month[]
  business: { routine: Id; id: Id; as: string; to?: string; standing?: true; from?: string; policy: { path: string } }[]
}
const asked = async (handbook: Handbook, parent?: Handbook) => {
  const ask = await asker(handbook, parent)
  return (body: MeetingBody, month?: string) => ask(NAME, { body, ...(month ? { month } : {}) })?.terms as Terms | undefined
}

describe('what Meetings is told of it, by the policy that a distribution builds', () => {
  it('is what comes before a body in a month, or in the year', async () => {
    const oiled = routine('hinges', 'Oiling the hinges', every(['april']), 'the Repairs Committee', [line('hinges', 'Oiling the hinges', 'task')])
    const handbook = inSeason(group([budget, reports, gutters, oiled]), SEASON)
    const parent = group([routine('audit', 'The audit', every(['may']), undefined, [line('audit', 'The audit', 'report')])], { name: 'The Federation' })
    parent.organization.namespace = 'federation'
    handbook.origins.federation = { id: 'federation', name: 'The Federation', kind: 'parent' }
    const ask = await asked(handbook, parent)

    expect(ask('membership', 'may')).toEqual({
      body: 'membership',
      known: true,
      meets: true,
      months: SEASON,
      business: [{ routine: 'reports', id: 'money', title: 'The financial report', as: 'report', every: 3, unit: 'month', months: ['february', 'may', 'august', 'november'], policy: { id: YEAR, title: 'The year', path: `/policies/${YEAR}` } }],
    })
    expect(ask('membership', 'november')).toMatchObject({ meets: false, business: [{ id: 'budget', from: 'position:treasurer', motion: 'That the budget be adopted as presented' }, { id: 'money' }] })
    // A task is only in the whole year, for whoever sends it there.
    expect(ask('membership')!.business.map(({ id, to }) => [id, to])).toEqual([['budget', undefined], ['money', undefined], ['gutters', REPAIRS]])
    expect(ask('membership')).not.toHaveProperty('meets')
    // Or for the committee that has it already.
    expect(ask(REPAIRS)).toMatchObject({ known: false, business: [{ id: 'hinges', to: REPAIRS, standing: true }] })
    expect(ask(REPAIRS, 'april')).toMatchObject({ meets: true, business: [] })
    expect(ask('board')).toBeUndefined()
    expect(ask('committee:chess')).toBeUndefined()
  }, 120_000)

  /** Months a body meets in, worked out twice: here for the drafts, and by the policy for the apps. */
  const MONDAY = { often: 'monthly', week: 'fourth', day: 'monday' } as const
  const executive = (terms: Term[]) => (handbook: Handbook) => {
    handbook.policies['when-the-executive-meets'] = { ...whenTheExecutiveMeets('executive committee', { ...MONDAY, starts: '18:00', lasts: 60 }), text: 'It meets.', terms }
  }
  const [WEEK, DAY] = whenTheExecutiveMeets('executive committee', { ...MONDAY, starts: '18:00', lasts: 60 }).terms!.filter(({ id }) => id === 'week' || id === 'day')
  it.each<[string, Given, (handbook: Handbook) => void]>([
    ['as most answer', {}, () => {}],
    ['a season', {}, (handbook) => void inSeason(handbook, SEASON)],
    ['every other month', { often: 'every-two-months' }, () => {}],
    ['a board beside the members', { votes: 'elect' }, (handbook) => void (handbook.committees['repairs-committee'].meets = { often: 'quarterly', week: 'last', day: 'friday' })],
    ['a board that votes alone', { votes: 'board' }, () => {}],
    ['a committee in its season', {}, (handbook) => void (handbook.committees['repairs-committee'].meets = { often: 'weekly', day: 'friday', months: ['november', 'december', 'january'] })],
    ['an executive committee with a day', {}, executive(whenTheExecutiveMeets('executive committee', { ...MONDAY, months: SEASON, starts: '18:00', lasts: 60 }).terms!)],
    ['an executive committee that says how often alone', {}, executive([routine('meets', 'How often', every(['april', 'may', 'june', 'july', 'august'], 'month', 2))])],
    ['an executive committee with a day, and how often as a routine', {}, executive([WEEK, DAY, routine('meets', 'How often', every(undefined, 'month', 3))])],
    ['an executive committee that says nothing of the months', {}, executive([routine('meets', 'How often', every(undefined, 'month', 2))])],
    ['no rule on when anybody meets', {}, (handbook) => void delete handbook.policies['monthly-meeting-day']],
  ])('has the months that are worked out for a draft: %s', async (_, first, change) => {
    const handbook = group([], first)
    change(handbook)
    const ask = await asked(handbook)
    for (const body of ['membership', 'board', 'executive', REPAIRS] as const) {
      const told = ask(body)
      if (told) expect({ body, months: told.months }).toEqual({ body, months: monthsMetBy(handbook, body) })
      else expect(monthsMetBy(handbook, body)).toBeUndefined()
    }
  }, 120_000)
})
