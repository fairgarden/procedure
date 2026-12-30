import { describe, expect, it } from 'vitest'
import { BASICS, buildBasic, readAnswers, standingIn, usualAnswers, type Basic, type Question } from '../lib/handbook/basics.ts'
import { check } from '../lib/handbook/checks.ts'
import { decides, emptyHandbook, Handbook as HandbookSchema, type Handbook } from '../lib/handbook/model.ts'
import { votesOutsideMeeting } from '../lib/handbook/placement.ts'
import { formFor, questionsIn } from '../lib/handbook/checklist.ts'
import { addStarter, STARTERS } from '../lib/handbook/starters.ts'
import { addCommittee } from '../lib/forms/outline.ts'
import { answering } from './helpers/answering.ts'
import './handbook/fixtures.ts'

/**
 * The basics: whatever a group answers, what they write has to be something
 * it could adopt as it is. Every check passes, every example gives the answer
 * it expects, answering again replaces what was written, and they sit beside
 * the library's starters without making two of anything.
 */

/** What a group still has to say for itself: which committee looks after each chapter, and its time zone. */
/** And, for answers at random, that somebody they name is nobody here. */
const ALLOWED_ADVICE = new Set(['chapter-unowned', 'organization-without-time-zone', 'who-is-nobody'])

type Given = Record<string, unknown>

/** The usual answers, with some changed. Numbers are given as a form gives them: as text. */
const answersFor = (basic: Basic, changed: Given = {}) =>
  readAnswers(basic.questions, (id) => {
    if (Object.hasOwn(changed, id)) return changed[id]
    const question = basic.questions.find((candidate) => candidate.id === id)!
    return question.kind === 'number' ? String(question.value) : question.value
  })

const buildAll = (given: Record<string, Given> = {}, handbook = emptyHandbook('Test')): Handbook => {
  for (const basic of BASICS) buildBasic(handbook, basic, answersFor(basic, given[basic.id]))
  return handbook
}

/** Every starter as it is, but for the dues: once there is a year, their questions start from the month it has them in. */
const addAll = (handbook: Handbook): void => {
  for (const starter of STARTERS) {
    const form = starter.id === 'dues-each-year' ? formFor(starter)! : undefined
    if (form) form.build(handbook, answering(questionsIn(handbook, form)))
    else addStarter(handbook, starter.id)
  }
}

const verify = async (handbook: Handbook, built: readonly Basic[], what: string, allowed: ReadonlySet<string> = ALLOWED_ADVICE) => {
  const parsed = HandbookSchema.safeParse(handbook)
  expect(parsed.success ? [] : parsed.error.issues, `${what} is a valid handbook`).toEqual([])
  const { report } = await check(handbook)
  expect(report.problems.filter((problem) => problem.level === 'error' || !allowed.has(problem.code)), what).toEqual([])
  expect(report.compiler, what).toBeNull()
  expect(report.examples.filter(({ passed }) => !passed), what).toEqual([])
  expect(report.examples.length, what).toBe(Object.values(handbook.policies).filter(decides).reduce((sum, policy) => sum + policy.examples.length, 0))
  expect(report.passed, what).toBe(true)
  for (const policy of Object.values(handbook.policies)) {
    // Whether anybody may is what this one is for, and it is in the bylaws.
    if (!['meeting-from-elsewhere', 'voting-before-a-meeting'].includes(policy.id)) expect(votesOutsideMeeting(policy), `${what}: ${policy.id}`).toBe(false)
  }
  for (const basic of built) expect(standingIn(handbook, basic), `${what}: ${basic.id}`).toBe('settled')
}

