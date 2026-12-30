import { describe, expect, it } from 'vitest'
import { SPONSORS_ONLY, starterIsFor } from '../lib/handbook/about.ts'
import { withAsks } from '../lib/handbook/asks.ts'
import { candidatesIn, formFor, questionsIn } from '../lib/handbook/checklist.ts'
import { policyText } from '../lib/handbook/english.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf, handbookFromFolder } from '../lib/handbook/folder.ts'
import { follow, stopFollowing } from '../lib/handbook/inherit.ts'
import { emptyHandbook, Handbook as HandbookSchema, type Handbook, type Id, type StatementPolicy } from '../lib/handbook/model.ts'
import type { Question } from '../lib/handbook/questions.ts'
import { reportDatesAbove, reportDatesOf } from '../lib/handbook/report-dates.ts'
import { settingsSaid } from '../lib/handbook/settings-said.ts'
import { REPORT_DATES, standardsIn } from '../lib/handbook/standards.ts'
import { addStarter, STARTERS } from '../lib/handbook/starters.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { businessOf } from '../lib/handbook/the-year.ts'
import { adoptable, answering, type Given } from './helpers/answering.ts'

/** A sponsor that says when it wants reports, and the year of a group it sponsors. */

const YEAR = 'what-the-year-brings'
const SPONSORS = 'reports-from-those-we-sponsor'
const POLICY = 'when-reports-are-due'
const starter = (id: Id) => STARTERS.find((each) => each.id === id)!
const asks = (handbook: Handbook, id: Id = YEAR): Question[] => questionsIn(handbook, formFor(starter(id))!)
const answer = (handbook: Handbook, given: Given = {}, id: Id = YEAR): Handbook => {
  formFor(starter(id))!.build(handbook, answering(asks(handbook, id), given))
  return handbook
}
const first = (given: Given): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { purpose: 'To look after our street', ...given }))
  return handbook
}

const FUND = 'The Orchard Fund'
const sponsor = (given: Given = { months: ['february', 'may', 'august', 'november'] }): Handbook => answer(first({ name: FUND, votes: 'board' }), given, SPONSORS)
const group = (given: Given = {}): Handbook => first({ name: 'Elm Street Tenants', year: 'some', 'first-month': 'march', 'last-month': 'october', ...given })
/** A group whose sponsor's documents were copied in, and one that has them beside its own. */
const following = (parent: Handbook, handbook = group()): Handbook => {
  follow(handbook, { name: FUND, version: 1, handbook: parent })
  return handbook
}
const beside = (parent: Handbook, handbook = group()): Handbook => withAsks(handbook, [{ id: 'orchard', name: FUND, asks: [], reports: reportDatesOf(parent), handbook: parent }])
const money = (handbook: Handbook) => asks(handbook).find((question): question is Extract<Question, { kind: 'choice' }> => question.id === 'money')!
const NOTE = 'What came in and went out, and what there is.'

