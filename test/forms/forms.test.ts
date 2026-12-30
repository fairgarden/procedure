import { describe, expect, it } from 'vitest'
import { fieldsOf, intentOf } from '@fairgarden/procedure/lib/forms/fields'
import { ONCE } from '@fairgarden/procedure/lib/forms/once'
import { addArticle, addChapter, addCommittee, addPolicy, addProcedure, movePolicy, readBylaws, readOutline, readProcedure, readStructure, removePolicy, wantedPolicy } from '@fairgarden/procedure/lib/forms/outline'
import { newPolicy, putExample, readExample, readPolicy } from '@fairgarden/procedure/lib/forms/policy'
import { emptyHandbook, Policy, type ChoicePolicy, type DecidingPolicy, type PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'

const form = (values: Record<string, string | string[]>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(values)) for (const one of [value].flat()) data.append(name, one)
  return data
}

/** A policy as its editor posts it: every field there is for it, under the names `PolicyEditor` gives them. */
const posted = (policy: DecidingPolicy, typed: Record<string, string | string[]> = {}) => {
  const values: Record<string, string | string[]> = { title: policy.title, topic: policy.topic }
  if (policy.kind === 'permission') Object.assign(values, { subject: policy.subject, action: policy.action })
  else {
    Object.assign(values, { lead: policy.lead, otherwise: policy.otherwise ?? '' })
    policy.outcomes.forEach((outcome, at) => Object.assign(values, { [`outcomes.${at}.id`]: outcome.id, [`outcomes.${at}.label`]: outcome.label }))
  }
  policy.facts.forEach((fact, at) => {
    Object.assign(values, { [`facts.${at}.id`]: fact.id, [`facts.${at}.type`]: fact.type, [`facts.${at}.label`]: fact.label })
    if (fact.type === 'yes-no') values[`facts.${at}.negative`] = fact.negative
    if (fact.type === 'choice') fact.choices.forEach((choice, n) => Object.assign(values, { [`facts.${at}.choices.${n}.id`]: choice.id, [`facts.${at}.choices.${n}.label`]: choice.label }))
  })
  const condition = (name: string, { match, tests }: PermissionPolicy['requirements'][number]['condition']) => {
    values[`${name}.match`] = match
    tests.forEach((test, at) => {
      const path = `${name}.tests.${at}`
      const fact = policy.facts.find(({ id }) => id === test.fact)!
      Object.assign(values, { [`${path}.fact`]: test.fact, [`${path}.was`]: `${fact.id}:${fact.type}` })
      if ('is' in test) values[`${path}.is`] = test.is ? 'yes' : 'no'
      if ('among' in test) Object.assign(values, { [`${path}.among`]: test.among, [`${path}.not`]: test.not ? 'yes' : 'no' })
      if ('to' in test) {
        values[`${path}.compare`] = test.compare
        if ('number' in test.to) Object.assign(values, { [`${path}.to.kind`]: 'number', [`${path}.to.number`]: String(test.to.number) })
        if ('fact' in test.to) Object.assign(values, { [`${path}.to.kind`]: 'fact', [`${path}.to.of`]: test.to.fact })
        if ('share' in test.to) {
          const { numerator, denominator, of } = test.to.share
          Object.assign(values, { [`${path}.to.kind`]: 'share', [`${path}.to.share`]: `${numerator}/${denominator}`, [`${path}.to.of`]: of })
        }
      }
    })
  }
  ;(policy.kind === 'permission' ? policy.requirements : policy.cases).forEach((rule, at) => {
    values[`rules.${at}.id`] = rule.id
    condition(`rules.${at}.condition`, rule.condition)
    if ('outcome' in rule) values[`rules.${at}.outcome`] = rule.outcome
    if ('unless' in rule && rule.unless) condition(`rules.${at}.unless`, rule.unless)
  })
  return form({ ...values, ...typed })
}
const press = <P extends DecidingPolicy>(policy: P, intent = '', typed: Record<string, string | string[]> = {}): P => {
  const data = posted(policy, { ...typed, ...(intent ? { intent } : {}) })
  const read = readPolicy(policy, fieldsOf(data), intentOf(data))
  // Whatever was pressed, it is something that can be kept.
  expect(Policy.parse(read)).toEqual(read)
  return read as P
}