/** Nothing written twice: no two articles, chapters, sections, policies or procedures of one name, and each policy in one place. */
const noTwoOfOneThing = (handbook: Handbook, what: string) => {
  const once = (names: string[], kind: string) => expect(names.filter((name, index) => names.indexOf(name) !== index), `${what}: ${kind}`).toEqual([])
  once(handbook.bylaws.articles.map(({ title }) => title), 'articles')
  once(handbook.pnp.chapters.map(({ title }) => title), 'chapters')
  once(handbook.bylaws.articles.flatMap(({ sections }) => sections.map(({ title }) => title)), 'sections')
  once(Object.values(handbook.policies).map(({ title }) => title), 'policies')
  once(Object.values(handbook.procedures).map(({ title }) => title), 'procedures')
  once(Object.values(handbook.positions).map(({ title }) => title), 'positions')
  for (const id of Object.keys(handbook.policies)) {
    const places =
      handbook.bylaws.articles.flatMap(({ sections }) => sections).filter(({ policy }) => policy === id).length +
      handbook.pnp.chapters.flatMap(({ policies }) => policies).filter((policy) => policy === id).length
    expect(places, `${what}: ${id}`).toBe(1)
  }
}

/** Each way a question can be answered that matters: every option, the ends of every number, and so on. */
const variations = (question: Question): unknown[] => {
  switch (question.kind) {
    case 'choice':
      return question.options.map(({ value }) => value)
    case 'several':
      return [[], ...question.options.map(({ value }) => [value]), question.options.map(({ value }) => value)]
    case 'number':
      return [String(question.min), String(question.max)]
    case 'time':
      return ['00:00', '12:00', '23:45', 'half past six']
    case 'text':
      return ['', 'Something else, in their own words: quotes ", colons: and all.']
    case 'rows':
      return [
        [],
        [{ title: 'Coordinator', duties: '' }],
        Array.from({ length: question.most }, (_, index) => ({ title: `Steward ${index + 1}`, duties: `Looks after part ${index + 1}.` })),
        [
          { title: 'Chair', duties: 'Runs the meetings.' },
          { title: 'Chair', duties: 'Runs the other meetings.' },
        ],
      ]
  }
}

