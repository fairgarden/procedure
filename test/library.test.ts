import { describe, expect, it } from 'vitest'
import { BASICS, buildBasic } from '../lib/handbook/basics.ts'
import { check } from '../lib/handbook/checks.ts'
import { decides, emptyHandbook, Handbook as HandbookSchema, type Handbook, type Policy } from '../lib/handbook/model.ts'
import { folderOf, staleIn } from '../lib/handbook/folder.ts'
import { votesOutsideMeeting } from '../lib/handbook/placement.ts'
import { addStarter, buildStarter, isAdded, isInstead, nextStarters, STAGES, STARTERS, type Starter } from '../lib/handbook/starters.ts'
import { answering, variations } from './helpers/answering.ts'
import './handbook/fixtures.ts'

/**
 * The library of starters: each one, and all of them together, has to be
 * something a group could adopt as it is. Every check passes, every example
 * gives the answer it expects, and the only advice left is what a group
 * settles for itself.
 */

/**
 * What a group still has to say for itself: which committee looks after each
 * chapter (a starter cannot know the group's committees), and its time zone.
 */
const ALLOWED_ADVICE = new Set(['chapter-unowned', 'organization-without-time-zone'])

const verify = async (handbook: Handbook, what: string, allowed: ReadonlySet<string> = ALLOWED_ADVICE) => {
  expect(HandbookSchema.safeParse(handbook).success, `${what} is a valid handbook`).toBe(true)
  const { report } = await check(handbook)
  const unexpected = report.problems.filter((problem) => problem.level === 'error' || !allowed.has(problem.code))
  expect(unexpected, what).toEqual([])
  expect(report.compiler, what).toBeNull()
  expect(report.examples.filter(({ passed }) => !passed), what).toEqual([])
  const deciding = Object.values(handbook.policies).filter(decides)
  expect(report.examples, what).toHaveLength(deciding.reduce((sum, policy) => sum + policy.examples.length, 0))
  expect(report.passed, what).toBe(true)

  // Placed once each: in the bylaws or in a chapter, never both, never twice.
  for (const id of Object.keys(handbook.policies)) {
    const places =
      handbook.bylaws.articles.flatMap(({ sections }) => sections).filter(({ policy }) => policy === id).length +
      handbook.pnp.chapters.flatMap(({ policies }) => policies).filter((policy) => policy === id).length
    expect(places, `${what}: ${id}`).toBe(1)
  }
  for (const policy of Object.values(handbook.policies)) expect(votesOutsideMeeting(policy), `${what}: ${policy.id}`).toBe(false)
}

/** One writes a policy the other has in another way, and says so. */
const alternative = (a: Starter, b: Starter) =>
  [[a, b], [b, a]].some(([one, other]) => one.replaces?.some((id) => other.policies.some((policy) => policy.id === id)))

