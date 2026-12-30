import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { describe, expect, it } from 'vitest'
import { BUILTINS, readBundle } from '@fairgarden/policy'
import { buildBundle } from '@fairgarden/policy/build'
import { askingPrompt, draftingPrompt } from '../lib/agent/prompt.ts'
import { exportHandbook } from '../lib/export.ts'
import { BASICS, buildBasic } from '../lib/handbook/basics.ts'
import { boardName, setLeads } from '../lib/handbook/bodies.ts'
import { itemIn, questionsIn } from '../lib/handbook/checklist.ts'
import { check } from '../lib/handbook/checks.ts'
import { unheldIn } from '../lib/handbook/coming-up.ts'
import { comparedInEnglish, nothingInEnglish, toCompare, uncomparedInEnglish } from '../lib/handbook/compared.ts'
import { ENTRYPOINT, GOES_BY, RULES as FILES } from '../lib/handbook/consistent-rules.ts'
import { compare, dataOf, findingInEnglish, inputOf, keyOf, MATTERS, notedFrom, noteOf, wordsOf, type Comparison, type Finding } from '../lib/handbook/consistent.ts'
import { policyText } from '../lib/handbook/english.ts'
import { memoryFor } from '../lib/handbook/evaluate.ts'
import { folderOf } from '../lib/handbook/folder.ts'
import { monthsMetBy } from '../lib/handbook/meeting-days.ts'
import { emptyHandbook, MONTHS, namespaceOf, type Handbook, type Month, type PermissionPolicy } from '../lib/handbook/model.ts'
import { isSet, settingIn, settingsIn, whyNotAlone } from '../lib/handbook/settings.ts'
import { standardsIn } from '../lib/handbook/standards.ts'
import { businessOf } from '../lib/handbook/the-year.ts'
import { runOpa } from './handbook/fixtures.ts'
import { askingIn, withAsks, type Asking } from '../lib/handbook/asks.ts'
import { answering } from './helpers/answering.ts'
import { findingsIn, follows, kinds, saidOf as said, sponsor } from './helpers/comparing.ts'
import { IN_WORDS, RULED } from './helpers/voting.ts'
import { answer, answerAnyhow, asks, basic, booksFrom, electIn, group, madeUp, meetInSome, settle, YEAR } from './helpers/organizations.ts'

/** Whether an organization's policies agree with one another: `lib/handbook/rules/consistent.rego`, how it is asked, and what is said of what it finds. */

const POLICIES = path.resolve(import.meta.dirname, '../policies')
const RULES = path.resolve(import.meta.dirname, '../lib/handbook/rules')
const POLICY = 'the-year'
const ELECTIONS = 'meetings.fairgarden.org/policies/elections'
const MANY = Number(process.env.ORGANIZATIONS ?? 60)
const found = async (handbook: Handbook, asking: readonly Asking[] = []) => kinds(await findingsIn(handbook, asking))
const lines = (handbook: Handbook, id = POLICY) => (businessOf(handbook).get(id) ?? []).map(({ id: line, body, months, for: whose }) => [line, body, months?.join(' '), ...(whose ? [whose] : [])].join(' | '))

/** Changes `handbook`: a permission of its own that fills that standard, in place of any that did, as somebody writes one by hand. */
const ruleOn = (handbook: Handbook, standard: string, title: string, terms: NonNullable<PermissionPolicy['terms']>): Handbook => {
  const like = structuredClone(standardsIn(handbook).get(ELECTIONS) as PermissionPolicy)
  const before = standardsIn(handbook).get(standard)
  if (before) delete handbook.policies[before.id]
  const id = `our-${standard.split('/').at(-1)}`
  handbook.policies[id] = { ...like, id, title, standard, terms }
  return handbook
}
const inMonth = (...value: Month[]) => ({ id: 'month', label: 'The month', type: 'months' as const, value })