describe('the basics', () => {
  it('are each a few plain questions, with something to go on when written from nothing', () => {
    expect(new Set(BASICS.map(({ id }) => id)).size).toBe(BASICS.length)
    for (const basic of BASICS) {
      expect(basic.questions.length, basic.id).toBeGreaterThanOrEqual(3)
      // Asked at once, that is: some only come up with another's answer. A meeting has a day, a time, whether it is all year, and who runs it.
      expect(basic.questions.filter(({ when }) => !when).length, basic.id).toBeLessThanOrEqual(basic.id === 'meetings' ? 10 : 8)
      for (const { when } of basic.questions) {
        const about = when && basic.questions.find(({ id }) => id === when.question)
        if (when) expect((about?.kind === 'choice' || about?.kind === 'several') && when.is.every((value) => about.options.some((option) => option.value === value)), basic.id).toBe(true)
      }
      expect(new Set(basic.questions.map(({ id }) => id)).size, basic.id).toBe(basic.questions.length)
      expect(basic.prompts.length, basic.id).toBeGreaterThanOrEqual(4)
      expect(basic.prompts.length, basic.id).toBeLessThanOrEqual(6)
      expect(basic.asks, basic.id).toMatch(/^[^.?]+\?$/)
      expect(basic.policies.length, basic.id).toBeGreaterThan(0)
    }
  })

  it.each(BASICS.map((basic) => [basic.id, basic] as const))('as usually answered, can be adopted on its own: %s', async (_, basic) => {
    const handbook = emptyHandbook('Test')
    buildBasic(handbook, basic, usualAnswers(basic.questions))
    await verify(handbook, [basic], basic.id)
    const before = structuredClone(handbook)
    buildBasic(handbook, basic, usualAnswers(basic.questions))
    expect(handbook).toEqual(before)
  })

  it.each(BASICS.map((basic) => [basic.id, basic] as const))('holds whatever is answered to each question: %s', async (_, basic) => {
    for (const question of basic.questions) {
      for (const value of variations(question)) {
        const what = `${basic.id}.${question.id} = ${JSON.stringify(value)}`
        const handbook = emptyHandbook('Test')
        buildBasic(handbook, basic, answersFor(basic, { [question.id]: value }))
        await verify(handbook, [basic], what)
      }
    }
  }, 120_000)

  it('can all be adopted together as usually answered, and with them every starter', async () => {
    const handbook = buildAll()
    await verify(handbook, BASICS, 'every basic')
    noTwoOfOneThing(handbook, 'every basic')
    addAll(handbook)
    // With the whole library, the bylaws run long, as no group's would.
    await verify(handbook, BASICS, 'every basic, then every starter', new Set([...ALLOWED_ADVICE, 'bylaws-long']))
    noTwoOfOneThing(handbook, 'every basic, then every starter')
  })

  it('can be adopted after every starter, without writing anything twice', async () => {
    const handbook = emptyHandbook('Test')
    addAll(handbook)
    buildAll({}, handbook)
    // With the whole library, the bylaws run long, as no group's would.
    await verify(handbook, BASICS, 'every starter, then every basic', new Set([...ALLOWED_ADVICE, 'bylaws-long']))
    noTwoOfOneThing(handbook, 'every starter, then every basic')
  })

  it('go by Robert’s Rules unless somebody picks otherwise, and say which answer that is', () => {
    let marked = 0
    for (const basic of BASICS) {
      for (const question of basic.questions) {
        if (question.kind !== 'choice') continue
        const standard = question.options.filter((option) => option.standard)
        expect(standard.length, `${basic.id}.${question.id}`).toBeLessThanOrEqual(1)
        if (standard.length === 0 || question.when) continue
        marked += 1
        expect(question.value, `${basic.id}.${question.id}`).toBe(standard[0].value)
      }
    }
    expect(marked).toBeGreaterThan(20)
  })

  it('come in the order a set of bylaws has them, however they are answered', () => {
    const titles = (handbook: Handbook) => handbook.bylaws.articles.map(({ title }) => title)
    const handbook = emptyHandbook('Test')
    for (const basic of [...BASICS].reverse()) buildBasic(handbook, basic, answersFor(basic))
    expect(titles(handbook)).toEqual(titles(buildAll()))
    expect(titles(handbook)).toEqual([
      'Name and purpose',
      'Membership',
      'Officers',
      'Meetings',
      'Between the members’ meetings',
      'Committees',
      'Grievances',
      'Dividing or ending the group',
      'Rules of order',
      'About these bylaws',
    ])
    // One of the group's own stays where the group put it.
    const own = emptyHandbook('Test')
    own.bylaws.articles.push({ id: 'our-story', title: 'Our story', sections: [] })
    buildAll({}, own)
    expect(titles(own)[0]).toBe('Our story')
  })

  it('write the officers there are, and only those, however often they are answered', () => {
    const [officers, leading] = ['officers', 'leading'].map((id) => BASICS.find((basic) => basic.id === id)!)
    const handbook = emptyHandbook('Test')
    buildBasic(handbook, officers, answersFor(officers))
    expect(Object.keys(handbook.positions).sort()).toEqual(['president', 'secretary', 'treasurer', 'vice-president'])
    expect(handbook.positions.secretary).toMatchObject({ title: 'Secretary', chosen: 'elected', on: ['officers', 'executive'], covers: 'officers' })

    buildBasic(
      handbook,
      officers,
      answersFor(officers, {
        offices: [
          { title: 'Coordinator', duties: 'Runs the meetings.' },
          { title: 'Treasurer', duties: 'Keeps the books.' },
          { title: 'Outreach Lead', duties: '' },
        ],
      })
    )
    buildBasic(handbook, leading, answersFor(leading, { seated: ['at-large'], executive: 'Council' }))
    expect(Object.keys(handbook.positions).sort()).toEqual(['coordinator', 'member-at-large', 'outreach-lead', 'treasurer'])
    expect(handbook.positions['member-at-large']).toMatchObject({ on: ['executive'], chosen: 'elected' })
    expect(handbook.positions.treasurer.duties).toBe('Keeps the books.')
    expect(handbook.organization.executive).toBe('Council')
    const acting = handbook.policies['acting-between-meetings']
    expect(acting.kind === 'statement' && acting.text).toMatch(/are the Council\./)
    expect(JSON.stringify(handbook.policies['the-officers'])).not.toMatch(/President/)

    buildBasic(handbook, officers, answersFor(officers, { offices: [] }))
    buildBasic(handbook, leading, answersFor(leading, { seated: [] }))
    expect(handbook.positions).toEqual({})
    expect(handbook.organization).not.toHaveProperty('executive')
  })

  it('write an officer again as the one they were, by their title, whatever the order', () => {
    const officers = BASICS.find(({ id }) => id === 'officers')!
    const rows = (titles: string[]) => answersFor(officers, { offices: titles.map((title) => ({ title, duties: '' })) })
    /** Who heads the committee and signs for the organization, once the officers are answered again. */
    const again = (first: string[], head: string, then: string[]) => {
      const handbook = emptyHandbook('Test')
      addCommittee(handbook, 'Garden Committee')
      buildBasic(handbook, officers, rows(first))
      const theirs = Object.values(handbook.positions).find(({ title }) => title === head)!
      theirs.on.push('committee:garden-committee')
      theirs.signs = true
      const committee = handbook.committees['garden-committee']
      committee.head = theirs.id
      buildBasic(handbook, officers, rows(then))
      const now = Object.values(handbook.positions).filter(({ covers }) => covers === 'officers')
      expect(now.map(({ title }) => title)).toEqual(then)
      // The rule that lists them has each by the id it is kept under.
      const list = handbook.policies['the-officers'].terms!.find(({ id }) => id === 'offices')!
      expect(list.type === 'list' && list.value.map(({ id }) => id)).toEqual(now.map(({ id }) => id))
      return {
        heads: Object.hasOwn(handbook.positions, committee.head) ? handbook.positions[committee.head].title : undefined,
        seated: now.filter(({ on }) => on.includes('committee:garden-committee')).map(({ title }) => title),
        signs: now.filter(({ signs }) => signs).map(({ title }) => title),
      }
    }
    const still = (title: string) => ({ heads: title, seated: [title], signs: [title] })
    const nobody = { heads: undefined, seated: [], signs: [] }
    expect(again(['主席', '会计'], '主席', ['会计', '主席'])).toEqual(still('主席'))
    expect(again(['主席', '会计', '秘书'], '会计', ['主席', '副主席', '会计', '秘书'])).toEqual(still('会计'))
    expect(again(['Председатель', 'Казначей'], 'Председатель', ['Почётный председатель', 'ПРЕДСЕДАТЕЛЬ', 'Казначей'])).toEqual(still('ПРЕДСЕДАТЕЛЬ'))
    expect(again(['1. Vorsitzender', '2. Vorsitzender'], '1. Vorsitzender', ['2. Vorsitzender', '1. Vorsitzender'])).toEqual(still('1. Vorsitzender'))
    expect(again(['President', 'Treasurer'], 'President', ['Treasurer', 'President'])).toEqual(still('President'))
    // Whoever was taken out has nobody in their place, and neither has a title that was changed.
    expect(again(['主席', '副主席', '会计'], '副主席', ['主席', '会计'])).toEqual(nobody)
    expect(again(['主席', '会计'], '主席', ['会长', '会计'])).toEqual(nobody)
    expect(again(['1. Vorsitzender', '2. Vorsitzender'], '1. Vorsitzender', ['3. Vorsitzender', '2. Vorsitzender'])).toEqual(nobody)
    expect(again(['President', 'Treasurer'], 'President', ['Chair', 'Treasurer'])).toEqual(nobody)
  })

  it('take away a rule another answer wrote, unless a procedure turns on it', () => {
    const conflicts = BASICS.find(({ id }) => id === 'conflicts-of-interest')!
    const handbook = emptyHandbook('Test')
    buildBasic(handbook, conflicts, answersFor(conflicts, { step: 'leave' }))
    expect(handbook.policies).toHaveProperty('taking-part-in-a-decision')
    buildBasic(handbook, conflicts, answersFor(conflicts))
    expect(handbook.policies).not.toHaveProperty('taking-part-in-a-decision')
    expect(handbook.bylaws.articles[0].sections.map(({ id }) => id)).toEqual(['conflicts-of-interest'])
    addStarter(handbook, 'conflicts-of-interest')
    buildBasic(handbook, conflicts, answersFor(conflicts))
    expect(handbook.policies).toHaveProperty('taking-part-in-a-decision')
  })

  it('answered again, replace what they wrote rather than adding to it', async () => {
    const random = seeded(7)
    for (let round = 0; round < 5; round += 1) {
      const [first, second] = [randomAnswers(random), randomAnswers(random)]
      const again = buildAll(second, buildAll(first))
      const fresh = buildAll(second)
      // A name left empty keeps the one there was.
      again.organization.name = fresh.organization.name
      // So does how many directors there can be, for a board that decides alone again one day.
      const [kept, asked] = [again.answers?.directors, fresh.answers?.directors]
      for (const id of ['fewest', 'most']) if (kept && asked && !(id in asked)) delete kept[id]
      // A chapter that is new goes after those there were.
      for (const { pnp } of [again, fresh]) pnp.chapters.sort((one, other) => one.id.localeCompare(other.id))
      expect(again).toEqual(fresh)
    }
  })
})