describe('the library of starters', () => {
  it('is in stage order, with something for every stage', () => {
    const order = STARTERS.map(({ stage }) => STAGES.indexOf(stage))
    expect(order.every((index) => index >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(new Set(STARTERS.map(({ stage }) => stage))).toEqual(new Set(STAGES))
    expect(new Set(STARTERS.map(({ id }) => id)).size).toBe(STARTERS.length)
  })

  it('names each number for what it is, so a rule reads as a sentence: “their age is at least 21 years”', () => {
    const labels = STARTERS.flatMap((starter) => starter.policies).flatMap((policy) => ('facts' in policy ? policy.facts : [])).filter(({ type }) => type === 'number' || type === 'money')
    expect([...new Set(labels.map(({ label }) => label))].filter((label) => /^(how|what|when|whether)\b/.test(label))).toEqual([])
  })

  it('never uses one name for two different things', () => {
    const seen = new Map<string, { kind: string; value: string; starter: Starter }>()
    const name = (kind: string, id: string, value: unknown, starter: Starter) => {
      const key = `${kind}:${id}`
      const text = JSON.stringify(value)
      const before = seen.get(key)
      if (before && before.value !== text && !alternative(before.starter, starter)) {
        expect.fail(`${kind} ${id} is one thing in ${before.starter.id} and another in ${starter.id}`)
      }
      seen.set(key, { kind, value: text, starter })
    }
    for (const starter of STARTERS) {
      for (const policy of starter.policies) {
        name('policy', policy.id, policy, starter)
        if (decides(policy)) for (const fact of policy.facts) name('fact', fact.id, fact, starter)
      }
      for (const procedure of starter.procedures) name('procedure', procedure.id, procedure, starter)
      for (const section of starter.bylaws?.sections ?? []) name('section', section.id, { article: starter.bylaws!.article, ...section }, starter)
    }
    // Nor the same name for a policy, a procedure, a fact or a starter.
    const owners = new Map<string, Set<string>>()
    for (const key of seen.keys()) {
      const [kind, id] = key.split(':')
      if (kind === 'section') continue
      owners.set(id, new Set([...(owners.get(id) ?? []), kind]))
    }
    for (const { id } of STARTERS) owners.set(id, new Set([...(owners.get(id) ?? []), 'starter']))
    expect([...owners].filter(([, kinds]) => kinds.size > 1)).toEqual([])
    // A section of a policy is named for it.
    for (const starter of STARTERS) {
      for (const section of starter.bylaws?.sections ?? []) if (section.policy) expect(section.id).toBe(section.policy)
    }
  })

  it('lists every policy its procedures turn on', () => {
    for (const starter of STARTERS) {
      const has = new Set(starter.policies.map(({ id }) => id))
      for (const procedure of starter.procedures) {
        for (const step of procedure.steps) for (const { policy } of step.policies) expect(has.has(policy), `${starter.id}: ${policy}`).toBe(true)
      }
      for (const section of starter.bylaws?.sections ?? []) if (section.policy) expect(has.has(section.policy), `${starter.id}: ${section.id}`).toBe(true)
    }
  })

  it('has a purpose for every rule, and examples for every one that decides', () => {
    const policies = new Map<string, Policy>(STARTERS.flatMap(({ policies }) => policies.map((policy) => [policy.id, policy] as const)))
    for (const policy of policies.values()) {
      expect(policy.purpose, policy.id).toBeTruthy()
      if (decides(policy)) expect(policy.examples.every(({ title }) => title.length > 0), policy.id).toBe(true)
    }
  })

  it.each(STARTERS.map((starter) => [starter.id, starter] as const))('can be adopted on its own: %s', async (_, starter) => {
    const handbook = emptyHandbook('Test')
    addStarter(handbook, starter.id)
    expect(isAdded(handbook, starter)).toBe(true)
    await verify(handbook, starter.id)
  })

  it('promises nobody what no document can know, however it is answered', () => {
    // Whoever reads why not may not have asked for anything yet: they are on no agenda, and nobody knows when something will be or how long it takes.
    const PROMISES = /\b(?:on the agenda|there is one every|it takes \S+ minutes|you can (?:\S+ ){1,3}at the next)\b/i
    const told = new Map<string, string>()
    const collect = (by: string, { policies }: Handbook) => {
      for (const policy of Object.values(policies)) if (policy.kind === 'permission') for (const { reason } of policy.requirements) if (reason) told.set(reason, by)
    }
    const eachWay = (by: string, questions: Parameters<typeof answering>[0], write: (handbook: Handbook, answers: ReturnType<typeof answering>) => void) => {
      for (const given of [{}, ...questions.flatMap((question) => (question.kind === 'choice' || question.kind === 'several' ? variations(question).map((value) => ({ [question.id]: value })) : []))]) {
        const handbook = emptyHandbook('Test')
        write(handbook, answering(questions, given))
        collect(by, handbook)
      }
    }
    for (const basic of BASICS) {
      eachWay(basic.id, basic.questions, (handbook, answers) => buildBasic(handbook, basic, answers))
      // And of one whose members are organizations.
      eachWay(basic.id, basic.questions, (handbook, answers) => {
        handbook.organization = { ...handbook.organization, sends: { one: 'garden', many: 'gardens' }, member: { one: 'delegate', many: 'delegates' } }
        buildBasic(handbook, basic, answers)
      })
    }
    for (const starter of STARTERS) {
      for (const policy of starter.policies) collect(starter.id, { policies: { [policy.id]: policy } } as unknown as Handbook)
      if (starter.questions) eachWay(starter.id, starter.questions, (handbook, answers) => buildStarter(handbook, starter, answers))
    }
    expect(told.size).toBeGreaterThan(200)
    expect([...told].filter(([reason]) => PROMISES.test(reason))).toEqual([])
    for (const reason of ['The members have not welcomed you yet. They decide who joins, at one of their meetings.', 'The delegates have not agreed to it yet. They decide that at one of their meetings.']) expect([...told.keys()]).toContain(reason)
  })

  it('says the same once it is written as files and read back', () => {
    const changed = STARTERS.flatMap((starter) => {
      const handbook = emptyHandbook('Test')
      addStarter(handbook, starter.id)
      const stale = staleIn(folderOf(handbook))
      return stale.length > 0 ? [`${starter.id}: ${stale.join(', ')}`] : []
    })
    expect(changed).toEqual([])
  }, 60_000)

  it('can all be adopted together, in stage order', async () => {
    const handbook = emptyHandbook('Test')
    for (const starter of STARTERS) addStarter(handbook, starter.id)
    // One that says a rule another way is offered beside it, and never as what comes next.
    for (const starter of STARTERS.filter(({ replaces }) => !replaces)) expect(isAdded(handbook, starter), starter.id).toBe(true)
    expect(nextStarters(handbook)).toEqual([])
    // No group adopts the whole library, so its bylaws run long: that is worth a thought for a real group, and here only says how much there is.
    await verify(handbook, 'every starter', new Set([...ALLOWED_ADVICE, 'bylaws-long']))
  })

  it('suggests them in stage order, a few at a time', () => {
    const handbook = emptyHandbook('Test')
    const offered: string[] = []
    for (let next = nextStarters(handbook, 1); next.length > 0; next = nextStarters(handbook, 1)) {
      offered.push(next[0].id)
      addStarter(handbook, next[0].id)
    }
    const order = offered.map((id) => STAGES.indexOf(STARTERS.find((starter) => starter.id === id)!.stage))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    // One that says a rule another way is offered beside it, and never as what comes next.
    for (const starter of STARTERS.filter(({ replaces }) => !replaces)) expect(isAdded(handbook, starter), starter.id).toBe(true)
  })
})

describe('a starter that says a rule another way', () => {
  it('takes the place of the one that is there, and can be changed back from', () => {
    const handbook = emptyHandbook('Test')
    const [meeting, committee] = ['monthly-meeting', 'deciding-with-the-committee'].map((id) => STARTERS.find((starter) => starter.id === id)!)
    const plain = STARTERS.find(({ id }) => id === 'what-it-takes-to-decide')!
    addStarter(handbook, meeting.id)
    expect([isAdded(handbook, plain), isAdded(handbook, committee), isInstead(handbook, committee)]).toEqual([true, false, true])
    const { articles } = structuredClone(handbook.bylaws)
    addStarter(handbook, committee.id)
    expect([isAdded(handbook, committee), isInstead(handbook, committee)]).toEqual([true, false])
    // Where it is stays the same, and so does the step that turns on it.
    expect(handbook.bylaws.articles).toEqual(articles)
    expect(nextStarters(handbook).map(({ id }) => id)).not.toContain(committee.id)
  })
})