describe('what does not go together', () => {
  it('is found by each kind, not found, and held to its own organization, as its own tests have it', async () => {
    const { stdout } = await runOpa(['test', '--format', 'json', RULES, ...GOES_BY.map((rule) => path.join(POLICIES, `${rule}.rego`))])
    expect((JSON.parse(stdout) as { name: string; fail?: boolean }[]).map(({ name, fail = false }) => [name, fail]).toSorted()).toEqual([
      ['test_each_is_held_to_its_own', false],
      ['test_every_case', false],
    ])
  })

  it('is nothing in what the questions write, and nothing where there is no year', async () => {
    expect(await findingsIn(group())).toEqual([])
    expect(await findingsIn(answer(group({ month: 'october' })))).toEqual([])
    expect(await findingsIn(answer(group({ year: 'all', month: 'january' })))).toEqual([])
  })

  it('is nothing where the year starts from the month that the dues are paid in, and says which', async () => {
    const paidInJune = () => settle(group({ month: 'october' }), 'membership.fairgarden.org/policies/dues-payment', [{ id: 'yearly', label: 'Once a year', type: 'schedule', value: { every: 1, unit: 'year', months: ['june'] } }])
    const question = asks(paidInJune()).find(({ id }) => id === 'dues')
    expect(question).toMatchObject({ value: 'june', note: 'Everybody hears what they are, and by when. Yours are paid in June.' })
    expect(await findingsIn(answer(paidInJune()))).toEqual([])
    expect(await said(answer(paidInJune(), { dues: 'march' }))).toEqual(['Renewing the dues: “Our own rule” has the dues paid in June. “The year” has them renewed in March. Move it to June in “The year”, or change “Our own rule”.'])
  })

  it('is nothing where the year was written first either: how the dues are paid starts from its month', async () => {
    const month = (handbook: Handbook) => asks(handbook, 'dues-each-year').find(({ id }) => id === 'month')
    const year = () => answer(group({ month: 'october' }), { dues: 'may' })
    expect(month(group({ month: 'october' }))).toMatchObject({ value: 'March' })
    expect(month(year())).toMatchObject({ value: 'May' })
    expect(await said(answer(year(), {}, 'dues-each-year'))).toEqual([])
    // Once it is answered, it is theirs: the two are held against each other, and neither is changed for them.
    const other = answer(year(), { month: 'August' }, 'dues-each-year')
    expect(month(other)).toMatchObject({ value: 'August' })
    expect((await said(other)).join()).toContain('has the dues paid in August. “The year” has them renewed in May.')
    // Nor where they answered with something that no program can read.
    expect(month(answer(year(), { month: 'the first week of spring' }, 'dues-each-year'))).toMatchObject({ value: 'the first week of spring' })
  })

  it('is nothing where the bylaws come after the year: the election’s month starts from the one it has', async () => {
    const [handbook, electing] = [answer(emptyHandbook('Test'), { election: 'october' }), BASICS.find(({ id }) => id === 'electing')!]
    const opened = () => questionsIn(handbook, itemIn(handbook, 'electing')!.form!)
    const month = () => opened().find(({ id }) => id === 'month')
    expect(month()).toMatchObject({ value: 'october' })
    buildBasic(handbook, electing, answering(opened(), { month: 'may' }))
    expect(month()).toMatchObject({ value: 'may' })
    // And with no year, it is as it was.
    expect(questionsIn(emptyHandbook('Test'), itemIn(emptyHandbook('Test'), 'electing')!.form!).find(({ id }) => id === 'month')).toMatchObject({ value: 'january' })
  })

  it('is the election in one month by the bylaws, and in another in the year', async () => {
    const handbook = electIn(answer(group({ year: 'all', month: 'january' })), 'may')
    expect(await said(handbook)).toEqual([
      'The election of the officers: Your bylaws hold the election in May. “The year” has it in January. Your bylaws come first: move it to May in “The year”, or change what they say.',
      'Nominations for the officers: Your bylaws hold the election in May. “The year” has the nominations in December. Move them to April, so that everybody has time to think, and nobody is nominated for an election that has been.',
    ])
    // Its question says what the bylaws have, and stays at what they gave it: nothing moves for being asked again about something else.
    expect(asks(handbook).find(({ id }) => id === 'election')).toMatchObject({ value: 'january', note: 'At the annual meeting. Your bylaws hold it in May.' })
    answer(handbook, { insurance: 'june' })
    expect(lines(handbook)).toEqual(expect.arrayContaining(['election | membership | january', 'nominations | membership | december', 'insurance | executive | june']))
    expect(await found(handbook)).toEqual(['election-month election', 'nominations-month nominations'])
    expect(await found(answer(handbook, { election: 'may', nominations: 'april' }))).toEqual([])
  })

  it('is what another body has for the members, once they meet then', async () => {
    const handbook = answer(group({ month: 'october' }), { reports: 'january', 'reports-then': 'taken' })
    expect(await findingsIn(handbook)).toEqual([])
    basic(handbook, 'meetings', { year: 'all' })
    expect(await said(handbook)).toEqual([
      'The treasurer’s report: The members meet in January now. It still goes to the executive committee then. Give it to the members, or leave it as it is.',
      'The yearly reports of the officers and the committees: The members meet in January now. It still goes to the executive committee then. Give it to the members, or leave it as it is.',
    ])
    // Nothing changes by itself, and one is asked about until somebody says.
    answer(handbook)
    expect(await found(handbook)).toEqual(['met-after-all money-between', 'met-after-all reports'])
    // Left where it is, it is that body's own, and nobody asks again; given back, it is the members'.
    answer(handbook, { 'money-then': 'kept', 'reports-then': 'back' })
    expect(await findingsIn(handbook)).toEqual([])
    expect(lines(handbook).filter((line) => /^(money|reports)/.test(line))).toEqual(['money | membership | april july october', 'money-between | executive | january', 'reports | membership | january'])
    answer(handbook)
    expect(await findingsIn(handbook)).toEqual([])
    expect(lines(handbook)).toContain('money-between | executive | january')
  })

  it('is the budget once its year has begun, and the dues in another month than the rule on paying them has', async () => {
    const handbook = booksFrom(answer(group({ year: 'all', month: 'january' }), { budget: 'november' }), 'january')
    expect(await findingsIn(handbook)).toEqual([])
    booksFrom(handbook, 'july')
    expect(await said(handbook)).toEqual(['The budget for the coming year: Your fiscal year begins in July. “The year” has the budget for it voted on in November, once it has begun. Move it to June, the last meeting before that.'])
    expect(asks(handbook).find(({ id }) => id === 'budget')).toMatchObject({ value: 'november', note: expect.stringContaining('Yours begins in July.') })
    expect(await found(answer(handbook))).toEqual(['budget-late budget'])
    expect(await found(answer(handbook, { budget: 'june' }))).toEqual([])
  })

  it('is no less so in a policy that somebody has written in their own words', async () => {
    const handbook = electIn(answer(group({ year: 'all', month: 'january' })), 'may')
    handbook.policies[POLICY].title = 'What we do, and when'
    ;(handbook.policies[POLICY] as { text: string }).text = '{election} {nominations}'
    expect(await found(handbook)).toEqual(['election-month election', 'nominations-month nominations'])
  })

  it('is not found again once it is noted, and only that', async () => {
    const handbook = electIn(answer(group({ month: 'january', year: 'all' }), { others: [{ what: 'The winter plans', often: 'year', month: 'november', before: 'membership', done: 'discussion', then: '' }] }), 'may')
    basic(handbook, 'meetings', { year: 'some', 'first-month': 'january', 'last-month': 'october' })
    const before = await findingsIn(handbook)
    expect(kinds(before)).toEqual(['election-month election', 'nobody-meets the-winter-plans', 'nominations-month nominations', 'nobody-meets budget', 'nobody-meets nominations'])
    // One at a time: each is taken off by itself, whatever else is about the same two policies.
    const plans = before.find(({ line }) => line === 'the-winter-plans')!
    const note = noteOf(handbook, plans)
    expect(note).toEqual({
      ...{ id: 'the-winter-plans', title: 'The winter plans', question: 'Who takes it in a month without a meeting?', says: expect.stringContaining('The members don’t meet in November. It would wait until January.'), policies: plans.policies },
      finding: { id: 'nobody-meets', in: POLICY, routine: 'the-winter-plans', line: 'the-winter-plans', months: ['november'] },
    })
    handbook.inconsistencies = [note]
    expect(await found(handbook)).toEqual(['election-month election', 'nominations-month nominations', 'nobody-meets budget', 'nobody-meets nominations'])
    handbook.inconsistencies.push(noteOf(handbook, before.find(({ id }) => id === 'election-month')!))
    expect(await found(handbook)).toEqual(['nominations-month nominations', 'nobody-meets budget', 'nobody-meets nominations'])
    // One that somebody wrote is about whatever they say of the same policies, and hides none.
    handbook.inconsistencies = [{ id: 'who-paints', title: 'Who paints the stairs', question: 'Who does?', says: 'Two of them say so.', policies: [POLICY, ...before[0].policies] }]
    expect(kinds(await findingsIn(handbook))).toEqual(kinds(before))
  })

  it('is found again once what was noted is not so any more, beside the note', async () => {
    const handbook = electIn(answer(group({ month: 'january', year: 'all' })), 'may')
    const [election] = await findingsIn(handbook)
    const note = noteOf(handbook, election)
    expect(note.finding).toEqual({ id: 'election-month', in: POLICY, routine: 'election', line: 'election', says: ['may'], months: ['january'] })
    handbook.inconsistencies = [note]
    expect(await compare(handbook, [])).toMatchObject({ findings: [{ id: 'nominations-month' }], noted: 1 })
    // The bylaws have another month by now, which the note says nothing of.
    electIn(handbook, 'august')
    expect(await found(handbook)).toContain('election-month election')
    expect(await compare(handbook, [])).toMatchObject({ noted: 0 })
    expect(handbook.inconsistencies).toEqual([note])
    // Noted as well, the two are apart; and as it was, the first is right again.
    handbook.inconsistencies.push(noteOf(handbook, (await findingsIn(handbook)).find(({ id }) => id === 'election-month')!))
    expect(handbook.inconsistencies.map(({ id }) => id)).toEqual(['the-election-of-the-officers', 'the-election-of-the-officers-2'])
    expect(await found(handbook)).not.toContain('election-month election')
    expect(await found(electIn(handbook, 'may'))).toEqual(['nominations-month nominations'])
    // One that has not what was found, written by hand, is of nothing that is.
    const { says: _says, months: _months, ...bare } = note.finding!
    handbook.inconsistencies = [{ ...note, finding: bare }]
    expect(await found(handbook)).toContain('election-month election')
  })

  it('and once a term, or how often there is an election, is another number', async () => {
    const handbook = answer(group({ month: 'january', year: 'all' }))
    const election = handbook.policies[POLICY].terms!.find(({ id }) => id === 'election')!
    const every = (years: number) => { if (election.type === 'schedule') election.value.every = years }
    every(3)
    const [after] = await findingsIn(handbook)
    expect(after).toMatchObject({ id: 'election-after-term', every: 3 })
    handbook.inconsistencies = [noteOf(handbook, after)]
    expect(handbook.inconsistencies[0].finding).toMatchObject({ years: after.years, every: 3 })
    expect(await findingsIn(handbook)).toEqual([])
    every(4)
    expect(await found(handbook)).toEqual(['election-after-term election'])
  })

  it('stops nothing: the checks of a draft pass, and it is asked apart from them', async () => {
    const handbook = electIn(answer(group({ year: 'all', month: 'january' })), 'may')
    const { report } = await check(handbook)
    expect(report.passed).toBe(true)
    expect(report.problems.map(({ code }) => code)).not.toContain('policies-inconsistent')
  })

  it('goes by what a line is about, and never by what it is called', async () => {
    const others = [
      { what: 'The election of the safety officer', often: 'year', month: 'june', before: 'membership', done: 'election', then: '' },
      { what: 'The budget for next year’s street fair', often: 'year', month: 'february', before: 'membership', done: 'motion', then: '' },
    ]
    const handbook = booksFrom(answer(group({ year: 'all', month: 'january' }), { others }), 'january')
    expect(lines(handbook)).toEqual(expect.arrayContaining(['the-election-of-the-safety-officer | membership | june', 'the-budget-for-next-years-street-fair | membership | february']))
    expect(await findingsIn(handbook)).toEqual([])
  })

  it('is as well in a year that the app wrote before a line said what it is about, and not in one that somebody wrote', async () => {
    const handbook = electIn(answer(group({ year: 'all', month: 'january' })), 'may')
    const policy = handbook.policies[POLICY]
    for (const term of policy.terms!) if (term.type === 'schedule') for (const line of term.agenda ?? []) delete line.about
    expect(await found(handbook)).toEqual(['election-month election', 'nominations-month nominations'])
    delete handbook.written
    const { findings, uncompared } = await compare(handbook, [])
    expect(findings).toEqual([])
    expect(uncompared.map(({ about, why }) => [about, why])).toEqual([
      ['election', ['no-line']],
      ['term', ['no-line']],
    ])
  })
})