/*
 * Many groups, answering at random.
 */

const seeded = (seed: number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

const TITLES = ['President', 'Secretary', 'Treasurer', 'Coordinator', 'Chair', 'Outreach Lead', 'Steward', 'Keeper of Keys', 'Elder', 'Scribe']
const TEXTS = ['', 'To grow food together.', 'Tenants of the Elm Street buildings', 'the chair', 'whoever the meeting asks', 'Board of Directors', 'Council']

const randomAnswer = (question: Question, random: () => number): unknown => {
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]
  switch (question.kind) {
    case 'choice':
      return pick(question.options).value
    case 'several':
      return question.options.filter(() => random() < 0.5).map(({ value }) => value)
    case 'number': {
      const roll = random()
      const value =
        roll < 0.2 ? question.min : roll < 0.4 ? question.max : roll < 0.5 ? question.value : question.min + Math.floor(random() * (question.max - question.min + 1))
      return String(value)
    }
    case 'time':
      return `${String(Math.floor(random() * 24)).padStart(2, '0')}:${pick(['00', '15', '30', '45'])}`
    case 'text':
      // What a body is called is changed wherever it is named, so nothing else here has the same name.
      return pick(question.id === 'called' ? ['', 'residents', 'owners', 'families'] : question.id === 'board' ? ['', 'Board of Trustees', 'Stewards'] : question.id === 'executive' ? ['', 'the Steering Committee', 'Coordinating Circle'] : TEXTS)
    case 'rows': {
      const count = Math.floor(random() * (question.most + 1))
      return Array.from({ length: count }, () => ({ title: pick(TITLES), duties: random() < 0.7 ? 'Looks after what the members ask.' : '' }))
    }
  }
}