describe('the policy editor', () => {
  it('is written from nothing, a button at a time', () => {
    let policy = newPolicy('borrowing', 'Borrowing', 'permission', 'spaces') as PermissionPolicy
    policy = press(policy, 'add:facts.yes-no', { subject: 'Someone', action: 'borrow a tool' })
    policy = press(policy, '', { 'facts.0.type': 'number', 'facts.0.label': "the borrower's age" })
    // Named for what it says, once it says something, and the same from then on.
    expect(policy.facts).toEqual([{ id: 'borrowers-age', type: 'number', label: "the borrower's age" }])
    policy = press(policy, '', { 'facts.0.label': 'how old they are' })
    expect(policy.facts[0].id).toBe('borrowers-age')

    policy = press(policy, 'add:rules')
    expect(policy.requirements).toEqual([
      { id: 'requirement-1', condition: { match: 'all', tests: [{ fact: 'borrowers-age', compare: 'at-least', to: { number: 0 } }] } },
    ])
    policy = press(policy, '', { 'rules.0.condition.tests.0.to.number': '1,018' })
    expect(policy.requirements[0].condition.tests[0]).toMatchObject({ to: { number: 1018 } })

    policy = press(policy, 'add:facts.yes-no')
    policy = press(policy, 'add:rules.0.tests', { 'facts.1.label': 'a parent is there', 'facts.1.negative': 'no parent is there' })
    expect(policy.facts[1].id).toBe('parent-is-there')
    policy = press(policy, '', { 'rules.0.condition.match': 'any', 'rules.0.condition.tests.1.fact': 'parent-is-there' })
    expect(policy.requirements[0].condition).toEqual({
      match: 'any',
      tests: [{ fact: 'borrowers-age', compare: 'at-least', to: { number: 1018 } }, { fact: 'parent-is-there', is: true }],
    })
    policy = press(policy, 'add:rules.0.unless')
    policy = press(policy, 'add:rules.0.unless.tests')
    expect(policy.requirements[0].unless?.tests).toHaveLength(2)
    policy = press(policy, 'remove:rules.0.unless.tests.0')
    expect(policy.requirements[0].unless?.tests).toHaveLength(1)
    policy = press(policy, 'remove:rules.0.unless')
    expect(policy.requirements[0].unless).toBeUndefined()
  })

  const voting: PermissionPolicy = {
    ...(newPolicy('passing', 'Passing', 'permission', 'voting') as PermissionPolicy),
    subject: 'A motion',
    action: 'pass',
    facts: [
      { id: 'in-favor', type: 'number', label: 'votes for' },
      { id: 'cast', type: 'number', label: 'votes cast' },
      { id: 'kind', type: 'choice', label: 'the kind of motion', choices: [{ id: 'plain', label: 'plain' }, { id: 'special', label: 'special' }] },
    ],
    requirements: [
      { id: 'two-thirds', condition: { match: 'all', tests: [{ fact: 'in-favor', compare: 'at-least', to: { share: { numerator: 2, denominator: 3, of: 'cast' } } }] } },
      { id: 'plain-only', condition: { match: 'all', tests: [{ fact: 'kind', among: ['plain', 'special'], not: true }] } },
    ],
    examples: [{ id: 'one', title: 'One', facts: { 'in-favor': 6, cast: 9, kind: 'plain' }, expect: { allow: true, because: ['two-thirds'] } }],
  }

  it('posts what it was given, unchanged', () => expect(press(voting)).toEqual(voting))

  it('takes a fact away with everything that asked for it', () => {
    const without = press(voting, 'remove:facts.1')
    expect(without.facts.map(({ id }) => id)).toEqual(['in-favor', 'kind'])
    expect(without.requirements[0].condition.tests).toEqual([])
    expect(without.examples[0].facts).toEqual({ 'in-favor': 6, kind: 'plain' })
  })

  it('starts a test over when its fact becomes another kind', () => {
    const changed = press(voting, '', { 'facts.0.type': 'yes-no' })
    expect(changed.requirements[0].condition.tests).toEqual([{ fact: 'in-favor', is: true }])
  })

  it('moves and takes away rules, and what examples say of them', () => {
    expect(press(voting, 'down:rules.0').requirements.map(({ id }) => id)).toEqual(['plain-only', 'two-thirds'])
    const without = press(voting, 'remove:rules.0')
    expect(without.requirements.map(({ id }) => id)).toEqual(['plain-only'])
    expect(without.examples[0].expect.because).toEqual([])
  })

  it('renames an answer everywhere it is one', () => {
    let policy = newPolicy('approving', 'Who approves', 'choice', 'money') as ChoicePolicy
    policy.examples = [{ id: 'one', title: 'One', facts: {}, expect: { outcome: 'outcome-2' } }]
    policy = press(policy, '', { lead: 'A purchase is approved by', 'outcomes.0.label': 'the treasurer', 'outcomes.1.label': 'the board' })
    expect(policy.outcomes.map(({ id }) => id)).toEqual(['treasurer', 'board'])
    expect(policy).toMatchObject({ otherwise: 'board', examples: [{ expect: { outcome: 'board' } }] })
  })

  it('never takes an example without somebody saying what should happen', () => {
    const fields = { title: 'Nine votes', facts: { 'in-favor': '6', cast: '9', kind: 'plain' } }
    expect(readExample(voting, 'two', fields)).toBeUndefined()
    const example = readExample(voting, 'two', { ...fields, answer: 'no', because: ['two-thirds', 'made-up'] })!
    expect(example).toEqual({ id: 'two', title: 'Nine votes', facts: { 'in-favor': 6, cast: 9, kind: 'plain' }, expect: { allow: false, because: ['two-thirds'] } })
    const policy = structuredClone(voting)
    putExample(policy, example)
    putExample(policy, { ...example, title: 'Again' } as typeof example)
    expect(policy.examples.map(({ title }) => title)).toEqual(['One', 'Again'])
  })
})