describe('the year against itself, and against the rules on nominations', () => {
  const both = (given: Record<string, string>) => {
    const handbook = answer(group({ year: 'all', month: 'october' }), given)
    // How they are elected is said nowhere: the year stands alone.
    delete standardsIn(handbook).get('meetings.fairgarden.org/policies/officer-elections')!.terms
    return handbook
  }

  it('has the nominations before the election', async () => {
    expect(await said(both({ election: 'june', nominations: 'september' }))).toEqual([
      'Nominations for the officers: “The year” has the election in June. It has the nominations in September, once it has been. Move them to May, so that nobody is nominated for an election that has been.',
    ])
    expect(await found(both({ election: 'october', nominations: 'june' }))).toEqual([])
    expect(await found(both({ election: 'october', nominations: 'october' }))).toEqual([])
  })

  it('has them in the month that the rule on them has', async () => {
    /** With a rule of its own on nominations, and the month of those. */
    const ruled = (handbook: Handbook) => ruleOn(handbook, 'meetings.fairgarden.org/policies/nominations', 'Our nominations', [{ id: 'month', label: 'The month', type: 'choice', value: 'august', choices: MONTHS.map((id) => ({ id, label: id })) }])
    const handbook = ruled(answer(group({ year: 'all', month: 'october' }), { nominations: 'september' }))
    expect(await said(handbook)).toEqual(['Nominations for the officers: “Our nominations” has the nominations in August. “The year” has them in September. Move them to August in “The year”, or change “Our nominations”.'])
    // And the year starts from it, where that was there first.
    expect(asks(ruled(group({ year: 'all', month: 'october' }))).find(({ id }) => id === 'nominations')).toMatchObject({ value: 'august' })
  })
})

/** Changes `handbook`: its year has another of what one of its terms brings, in other months. */
const again = (handbook: Handbook, id: string, months: Month[], change: { about?: string } = {}): Handbook => {
  const policy = handbook.policies[POLICY]
  const term = structuredClone(policy.terms!.find((one) => one.id === id)!)
  if (term.type !== 'schedule') throw new Error(`${id} is not one`)
  const other = `${id}-again`
  policy.terms!.push({ ...term, id: other, value: { ...term.value, months }, agenda: term.agenda!.slice(0, 1).map(({ months: _months, ...line }) => ({ ...line, id: other, ...change })) })
  return handbook
}