const randomAnswers = (random: () => number): Record<string, Given> => {
  const given = Object.fromEntries(BASICS.map((basic) => [basic.id, Object.fromEntries(basic.questions.map((question) => [question.id, randomAnswer(question, random)]))]))
  // Nobody appoints more directors than there are: that is refused, and a draft says so.
  const atLeast = (basic: string, question: string, least: number) => (given[basic][question] = String(Math.max(least, Number(given[basic][question]))))
  atLeast('leading', 'directors', 3)
  atLeast('directors', 'most', 3)
  for (const basic of ['leading', 'who-belongs']) given[basic]['appointed-seats'] = '2'
  return given
}

const SETS = 200
const BATCH = 20

describe('two hundred groups, answering at random', () => {
  it.each(Array.from({ length: SETS / BATCH }, (_, index) => index))(
    'all hold together: batch %i',
    async (batch) => {
      const random = seeded(1000 + batch)
      for (let n = 0; n < BATCH; n += 1) {
        const given = randomAnswers(random)
        const what = `batch ${batch}, group ${n}: ${JSON.stringify(given)}`
        const handbook = buildAll(given)
        await verify(handbook, BASICS, what)
        noTwoOfOneThing(handbook, what)
        const before = structuredClone(handbook)
        buildAll(given, handbook)
        expect(handbook, what).toEqual(before)
      }
    },
    120_000
  )
})