describe('a form', () => {
  it('has one answer from a list and what stands in for it, where it says so', () => {
    const data = form({ 'meets.day': ['wednesday', 'monday'], ways: ['yearly', 'monthly'], [ONCE]: ['meets.day', 'meets.week'] })
    expect(fieldsOf(data)).toEqual({ meets: { day: 'wednesday' }, ways: ['yearly', 'monthly'] })
  })

  it('is nested by its names, and no name reaches further than that', () => {
    expect(fieldsOf(form({ 'a.1.b': 'second', 'a.0.b': 'first', c: ['x', 'y'], $ACTION: 'react' }))).toEqual({ a: [{ b: 'first' }, { b: 'second' }], c: ['x', 'y'] })
    fieldsOf(form({ '__proto__.polluted': 'yes', 'constructor.prototype.polluted': 'yes' }))
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

describe('the other editors', () => {
  it('write a procedure, and the policies that come out of its steps', () => {
    const before = { id: 'joining', title: 'Joining', steps: [{ id: 'step-1', actor: 'A neighbor', action: 'asks', policies: [] }] }
    const base = { title: 'Joining', 'steps.0.id': 'step-1', 'steps.0.actor': 'A neighbor', 'steps.0.action': 'asks to join' }
    const added = form({ ...base, intent: 'add:steps' })
    expect(readProcedure(before, fieldsOf(added), intentOf(added)).steps).toMatchObject([
      { id: 'step-1', action: 'asks to join' },
      { id: 'step-2', actor: 'A neighbor', action: '' },
    ])
    const write = form({ ...base, 'steps.0.write.title': 'Who may join', 'steps.0.write.kind': 'permission', intent: 'write:steps.0' })
    expect(wantedPolicy(fieldsOf(write), intentOf(write))).toEqual({ step: 0, title: 'Who may join', kind: 'permission' })
    const used = form({ ...base, 'steps.0.use.policy': 'who-may-join', intent: 'use:steps.0.policies' })
    expect(readProcedure(before, fieldsOf(used), intentOf(used)).steps[0].policies).toEqual([{ policy: 'who-may-join' }])
  })

  it('put a policy in one place at a time', () => {
    const handbook = emptyHandbook('Maple')
    const chapter = addChapter(handbook, 'Members')
    const procedure = addProcedure(handbook, { title: 'Joining', chapter: chapter.id })
    const policy = addPolicy(handbook, { title: 'Who may join', kind: 'permission', topic: 'membership', where: { place: 'pnp', chapter: chapter.id } })
    procedure.steps.push({ id: 'ask', actor: 'A', action: 'b', policies: [{ policy: policy.id }] })
    expect(homesOf(handbook).get(policy.id)?.place).toBe('pnp')

    movePolicy(handbook, policy.id, 'bylaws', 'Membership')
    expect(homesOf(handbook).get(policy.id)).toMatchObject({ place: 'bylaws', number: [1, 1] })
    expect(chapter.policies).toEqual([])
    // The step that turns on it still does.
    expect(procedure.steps[0].policies).toEqual([{ policy: policy.id }])
    movePolicy(handbook, policy.id, 'pnp', 'Anywhere')
    expect(homesOf(handbook).get(policy.id)).toMatchObject({ place: 'pnp', part: chapter.id })

    removePolicy(handbook, policy.id)
    expect(procedure.steps[0].policies).toEqual([])
    expect(homesOf(handbook).size).toBe(0)
  })

  it('keep a chapter with something in it', () => {
    const handbook = emptyHandbook('Maple')
    const [tools, money] = [addChapter(handbook, 'Tools'), addChapter(handbook, 'Money')]
    addProcedure(handbook, { title: 'Lending', chapter: tools.id })
    const base = { 'organization.name': 'Maple', 'chapters.0.id': tools.id, 'chapters.0.title': 'Tools', 'chapters.1.id': money.id, 'chapters.1.title': 'Money' }
    const send = (values: Record<string, string>) => {
      const data = form({ ...base, ...values })
      readOutline(handbook, fieldsOf(data), intentOf(data))
    }
    send({ intent: 'remove:chapters.0' })
    expect(handbook.pnp.chapters).toHaveLength(2)
    send({ 'moves.procedures.lending': money.id })
    expect(handbook.pnp.chapters.map(({ procedures }) => procedures)).toEqual([[], ['lending']])
    addCommittee(handbook, 'Finance Committee')
    send({ 'chapters.1.owner': 'finance-committee' })
    expect(handbook.pnp.chapters[1].owner).toBe('finance-committee')
    send({ 'chapters.1.owner': 'nobody' })
    expect(handbook.pnp.chapters[1].owner).toBeUndefined()
  })

  it('say what positions there are, and never who holds one', () => {
    const handbook = emptyHandbook('Maple')
    const send = (values: Record<string, string | string[]>) => {
      const data = form(values)
      readStructure(handbook, fieldsOf(data), intentOf(data))
    }
    const posted = () =>
      Object.assign(
        {},
        ...Object.values(handbook.positions).map(({ id, title, on }, at) => ({ [`positions.${at}.id`]: id, [`positions.${at}.title`]: title, [`positions.${at}.on`]: on })),
        ...Object.values(handbook.committees).map(({ id, name, head = '', secretary = '' }, at) => ({
          [`committees.${at}.id`]: id,
          [`committees.${at}.name`]: name,
          [`committees.${at}.head`]: head,
          [`committees.${at}.secretary`]: secretary,
        }))
      ) as Record<string, string | string[]>
    send({ ...posted(), intent: 'add:positions', 'wanted.position': 'Secretary' })
    send({ ...posted(), intent: 'add:committees', 'wanted.committee': 'Tool Committee' })
    expect(handbook.positions).toEqual({
      secretary: { id: 'secretary', title: 'Secretary', on: ['officers', 'executive'] },
      // The members created it, and its head has no seat but there.
      'tool-committee-head': { id: 'tool-committee-head', title: 'Tool Committee Head', on: ['committee:tool-committee'], setIn: 'pnp/member-committees' },
    })
    send({ ...posted(), 'positions.0.duties': 'Keeps the minutes.', 'positions.0.chosen': 'elected', 'positions.0.on': ['officers', 'committee:tool-committee', 'anything'] })
    expect(handbook.positions.secretary).toEqual({ id: 'secretary', title: 'Secretary', duties: 'Keeps the minutes.', chosen: 'elected', on: ['officers', 'committee:tool-committee'] })
    send({ ...posted(), 'committees.0.handles': '- Keeps the shed\n\n Spends up to its budget ' })
    expect(handbook.committees['tool-committee'].handles).toEqual(['Keeps the shed', 'Spends up to its budget'])
    // Its head chairs it and keeps its minutes; a secretary on it can keep them instead, and is never its head too.
    expect(handbook.committees['tool-committee'].head).toBe('tool-committee-head')
    send({ ...posted(), 'committees.0.secretary': 'secretary' })
    expect(handbook.committees['tool-committee']).toMatchObject({ head: 'tool-committee-head', secretary: 'secretary' })
    send({ ...posted(), 'committees.0.secretary': 'tool-committee-head' })
    expect(handbook.committees['tool-committee']).not.toHaveProperty('secretary')
    // A head that is not on it any more heads nothing.
    send({ ...posted(), 'committees.0.secretary': 'secretary', 'positions.0.on': ['officers'] })
    expect(handbook.committees['tool-committee']).not.toHaveProperty('secretary')
    // A committee that goes takes its head along, and nobody else.
    send({ ...posted(), intent: 'remove:committees.0' })
    expect(Object.values(handbook.positions)).toMatchObject([{ id: 'secretary', on: ['officers'] }])
  })

  it('refuse a share of the vote that is none', () => {
    const { bylaws } = emptyHandbook('Maple')
    bylaws.changes = { noticeDays: 0, votes: { numerator: 1, denominator: 2, atLeast: false } }
    addArticle({ ...emptyHandbook(), bylaws }, 'Members')
    const read = (values: Record<string, string>) => {
      const data = form({ 'articles.0.id': 'members', 'articles.0.title': 'Members', ...values })
      return readBylaws(bylaws, fieldsOf(data), intentOf(data)).changes
    }
    expect(read({ 'changes.votes.share': '2/3', 'changes.votes.rule': 'at-least', 'changes.noticeDays': '14' })).toEqual({
      noticeDays: 14,
      votes: { numerator: 2, denominator: 3, atLeast: true },
    })
    expect(read({ 'changes.votes.share': '3/2' }).votes).toMatchObject({ numerator: 1, denominator: 2 })
    expect(read({ 'changes.votes.share': 'percent', 'changes.votes.percent': '0' }).votes).toMatchObject({ numerator: 1, denominator: 2 })
    expect(read({ 'changes.votes.share': 'percent', 'changes.votes.percent': '101' }).votes).toMatchObject({ numerator: 1, denominator: 2 })
    // Picked to be typed, it starts as what it was; and is then whatever is typed.
    expect(read({ 'changes.votes.share': 'percent' }).votes).toMatchObject({ numerator: 50, denominator: 100 })
    expect(read({ 'changes.votes.share': 'percent', 'changes.votes.percent': '66.7' }).votes).toMatchObject({ numerator: 667, denominator: 1000 })
    expect(read({ 'changes.unannounced': 'yes', 'changes.withoutNotice.share': '1/2' }).withoutNotice).toEqual({ numerator: 1, denominator: 2 })
    expect(read({ 'changes.unannounced': 'no', 'changes.withoutNotice.share': '1/2' })).not.toHaveProperty('withoutNotice')
    expect(read({ 'changes.quorate': 'yes', 'changes.quorum.share': 'percent', 'changes.quorum.percent': '15' }).quorum).toEqual({ numerator: 15, denominator: 100 })
  })
})