describe('the policy that a line of the year is held against', () => {
  const [OFFICERS, DUES] = ['meetings.fairgarden.org/policies/officer-elections', 'membership.fairgarden.org/policies/dues']

  it('is the one that fills the standard it is about: who elects the directors says nothing of the officers', async () => {
    // Nothing says when the officers are elected, and the members elect directors in March.
    const handbook = ruleOn(answer(group({ year: 'all', month: 'june' }), { election: 'june', nominations: 'may' }), ELECTIONS, 'Electing a director', [inMonth('march')])
    delete handbook.policies[standardsIn(handbook).get(OFFICERS)!.id]
    const { findings, compared, uncompared } = await compare(handbook, [])
    expect(findings).toEqual([])
    expect(compared).not.toContain('election')
    const said = uncompared.filter(({ about }) => about === 'election')
    expect(said.map((one) => uncomparedInEnglish(handbook, one))).toEqual(['No policy says when the officers are elected, so the month of the election could not be compared.'])
    expect(toCompare(said[0])).toBe(`It takes a policy that fills "${OFFICERS}".`)
    // Nor do the questions take that month for the officers'.
    expect(asks(ruleOn(group({ year: 'all', month: 'june' }), ELECTIONS, 'Electing a director', [inMonth('march')])).find(({ id }) => id === 'election')).toMatchObject({ value: 'june' })
  })

  it('is so of an election that need not be the officers’, which is held against its own', async () => {
    const handbook = ruleOn(answer(group({ year: 'all', month: 'october' }), { election: 'october', nominations: 'september' }), ELECTIONS, 'Electing the council', [inMonth('october')])
    delete handbook.policies[standardsIn(handbook).get(OFFICERS)!.id]
    const term = handbook.policies[POLICY].terms!.find(({ id }) => id === 'election')!
    if (term.type !== 'schedule') throw new Error('it is none')
    for (const line of term.agenda!) line.about = ELECTIONS
    const agreed = await compare(handbook, [])
    expect(agreed).toMatchObject({ findings: [], compared: expect.arrayContaining(['election']) })
    // How long an officer serves is about those alone, and nobody is sent to say that these are.
    const alone = agreed.uncompared.find(({ about }) => about === 'term')!
    expect(uncomparedInEnglish(handbook, alone)).toBe('The election in the year can be of others than the officers, so the length of an officer’s term could not be compared.')
    expect(toCompare(alone)).toBeUndefined()
    term.value.months = ['june']
    expect(await said(handbook)).toEqual([expect.stringContaining('“Electing the council” holds the election in October. “The year” has it in June.')])
  })

  it('and the dues are the same dues, whichever of the two rules on them there is', async () => {
    const collecting = ruleOn(answer(group({ year: 'all', month: 'october' }), { dues: 'march' }), `${DUES}-collection`, 'Collecting the dues', [inMonth('may')])
    expect(await said(collecting)).toEqual([expect.stringContaining('“Collecting the dues” has the dues paid in May. “The year” has them renewed in March.')])
    // Where there are both, each speaks for itself.
    settle(collecting, `${DUES}-payment`, [inMonth('march')])
    expect(await findingsIn(collecting)).toEqual([])
  })

  it('says its month as one: only the dues are known by what is done once a year', async () => {
    const handbook = answer(group({ year: 'all', month: 'october' }))
    const elects = standardsIn(handbook).get(OFFICERS)!
    elects.terms = [...elects.terms!.filter(({ id }) => id !== 'month'), { id: 'looked-over', label: 'The roll of voters is looked over', type: 'schedule', value: { every: 1, unit: 'year', months: ['march'] } }]
    const { findings, uncompared } = await compare(handbook, [])
    expect(findings).toEqual([])
    expect(uncompared).toContainEqual(expect.objectContaining({ about: 'election', why: ['unread'] }))
  })
})

describe('what comes twice in a year', () => {
  it('has nominations late only once every election has been', async () => {
    const handbook = answer(group({ year: 'all', month: 'october' }), { election: 'october', nominations: 'september' })
    for (const one of ['officer-elections', 'elections']) delete standardsIn(handbook).get(`meetings.fairgarden.org/policies/${one}`)!.terms
    again(again(handbook, 'election', ['april']), 'nominations', ['march'])
    expect(await findingsIn(handbook)).toEqual([])
    // A little after both of them, whichever they are for.
    again(handbook, 'election-again', ['september'])
    handbook.policies[POLICY].terms = handbook.policies[POLICY].terms!.filter(({ id }) => id !== 'election-again')
    const late = handbook.policies[POLICY].terms!.find(({ id }) => id === 'nominations')!
    if (late.type === 'schedule') late.value.months = ['november']
    expect(await said(handbook)).toEqual([expect.stringMatching(/^Nominations for the officers: “The year” has the election in September and October\. It has the nominations in November, once it has been\./)])
  })

  it('has the budget late only where none of the votes on it is in time', async () => {
    const handbook = booksFrom(answer(group({ year: 'all', month: 'january' }), { budget: 'november' }), 'january')
    expect(await findingsIn(again(handbook, 'budget', ['june']))).toEqual([])
    const first = handbook.policies[POLICY].terms!.find(({ id }) => id === 'budget')!
    if (first.type === 'schedule') first.value.months = ['february']
    expect(await found(handbook)).toEqual(['budget-late budget', 'budget-late budget-again'])
  })
})

describe('how the bylaws change, in numbers and in words', () => {
  const ON_IT = 'How the bylaws change'
  const BOTH = 'Decide which of the two is right, and change the other. Until then, a change is held to both.'
  /** Where it asks something else in place of a time, which only the group can say comes to as much. */
  const orElse = (beside: string) => `But it says as well: ${beside} If that comes to the same, note it, and leave both as they are. Otherwise, decide which of the two is right, and change the other. Until then, a change is held to both.`
  /** Changes `handbook`: its numbers, with what it says in words left as it is. */
  const asks = (handbook: Handbook, changes: Partial<Handbook['bylaws']['changes']>): Handbook => {
    Object.assign(handbook.bylaws.changes, changes)
    return handbook
  }
  const { 'two meetings, and no days': twoMeetings, 'more than half of those there, reviewed first': reviewed, 'a quorum, and as many for it as make one': asMany, 'a longer notice, and most of everybody': longer } = IN_WORDS

  it('is found where a policy asks for less, whatever it is called, and not where it asks for as much or more', async () => {
    expect(await said(twoMeetings())).toEqual([`${ON_IT}: “${ON_IT}” has a change in front of the members for 56 days before they vote. “Amending the bylaws” doesn’t ask for that much time. ${orElse('It is discussed at a meeting before.')}`])
    expect(await compare(reviewed(), [])).toMatchObject({ findings: [], compared: expect.arrayContaining(['bylaws']) })
    // The one that the questions write asks for a quorum as well: nothing is less for that, and the checks have the rest of it.
    expect(await compare(asMany(), [])).toMatchObject({ findings: [], compared: expect.not.arrayContaining(['bylaws']) })
    // With most of everybody for it, it does without the notice, which the numbers don't.
    expect(await found(longer())).toEqual(['bylaws-ask-less notice'])
    expect(await found(asks(longer(), { withoutNotice: { numerator: 2, denominator: 3 } }))).toEqual([])
    expect(await found(asks(longer(), { withoutNotice: { numerator: 3, denominator: 4 } }))).toEqual(['bylaws-ask-less notice'])
  })

  it('is said of the votes, of how many take part, and of another organization, each by itself', async () => {
    const more = asks(reviewed(), { votes: { numerator: 2, denominator: 3, atLeast: true }, quorum: { numerator: 1, denominator: 2 } })
    expect(await said(more)).toEqual([
      `${ON_IT}: “${ON_IT}” has the vote count when at least 50% of those entitled to vote take part. “Amending the bylaws” would have it count with fewer. ${BOTH}`,
      `${ON_IT}: “${ON_IT}” takes at least two-thirds of the votes cast. “Amending the bylaws” would have a change pass with fewer. ${BOTH}`,
    ])
    const consent = 'Alder Street Trust'
    expect(await said(asks(longer(), { consent, withoutNotice: { numerator: 2, denominator: 3 } }))).toEqual([`${ON_IT}: “${ON_IT}” has ${consent} agree to a change as well, in writing. “Amending the bylaws” doesn’t ask for that. ${BOTH}`])
    // What a rule asks and no count says can be that agreement, by a name of its own.
    expect(await found(asks(reviewed(), { consent }))).toEqual([])
    // Of everybody there is more than of the votes: only the other way around is it less.
    expect(await found(asks(reviewed(), { votes: { numerator: 1, denominator: 2, atLeast: false, of: 'present' } }))).toEqual([])
    expect(await found(asks(twoMeetings(), { votes: { numerator: 3, denominator: 4, atLeast: true, of: 'present' } }))).toEqual(['bylaws-ask-less notice', 'bylaws-ask-less votes'])
  })

  it('is not found again once it is noted, until the numbers are others', async () => {
    const handbook = twoMeetings()
    const [finding] = await findingsIn(handbook)
    const note = noteOf(handbook, finding)
    expect(note).toMatchObject({ title: ON_IT, question: 'What does it take to change the bylaws?', policies: ['amending-the-bylaws'], finding: { id: 'bylaws-ask-less', in: 'amending-the-bylaws', routine: 'changing-the-bylaws', line: 'notice', asked: '56' } })
    handbook.inconsistencies = [note]
    expect(await compare(handbook, [])).toMatchObject({ findings: [], noted: 1 })
    expect(await found(asks(handbook, { noticeDays: 30 }))).toEqual(['bylaws-ask-less notice'])
    expect(await found(asks(handbook, { noticeDays: 0 }))).toEqual([])
  })

  it('is nothing before there are bylaws, or where only the one or the other says it', async () => {
    expect(await found(emptyHandbook('Test'))).toEqual([])
    expect(await found(RULED['two-thirds of the votes, with no policy on the bylaws']())).toEqual([])
  })
})