describe('when a sponsor wants reports', () => {
  it('is asked of a sponsor in two questions, and is a statement that binds those it sponsors', async () => {
    expect(asks(first({ name: FUND, votes: 'board' }), SPONSORS).map(({ label }) => label)).toEqual(['When are their reports due?', 'By which day?'])
    const handbook = sponsor({ months: ['february', 'august'], due: 'By the last day of the month.' })
    expect(standardsIn(handbook).get(REPORT_DATES)?.id).toBe(POLICY)
    expect(handbook.policies[POLICY]).toMatchObject({ kind: 'statement', bindsFollowers: true })
    expect(policyText(handbook.policies[POLICY], handbook.organization)).toContain('sends it a report on its money in February and August, by the last day of the month: what came in, what went out, and what there is.')
    expect(reportDatesOf(handbook)).toEqual({ months: ['february', 'august'], due: 'the last day of the month' })
    await adoptable(handbook, 'a sponsor')
    // Without a month there is nothing to write.
    expect(() => sponsor({ months: [] })).toThrow()
  })

  it('is offered first only to an organization that others are a part of', () => {
    const handbook = first({ name: FUND, votes: 'board' })
    expect([...SPONSORS_ONLY].filter((id) => !starter(id))).toEqual([])
    expect(starterIsFor(handbook, SPONSORS)).toBe(false)
    // Whoever looks for it finds it all the same.
    expect(candidatesIn(handbook).map(({ start }) => start)).toContain(`starter:${SPONSORS}`)
    handbook.affiliations = { sponsored: { id: 'sponsored', name: 'Sponsored project', plural: 'Sponsored projects' } as never }
    expect(starterIsFor(handbook, SPONSORS)).toBe(true)
  })

  it.each([['copied in', following], ['kept beside its own', beside]])('starts the treasurer’s report of a group that follows it, its documents %s, and says why', async (_how, under) => {
    const handbook = under(sponsor())
    expect(reportDatesAbove(handbook)).toEqual([{ of: { id: expect.any(String), name: FUND }, months: ['february', 'may', 'august', 'november'], due: 'the last day of the month' }])
    expect(money(handbook)).toMatchObject({ value: 'february', note: `${NOTE} ${FUND} wants a report in February, May, August, and November, by the last day of the month.` })
    answer(handbook)
    // The two that are due without a meeting go to whoever acts.
    expect((businessOf(handbook).get('the-year') ?? []).filter(({ id }) => id.startsWith('money')).map(({ id, body, months }) => [id, body, months])).toEqual([
      ['money', 'membership', ['may', 'august']],
      ['money-between', 'executive', ['february', 'november']],
    ])
    expect(HandbookSchema.safeParse(handbook).success).toBe(true)
    // What they answer is theirs from then on.
    answer(handbook, { money: 'january' })
    expect(money(handbook).value).toBe('january')
  })

  it('starts from the first month that has all of them, and as before where none has', () => {
    expect(money(beside(sponsor({ months: ['june'] }))).value).toBe('march')
    expect(money(beside(sponsor({ months: ['april', 'october'] }))).value).toBe('january')
    const usual = money(group()).value
    const odd = money(beside(sponsor({ months: ['january', 'february'] })))
    expect([odd.value, odd.note]).toEqual([usual, `${NOTE} ${FUND} wants a report in January and February, by the last day of the month.`])
  })

  it('is as it was without the statement, without its months, and where only a group’s own documents say so', () => {
    const plain = money(group())
    expect(plain.note).toBe(NOTE)
    const silent = sponsor()
    const policy = silent.policies[POLICY] as StatementPolicy
    policy.terms = policy.terms!.filter(({ id }) => id !== 'months')
    policy.text = 'Reports are due by {due}.'
    expect(reportDatesOf(silent)).toBeUndefined()
    for (const handbook of [following(first({ name: FUND, votes: 'board' })), beside(silent), answer(group(), {}, SPONSORS)]) {
      expect(money(handbook)).toEqual(plain)
      expect(reportDatesAbove(handbook)).toEqual([])
    }
    // Nor what a sponsor is asked by a sponsor of its own.
    expect(reportDatesOf(following(sponsor()))).toBeUndefined()
  })

  it('needs no day, and is under the sponsor’s own name for it', () => {
    const parent = sponsor()
    const { [POLICY]: policy, ...others } = parent.policies
    const theirs = { ...policy, id: 'reporting-quarters', standard: REPORT_DATES, terms: policy.terms!.filter(({ id }) => id !== 'due'), text: 'A report is due {months}.' } as StatementPolicy
    parent.policies = { ...others, 'reporting-quarters': theirs }
    expect(reportDatesOf(parent)).toEqual({ months: ['february', 'may', 'august', 'november'] })
    expect(money(beside(parent)).note).toBe(`${NOTE} ${FUND} wants a report in February, May, August, and November.`)
  })

  it('goes with whom it is of, into a folder and out, and is gone with it', () => {
    const handbook = following(sponsor())
    const [id] = Object.keys(handbook.origins)
    expect(settingsSaid(handbook, `origins/${id}.json`).map(({ text }) => text)).toContain('When they want the reports of those they sponsor: in February, May, August, and November, by the last day of the month.')
    expect(handbookFromFolder(folderOf(handbook)).origins[id].reports).toEqual(handbook.origins[id].reports)
    // A sponsor that sponsors through another: both can say so, and each is read from its own.
    const between = answer(handbook, { months: ['january'] }, SPONSORS)
    expect(problemsIn(between).filter(({ code }) => code.startsWith('standard'))).toEqual([])
    expect(reportDatesOf(between)).toMatchObject({ months: ['january'] })
    stopFollowing(handbook, id)
    expect(reportDatesAbove(handbook)).toEqual([])
  })

  it('can be taken as it is', async () => {
    const handbook = first({ name: FUND, votes: 'board' })
    addStarter(handbook, SPONSORS)
    expect(reportDatesOf(handbook)).toEqual({ months: ['january', 'april', 'july', 'october'], due: 'the last day of the month' })
    await adoptable(handbook, 'as usually answered')
  })
})
