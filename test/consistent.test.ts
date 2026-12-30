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
import { ENTRYPOINT, GOES_BY } from '../lib/handbook/consistent-rules.ts'
import { dataOf, findingInEnglish, findingsIn, keyOf, noteOf, wordsOf, type Finding } from '../lib/handbook/consistent.ts'
import { policyText } from '../lib/handbook/english.ts'
import { memoryFor } from '../lib/handbook/evaluate.ts'
import { folderOf } from '../lib/handbook/folder.ts'
import { monthsMetBy } from '../lib/handbook/meeting-days.ts'
import { emptyHandbook, MONTHS, namespaceOf, type Handbook, type Month } from '../lib/handbook/model.ts'
import { isSet, settingIn, settingsIn, whyNotAlone } from '../lib/handbook/settings.ts'
import { standardsIn } from '../lib/handbook/standards.ts'
import { businessOf } from '../lib/handbook/the-year.ts'
import { runOpa } from './handbook/fixtures.ts'
import { answering } from './helpers/answering.ts'
import { answer, answerAnyhow, asks, basic, booksFrom, electIn, group, madeUp, meetInSome, settle, YEAR } from './helpers/organizations.ts'

/** Whether an organization's policies agree with one another: `lib/handbook/rules/consistent.rego`, how it is asked, and what is said of what it finds. */

const POLICIES = path.resolve(import.meta.dirname, '../policies')
const RULES = path.resolve(import.meta.dirname, '../lib/handbook/rules')
const POLICY = 'the-year'
const MANY = Number(process.env.ORGANIZATIONS ?? 60)
const kinds = (findings: readonly Finding[]) => findings.map(({ id, line }) => `${id} ${line}`)
const found = async (handbook: Handbook) => kinds(await findingsIn(handbook))
const said = async (handbook: Handbook) => (await findingsIn(handbook)).map((finding) => findingInEnglish(handbook, finding))
const lines = (handbook: Handbook, id = POLICY) => (businessOf(handbook).get(id) ?? []).map(({ id: line, body, months, for: whose }) => [line, body, months?.join(' '), ...(whose ? [whose] : [])].join(' | '))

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
    // Its question has the bylaws' month from then on, and both agree once it is answered.
    expect(asks(handbook).find(({ id }) => id === 'election')).toMatchObject({ value: 'may', note: expect.stringContaining('Your bylaws hold it in May.') })
    expect(await found(answer(handbook))).toEqual([])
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
    expect(asks(handbook).find(({ id }) => id === 'budget')).toMatchObject({ value: 'june', note: expect.stringContaining('Yours begins in July.') })
    expect(await found(answer(handbook))).toEqual([])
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
    // One at a time: each is taken off by itself, but for what is about the same month of the same two.
    const plans = before.find(({ line }) => line === 'the-winter-plans')!
    const note = noteOf(handbook, plans)
    expect(note).toEqual({ id: 'the-winter-plans', title: 'The winter plans', question: 'Who takes it in a month without a meeting?', says: expect.stringContaining('The members don’t meet in November. It would wait until January.'), policies: plans.policies })
    handbook.inconsistencies = [note]
    expect(await found(handbook)).toEqual(['election-month election', 'nominations-month nominations', 'nobody-meets budget', 'nobody-meets nominations'])
    handbook.inconsistencies.push(noteOf(handbook, before.find(({ id }) => id === 'election-month')!))
    expect(await found(handbook)).toEqual(['nobody-meets budget', 'nobody-meets nominations'])
  })

  it('stops nothing, and is said with the rest of what is worth a thought', async () => {
    const handbook = electIn(answer(group({ year: 'all', month: 'january' })), 'may')
    const { report } = await check(handbook)
    expect(report.passed).toBe(true)
    expect(report.problems.filter(({ code }) => code === 'policies-inconsistent').map(({ level, about, what, finding }) => [level, about, what, finding?.id])).toEqual([
      ['advice', { kind: 'policy', id: POLICY }, 'The election of the officers', 'election-month'],
      ['advice', { kind: 'policy', id: POLICY }, 'Nominations for the officers', 'nominations-month'],
    ])
  })
})

/** What a bundle of the documents has it find, built as a distribution builds one. */
const inBundle = async (handbook: Handbook): Promise<Finding[]> => {
  const root = mkdtempSync(path.join(tmpdir(), 'procedure-consistent-'))
  try {
    cpSync(POLICIES, path.join(root, 'procedure'), { recursive: true })
    // No bundle of a distribution has it, and so none answers it but this one.
    cpSync(path.join(RULES, 'consistent.rego'), path.join(root, 'procedure', 'consistent.rego'))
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
    const [{ result }] = policy.evaluate({}, ENTRYPOINT) as { result: Record<string, Finding[]> }[]
    return result[namespaceOf(handbook.organization)] ?? []
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** In whatever order: they are a set there. */
const sorted = (findings: readonly Finding[]) => findings.toSorted((one, other) => (keyOf(one) < keyOf(other) ? -1 : 1))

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
        expect(have('election-month'), where).toEqual(wrong(({ as, body, title, months }) => (as === 'election' && body === 'membership' && /officers/.test(title) && elected && months!.some((month) => month !== elected.value) ? months : [])))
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
      expect(sorted(await inBundle(handbook)), `organization ${seed}`).toEqual(sorted(await findingsIn(handbook)))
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

  it('is the check of a folder, which ends as it would without it', () => {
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
      expect(text).toContain(`and ${POLICY}: ${SAYS}\n`)
      expect(text).toMatch(/all as they should be\.\n$/)
      expect(ask('agreed', answer(group({ month: 'october' })))).toMatch(/^\d+ policies, \d+ examples: all as they should be\.\n$/)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })

  it('is what an AI agent is told, to raise and not to settle', async () => {
    const handbook = moved()
    const inconsistent = await said(handbook)
    expect(inconsistent).toContain(SAYS)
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
    expect(review).toContain(`\n- ${SAYS}`)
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