describe('what an organization above asks for', () => {
  const DATES: readonly Month[] = ['february', 'may', 'august', 'november']

  it('is held against the year by everybody that asks, and is taken off once it is noted', async () => {
    const trust = sponsor({ reports: DATES })
    const handbook = follows(answer(group({ year: 'all', month: 'january' }), { money: 'january' }), trust)
    const says = 'The treasurer’s report: Alder Street Trust wants a report on the money in February, May, August, and November. “The year” has none then. Start the reports in a month that has those among them, or add them.'
    expect(await said(handbook, [trust])).toEqual([says])
    const [finding] = await findingsIn(handbook, [trust])
    handbook.inconsistencies = [noteOf(handbook, finding)]
    expect(handbook.inconsistencies[0].finding).toEqual({ id: 'report-not-asked-month', in: POLICY, routine: 'money', line: 'money', of: 'trust', says: DATES, months: ['january', 'april', 'july', 'october'] })
    expect(await findingsIn(handbook, [trust])).toEqual([])
    // Another that asks for the same is another matter.
    const council = { ...sponsor({ reports: DATES }), id: 'council', name: 'The Tenants’ Council' }
    expect(await found(follows(handbook, council), [trust, council])).toEqual(['report-not-asked-month money'])
  })

  it('is said not to be known, where its documents are not here', async () => {
    const trust = sponsor({ reports: DATES })
    const handbook = follows(answer(group({ year: 'all', month: 'january' })), trust)
    const without = (await compare(handbook, [])).uncompared.find(({ about }) => about === 'reports')!
    expect(without).toEqual({ about: 'reports', standard: 'finances.fairgarden.org/policies/reports', why: ['not-here'], policies: [], of: { id: 'trust', name: 'Alder Street Trust' } })
    expect(uncomparedInEnglish(handbook, without)).toBe('The documents of Alder Street Trust are not here, so nobody could tell whether it wants a report on the money in some months, or sets your fiscal year.')
    expect((await compare(handbook, [trust])).uncompared.map(({ about }) => about)).not.toContain('reports')
    // They are, and say nothing of when it wants them.
    const silent = (await compare(handbook, [sponsor()])).uncompared.find(({ about }) => about === 'reports')!
    expect(uncomparedInEnglish(handbook, silent)).toBe('The documents of Alder Street Trust name no month that a program can read in which it wants a report on the money, so the months of yours could not be compared.')
    expect(toCompare(silent)).toBeUndefined()
  })

  it('has advice that can be followed in each month: who meets then, and where nobody does', async () => {
    const trust = sponsor({ reports: ['january', 'april', 'july', 'october'] })
    const handbook = basic(group({ year: 'all', votes: 'elect', often: 'every-two-months', month: 'january' }), 'leading', { leads: 'board', meets: 'monthly', 'same-day': 'no', week: 'fourth', day: 'friday', year: 'some', 'first-month': 'march', 'last-month': 'september' })
    expect([monthsMetBy(handbook, 'membership'), monthsMetBy(handbook, 'board')]).toEqual([
      ['january', 'march', 'may', 'july', 'september', 'november'],
      ['march', 'april', 'may', 'june', 'july', 'august', 'september'],
    ])
    follows(handbook, trust)
    // Whoever meets then is offered for what they can take of it, and the rest waits for a meeting.
    const asked = asks(withAsks(handbook, [trust]))
    const month = asked.find(({ id }) => id === 'money')!
    expect(month).toMatchObject({ value: 'january' })
    expect(unheldIn({ ...(month as Extract<typeof month, { kind: 'choice' }>).comesUp!, month: 'january' })?.ways[0]).toEqual({ value: 'taken', label: 'The Board of Directors takes it, in April. Nobody meets in October, so it comes up in November' })
    answer(handbook, { money: 'january', 'money-then': 'taken' })
    expect(lines(handbook).filter((line) => line.startsWith('money'))).toEqual(['money | membership | january july november', 'money-between | board | april | membership'])
    expect(await said(handbook, [trust])).toEqual(['The treasurer’s report: Alder Street Trust wants a report on the money in October. “The year” has none then. Nobody meets in October: ask Alder Street Trust whether November will do, or meet then as well.'])
    // And of one that had them all left to wait.
    answer(handbook, { money: 'january', 'money-then': 'later' })
    expect(await said(handbook, [trust])).toEqual([
      'The treasurer’s report: Alder Street Trust wants a report on the money in April and October. “The year” has none then. Give one to the Board of Directors in April. Nobody meets in October: ask Alder Street Trust whether November will do, or meet then as well.',
    ])
  })

  it('is its fiscal year too, after the organization’s own, and after its own budget’s', async () => {
    const trust = sponsor({ year: 'may' })
    const handbook = () => follows(group({ year: 'all', month: 'january' }), trust)
    const budget = (of: Handbook) => asks(withAsks(of, [trust])).find(({ id }) => id === 'budget')
    expect(budget(handbook())).toMatchObject({ value: 'april', note: expect.stringContaining('Alder Street Trust’s fiscal year begins in May, and yours with it.') })
    const late = answer(handbook(), { budget: 'june' })
    expect(await said(late, [trust])).toEqual(['The budget for the coming year: Alder Street Trust’s fiscal year begins in May, and yours with it. “The year” has the budget for it voted on in June, once it has begun. Move it to April, the last meeting before that.'])
    // Its own says otherwise.
    expect(await found(booksFrom(late, 'august'), [trust])).toEqual([])
    // It binds nobody that it doesn't say it does.
    const loose = sponsor({ year: 'may' })
    delete loose.handbook.policies['fiscal-year'].bindsFollowers
    expect(await found(follows(answer(group({ year: 'all', month: 'january' }), { budget: 'june' }), trust), [askingIn(loose)])).toEqual([])
  })
})

describe('that nothing was found', () => {
  it('is not said of what was found and noted: that is counted', async () => {
    const handbook = electIn(answer(group({ year: 'all', month: 'january' })), 'may')
    const both = await findingsIn(handbook)
    expect(both).toHaveLength(2)
    expect(await compare(handbook, [])).toMatchObject({ noted: 0 })
    handbook.inconsistencies = [noteOf(handbook, both[0])]
    expect(await compare(handbook, [])).toMatchObject({ findings: [both[1]], noted: 1 })
    handbook.inconsistencies.push(noteOf(handbook, both[1]))
    expect(await compare(handbook, [])).toMatchObject({ findings: [], noted: 2 })
    expect([0, 1, 2].map(nothingInEnglish)).toEqual([
      'They found nothing in that which doesn’t go together.',
      'They found nothing in that which doesn’t go together, beside the one that you have noted.',
      'They found nothing in that which doesn’t go together, beside the 2 that you have noted.',
    ])
  })
})

describe('what could not be compared', () => {
  it('is said with why, and what was compared is said too', async () => {
    const handbook = answer(group({ year: 'all', month: 'january' }))
    const all = await compare(handbook, [])
    expect(all).toMatchObject({ findings: [], compared: ['election', 'nominations', 'term', 'meetings'] })
    expect(comparedInEnglish(all.compared)).toBe('The checks compared the month of the election, the month of the nominations, the length of an officer’s term, and the months in which something comes before a meeting with those in which there is one.')
    expect(all.uncompared.map((one) => [uncomparedInEnglish(handbook, one), toCompare(one)])).toEqual([
      ['Nothing says when your fiscal year begins, so the month of the vote on the budget could not be compared.', undefined],
      ['No policy says by when the dues are paid, so the month in which the dues are renewed could not be compared.', 'It takes a policy that fills "membership.fairgarden.org/policies/dues-payment".'],
    ])
  })

  it('is a policy that has its month in its words alone, and a year that doesn’t say what a line is about', async () => {
    const handbook = answer(group({ year: 'all', month: 'january' }))
    const elects = standardsIn(handbook).get('meetings.fairgarden.org/policies/officer-elections')!
    elects.terms = elects.terms!.filter(({ id }) => id !== 'month')
    delete handbook.written
    const standard = 'meetings.fairgarden.org/policies/officer-elections'
    const [unread] = (await compare(handbook, [])).uncompared
    expect(unread).toEqual({ about: 'election', standard, why: ['unread'], policies: [elects.id] })
    expect(uncomparedInEnglish(handbook, unread)).toBe(`“${elects.title}” names no month that a program can read, so the year could not be held against it.`)
    const election = handbook.policies[POLICY].terms!.find(({ id }) => id === 'election')!
    if (election.type === 'schedule') delete election.agenda![0].about
    const [one] = (await compare(handbook, [])).uncompared
    expect(one).toEqual({ about: 'election', standard, why: ['no-line', 'unread'], policies: [elects.id] })
    expect(uncomparedInEnglish(handbook, one)).toBe(`“${elects.title}” names no month that a program can read, and nothing in the year says that it is the officers’ election, so the month of the election could not be compared.`)
    expect(toCompare(one)).toBe('It takes a term "month" in the policy and "about": "meetings.fairgarden.org/policies/officer-elections" on the line of an agenda.')
  })

  it('is how long a term is, where only its words say it', async () => {
    const handbook = settle(answer(group({ year: 'all', month: 'january' })), 'membership.fairgarden.org/policies/officers', [{ id: 'term', label: 'How long a term is', type: 'text', value: 'one year' }])
    const said = (await compare(handbook, [])).uncompared.find(({ about }) => about === 'term')!
    expect(uncomparedInEnglish(handbook, said)).toBe(`“${standardsIn(handbook).get('membership.fairgarden.org/policies/officers')!.title}” doesn’t say how long a term is as a number of years that a program can read, so the year could not be held against it.`)
  })

  it('is everything, where there is no year', async () => {
    const { uncompared, ...rest } = await compare(group(), [])
    expect(rest).toEqual({ findings: [], noted: 0, compared: [] })
    expect(uncompared).toEqual([{ about: 'year', why: ['no-line'], policies: [] }])
    expect(uncomparedInEnglish(group(), uncompared[0])).toBe('Nothing comes before a meeting by itself every year, so there was no year to compare your policies with.')
  })
})

/** What a bundle of the documents has it answer, built as a distribution builds one. */
const inBundle = async (handbook: Handbook): Promise<Comparison> => {
  const root = mkdtempSync(path.join(tmpdir(), 'procedure-consistent-'))
  try {
    cpSync(POLICIES, path.join(root, 'procedure'), { recursive: true })
    // No bundle of a distribution has them, and so none answers but this one.
    for (const file of FILES) cpSync(path.join(RULES, `${file}.rego`), path.join(root, 'procedure', `${file}.rego`))
    for (const [file, text] of folderOf(handbook)) {
      const at = path.join(root, 'policies', file)
      mkdirSync(path.dirname(at), { recursive: true })
      writeFileSync(at, text)
    }
    const { archive } = await buildBundle({
      layers: [
        { role: 'base', path: 'procedure', dir: path.join(root, 'procedure') },
        { role: 'organization', path: 'policies', dir: path.join(root, 'policies') },
      ],
      out: path.join(root, 'policies.tar.gz'),
      revision: 'test',
    })
    const { wasm } = await readBundle(archive, { allowUnsigned: true })
    const policy = await loadPolicy(wasm, memoryFor(wasm), BUILTINS)
    const [{ result }] = policy.evaluate(inputOf(handbook, []), ENTRYPOINT) as { result: Record<string, Comparison> }[]
    return result[namespaceOf(handbook.organization)]
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** In whatever order: each is a set there. */
const sorted = ({ findings, noted, compared, uncompared }: Comparison): Comparison => ({
  noted,
  findings: findings.toSorted((one, other) => (keyOf(one) < keyOf(other) ? -1 : 1)),
  compared: MATTERS.filter((matter) => compared.includes(matter)),
  uncompared: uncompared.toSorted((one, other) => (JSON.stringify(one) < JSON.stringify(other) ? -1 : 1)),
})

describe('made-up organizations', () => {
  const seeds = Array.from({ length: MANY }, (_, index) => index + 1)

  it('have the body in their words that their lines have', () => {
    let two = 0
    for (const seed of seeds) {
      const { handbook, one } = madeUp(seed)
      for (const step of ['written', 'written again']) {
        if (step === 'written again') answerAnyhow(handbook, one)
        const board = boardName(handbook.organization)
        const named = (text: string) => ({ board: text.includes(board), executive: /executive committee/i.test(text), 'committee:repairs-committee': text.includes('Repairs Committee') })
        const text = policyText(handbook.policies[POLICY] as never, handbook.organization)
        const agenda = businessOf(handbook).get(POLICY) ?? []
        for (const routine of new Set(agenda.map(({ routine: each }) => each))) {
          const its = agenda.filter((line) => line.routine === routine)
          const sentence = text.split('\n').find((line) => line.startsWith(`- ${its[0].title}: `))!
          const bodies = new Set<string>(its.map(({ body }) => body))
          expect(named(sentence), `organization ${seed}, ${step}: ${sentence}`).toEqual({ board: bodies.has('board'), executive: bodies.has('executive'), 'committee:repairs-committee': bodies.has('committee:repairs-committee') || its.some(({ to }) => to !== undefined) })
          if (bodies.has('board') && handbook.organization.leads === 'both') two += 1
        }
      }
    }
    expect(two).toBeGreaterThan(0)
  }, 60_000)

  it('have each thing before a body in the months that it doesn’t meet in, or for the members in those that they do, whatever changes around it', async () => {
    const times = new Map<string, number>()
    for (const seed of seeds) {
      const { handbook, one } = madeUp(seed)
      const changes: [string, () => unknown][] = [
        ['as it is written', () => undefined],
        ['another season', () => basic(handbook, 'meetings', one([{ year: 'all' }, { year: 'some', 'first-month': one(MONTHS), 'last-month': one(MONTHS) }]))],
        ['another month for the election', () => electIn(handbook, one(MONTHS))],
        ['another month for the books', () => booksFrom(handbook, one(MONTHS))],
        ['another board', () => meetInSome(handbook, one)],
      ]
      for (const [what, change] of changes) {
        change()
        const where = `organization ${seed}, ${what}`
        const findings = await findingsIn(handbook)
        const have = (id: string) => findings.filter((finding) => finding.id === id).map(({ in: at, line, months }) => `${at}/${line}: ${months?.join(' ')}`).toSorted()
        const business = [...businessOf(handbook)].flatMap(([policy, its]) => its.map((line) => ({ policy, ...line })))
        const wrong = (test: (line: (typeof business)[number]) => Month[] | undefined) => business.flatMap((line) => (line.as !== 'task' && line.months && test(line)?.length ? [`${line.policy}/${line.id}: ${test(line)!.join(' ')}`] : [])).toSorted()
        expect(have('nobody-meets'), where).toEqual(wrong(({ body, months }) => { const met = monthsMetBy(handbook, body); return months!.length < 12 && met?.length ? months!.filter((month) => !met.includes(month)) : [] }))
        expect(have('met-after-all'), where).toEqual(wrong((line) => (line.for === 'membership' ? line.months!.filter((month) => monthsMetBy(handbook, 'membership')?.includes(month)) : [])))
        const elected = standardsIn(handbook).get('meetings.fairgarden.org/policies/officer-elections')?.terms?.find(({ id }) => id === 'month') as { value: Month } | undefined
        expect(have('election-month'), where).toEqual(wrong(({ about, months }) => (about === 'meetings.fairgarden.org/policies/officer-elections' && elected ? months!.filter((month) => month !== elected.value) : [])))
        for (const finding of findings) {
          times.set(finding.id, (times.get(finding.id) ?? 0) + 1)
          const { what: says, todo } = wordsOf(handbook, finding)
          expect(`${says} ${todo}`, where).not.toMatch(/undefined|null|\bin \.|\bin or\b|  /)
        }
      }
    }
    // Each of these comes about, so what is held to is not nothing.
    for (const id of ['nobody-meets', 'met-after-all', 'election-month', 'nominations-month', 'budget-late']) expect(times.get(id) ?? 0, id).toBeGreaterThan(0)
  }, 120_000)

  it('have what their questions ask about found, and nothing that they don’t', async () => {
    for (const seed of seeds) {
      const { handbook, one } = madeUp(seed)
      basic(handbook, 'meetings', { year: 'some', 'first-month': one(MONTHS), 'last-month': one(MONTHS) })
      const questions = asks(handbook)
      const asked = questions.flatMap((question) => {
        if (question.kind !== 'choice' || !question.comesUp?.meets) return []
        const unheld = unheldIn({ ...question.comesUp, month: question.value })
        return unheld?.again ? [question.id] : []
      })
      const back = (await findingsIn(handbook)).filter(({ id }) => id === 'met-after-all').map(({ routine }) => routine)
      // One that has another month by now, as with the bylaws', is asked of that.
      for (const id of asked) expect(back, `organization ${seed}`).toContain(id)
    }
  }, 60_000)

  it('are asked as the bundle of their documents would be', async () => {
    for (const seed of seeds.slice(0, 6)) {
      const { handbook, one } = madeUp(seed)
      basic(handbook, 'meetings', { year: 'all' })
      electIn(handbook, one(MONTHS))
      booksFrom(handbook, one(MONTHS))
      expect(sorted(await inBundle(handbook)), `organization ${seed}`).toEqual(sorted(await compare(handbook, [])))
      expect(Object.keys(dataOf(handbook))).toEqual(['handbook', 'org'])
    }
  }, 120_000)
})

describe('two bodies that act for the members', () => {
  const both = (given = {}) => basic(group({ month: 'october', ...given }), 'leading', { leads: 'both' })

  it('has the board take what falls in a month without a meeting of the members', () => {
    const handbook = answer(both())
    expect(lines(handbook)).toContain('money-between | board | january | membership')
    expect(lines(handbook)).toContain('insurance | board | december')
    const text = policyText(handbook.policies[POLICY] as never, handbook.organization)
    expect(text).toContain('and in January to the Board of Directors')
    expect(text).not.toMatch(/executive committee/i)
  })

  it('and the executive committee only in a month in which the board doesn’t meet either', () => {
    const handbook = both()
    settle(handbook, 'meetings.fairgarden.org/policies/when-the-board-meets', [{ id: 'months', label: 'The months', type: 'months', value: ['february', 'june', 'october'] }])
    answer(handbook, { money: 'february', 'money-then': 'taken' })
    expect(lines(handbook).filter((line) => line.startsWith('money'))).toEqual(['money | membership | may august', 'money-between | board | february | membership', 'money-between-2 | executive | november | membership'])
    expect(policyText(handbook.policies[POLICY] as never, handbook.organization)).toContain('every year in May and August, reported on at the members’ meeting, and in February to the Board of Directors and in November to the executive committee')
  })

  it('asks who takes over from a body that is given up, and drops nothing', () => {
    const row = (what: string, before: string) => ({ what, often: 'year', month: 'may', before, done: 'motion' })
    const handbook = answer(both(), { others: [row('The plan for the building', 'board')] })
    setLeads(handbook, { leads: 'executive' })
    const others = asks(handbook).find(({ id }) => id === 'others')
    expect(others?.kind === 'rows' && others.value).toEqual([expect.objectContaining({ what: 'The plan for the building', before: 'board' })])
    expect(others?.kind === 'rows' && others.columns.find(({ id }) => id === 'before')!.options!.find(({ value }) => value === 'board')).toMatchObject({ gone: true, label: 'A board’s: none any more' })
    expect(() => answer(handbook)).toThrow(expect.objectContaining({ lacking: [{ question: 'others', row: 0, column: 'before', why: 'gone' }] }))
    answer(handbook, { others: [row('The plan for the building', 'executive')] })
    expect(lines(handbook)).toContain('the-plan-for-the-building | executive | may')
  })
})

describe('where it is said', () => {
  const SAYS = 'The election of the officers: Your bylaws hold the election in May. “The year” has it in October. Your bylaws come first: move it to May in “The year”, or change what they say.'
  const moved = () => electIn(answer(group({ month: 'october' }), { elections: 'october' }), 'may')

  it('is the check of a folder, which ends as it would without it', async () => {
    const out = mkdtempSync(path.join(tmpdir(), 'procedure-consistent-'))
    try {
      const ask = (name: string, handbook: Handbook) => {
        exportHandbook(handbook, path.join(out, name))
        // With a folder of its own for data: it asks no database, and is not to find anybody's.
        const { status, stdout, stderr } = spawnSync(process.execPath, ['lib/cli.ts', 'handbook', 'check', path.join(out, name)], { cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8', env: { ...process.env, FG_PROCEDURE_DATA_DIR: path.join(out, 'data') } })
        expect(status, stderr).toBe(0)
        return stdout
      }
      const text = ask('moved', moved())
      expect(text).toMatch(/^\d+ policies, \d+ examples: each does what it says\.\n\nThe checks compared the month of the election, .* These don’t go together:\n/)
      // With what a note of it has to have, or it would be found again.
      expect(text).toContain(`and ${POLICY}: ${SAYS}\n  finding: {"id":"election-month","in":"${POLICY}","routine":"election","line":"election","says":["may"],"months":["october"]}\n`)
      const some = moved()
      const all = await findingsIn(some)
      some.inconsistencies = all.map((finding) => noteOf(some, finding))
      expect(ask('noted', some)).toContain(`They found nothing in that which doesn’t go together, beside the ${all.length} that you have noted.\n`)
      some.inconsistencies = [noteOf(some, all[0])]
      expect(ask('noted-in-part', some)).toContain(' These don’t go together, beside the one that you have noted:\n')
      expect(ask('no-year', group())).toMatch(/: each does what it says\.\n\nNothing comes before a meeting by itself every year, so there was no year to compare your policies with\.\n$/)
      const agreed = ask('agreed', answer(group({ month: 'october' })))
      expect(agreed).toContain('They found nothing in that which doesn’t go together.\n')
      expect(agreed).toContain('\nNot compared, so nobody knows whether these go together:\n- Nothing says when your fiscal year begins, ')
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })

  it('is what an AI agent is told, to raise and not to settle', async () => {
    const handbook = moved()
    const inconsistent = (await findingsIn(handbook)).map((finding) => ({ says: findingInEnglish(handbook, finding), finding: notedFrom(finding) }))
    expect(inconsistent.map(({ says }) => says)).toContain(SAYS)
    const told = { today: '2026-12-29' }
    const draft = { title: 'The year', summary: '', inReview: false, effectiveOn: null }
    const [NOT_SETTLED, NOTE_IT] = ['do not pick a side for us.', 'The checks found these, which nobody has noted.']
    const asking = askingPrompt(handbook, told, { inconsistent })
    expect(asking).toContain(NOT_SETTLED)
    expect(asking).toContain(`\n- ${SAYS}`)
    const drafting = draftingPrompt(handbook, told, { draft, base: 'f00', current: handbook, inconsistent })
    expect(drafting).toContain(NOT_SETTLED)
    expect(drafting).toContain(`\n- ${SAYS}`)
    const review = draftingPrompt(handbook, told, { draft, base: 'f00', current: handbook, purpose: 'review', inconsistent })
    expect(review).toContain(NOTE_IT)
    // With what a note of it has to have, or it would be found again.
    expect(review).toContain(`\n- ${SAYS} "finding": {"id":"election-month","in":"${POLICY}","routine":"election","line":"election","says":["may"],"months":["october"]}\n`)
    expect(askingPrompt(handbook, told)).not.toContain('does not go together')
    expect(draftingPrompt(handbook, told, { draft, base: 'f00', current: handbook, purpose: 'review' })).not.toContain(NOTE_IT)
  })
})

describe('what a meeting decided about the year', () => {
  const value = (handbook: Handbook, id: string) => settingIn(handbook, `${POLICY}/${id}`)?.value

  it('stays to be decided when the season changes, and says why where it isn’t', () => {
    const handbook = answer(group({ month: 'october' }))
    const before = settingsIn(handbook).filter(({ policy }) => policy === POLICY)
    expect(before.map(({ id }) => id)).toContain(`${POLICY}/money-then`)
    expect(before.map(({ label }) => label)).toContain('The treasurer’s report: what if the members don’t meet in that month?')
    basic(handbook, 'meetings', { year: 'some', 'first-month': 'april', 'last-month': 'october' })
    expect(settingsIn(handbook).filter(({ policy }) => policy === POLICY).map(({ id }) => id)).toEqual(expect.arrayContaining(before.map(({ id }) => id)))
    // They meet all year: there is nothing left to say of a month without a meeting.
    const all = answer(basic(answer(group({ month: 'october' })), 'meetings', { year: 'all' }), { 'money-then': 'back' })
    expect(value(all, 'money-then')).toBeUndefined()
    expect(whyNotAlone(all, `${POLICY}/money-then`)).toBe('“The treasurer’s report: what if the members don’t meet in that month?” is not asked now: there is a meeting in each of its months.')
    expect(whyNotAlone(all, `${POLICY}/nothing`)).toBeUndefined()
    expect(whyNotAlone(all, 'nothing/at-all')).toBeUndefined()
    ;(all.policies[POLICY] as { text: string }).text += ' And we keep to it.'
    expect(whyNotAlone(all, `${POLICY}/dues`)).toBe('“The year” has been changed by hand since it was written from its questions, and “When are the dues renewed?” is not a value of it any more. What it says now can be changed in a draft.')
  })

  it('is what the documents say, and not what was picked', () => {
    const then = answer(group({ month: 'october' }), { dues: 'april' })
    expect(isSet(then, `${POLICY}/dues`, 'april', then)).toBe(true)
    // Nobody meets in April any more, and it was left to wait.
    const now = answer(basic(structuredClone(then), 'meetings', { year: 'some', 'first-month': 'may', 'last-month': 'october' }), { 'dues-then': 'later' })
    expect(lines(now)).toContain('dues | membership | may')
    expect(isSet(now, `${POLICY}/dues`, 'april', then)).toBe(false)
    // Every three months from April is that still, whoever has the one in January.
    const reports = answer(group({ month: 'october' }), { money: 'april', 'money-then': 'taken' })
    const later = answer(structuredClone(reports), { 'money-then': 'later' })
    expect(lines(later)).toContain('money | membership | march april july october')
    expect(isSet(later, `${POLICY}/money`, 'april', reports)).toBe(true)
  })
})
