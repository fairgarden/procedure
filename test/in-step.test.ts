import { describe, expect, it } from 'vitest'
import { knobsIn, turn } from '@fairgarden/procedure/lib/handbook/adjust'
import { AMENDING, changesSaidBy, isNumbered, sameChanges } from '@fairgarden/procedure/lib/handbook/amending'
import { buildBasic, usualAnswers } from '@fairgarden/procedure/lib/handbook/basics'
import { CHANGING_THE_BYLAWS_BASIC } from '@fairgarden/procedure/lib/handbook/basics/documents'
import { besideTheNumbers } from '@fairgarden/procedure/lib/handbook/by-the-numbers'
import { bylawsAsRule, keepInStep, ruleAsBylaws, stepOf } from '@fairgarden/procedure/lib/handbook/in-step'
import { emptyHandbook, type BylawsChanges, type Handbook, type PermissionPolicy, type Test } from '@fairgarden/procedure/lib/handbook/model'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { check } from '@fairgarden/procedure/lib/handbook/checks'

/** What it takes to change the bylaws is kept with them as numbers, and in their words as a rule: the two never say different things. */

const handbook = (): Handbook => {
  const written = emptyHandbook('Maple Street Garden')
  buildBasic(written, CHANGING_THE_BYLAWS_BASIC, usualAnswers(CHANGING_THE_BYLAWS_BASIC.questions))
  return written
}
const rule = (written: Handbook) => written.policies[AMENDING] as PermissionPolicy
const amendingProblems = (written: Handbook) => problemsIn(written).filter(({ code }) => code.startsWith('bylaws-changes'))

/** Change it as an editor does, with the two kept in step after. */
const edit = (written: Handbook, change: (handbook: Handbook) => void) => {
  const before = stepOf(written)
  change(written)
  keepInStep(written, before)
  return written
}

describe('the numbers a rule for changing the bylaws holds', () => {
  it('are read from the rule the template writes, and are those kept with the bylaws', () => {
    const written = handbook()
    expect(changesSaidBy(rule(written))).toEqual(written.bylaws.changes)
    expect(amendingProblems(written)).toEqual([])
  })

  it('are the same however a share is written, and without notice is nothing where none is asked', () => {
    const changes: BylawsChanges = { noticeDays: 0, votes: { numerator: 2, denominator: 3, atLeast: true } }
    expect(sameChanges(changes, { ...changes, votes: { numerator: 4, denominator: 6, atLeast: true } })).toBe(true)
    expect(sameChanges(changes, { ...changes, withoutNotice: { numerator: 1, denominator: 2 } })).toBe(true)
    expect(sameChanges({ ...changes, noticeDays: 14 }, { ...changes, noticeDays: 14, withoutNotice: { numerator: 1, denominator: 2 } })).toBe(false)
    expect(sameChanges(changes, { ...changes, votes: { numerator: 2, denominator: 3, atLeast: false } })).toBe(false)
  })
})

describe('keeping the two in step', () => {
  it('writes the rule again when the numbers kept with the bylaws change, keeping what the group put in its own words', () => {
    const written = handbook()
    rule(written).purpose = 'Our own reason.'
    edit(written, (changed) => void (changed.bylaws.changes = { ...changed.bylaws.changes, noticeDays: 30, quorum: { numerator: 1, denominator: 4 } }))
    expect(changesSaidBy(rule(written))).toMatchObject({ noticeDays: 30, quorum: { numerator: 1, denominator: 4 } })
    expect(rule(written).purpose).toBe('Our own reason.')
    expect(amendingProblems(written)).toEqual([])
  })

  it('keeps the numbers with the bylaws to what the rule says, once its numbers are changed in it', () => {
    const written = handbook()
    const notice = rule(written).requirements.findIndex(({ id }) => id === 'notice')
    const [{ at }] = knobsIn(rule(written), notice)
    edit(written, (changed) => void (changed.policies[AMENDING] = turn(rule(changed), new Map([[at, 7]]))))
    expect(written.bylaws.changes.noticeDays).toBe(7)
    expect(amendingProblems(written)).toEqual([])
  })

  it('lets both be where both were changed, and the checks refuse them while they differ', () => {
    const written = handbook()
    const notice = rule(written).requirements.findIndex(({ id }) => id === 'notice')
    const [{ at }] = knobsIn(rule(written), notice)
    edit(written, (changed) => {
      changed.policies[AMENDING] = turn(rule(changed), new Map([[at, 7]]))
      changed.bylaws.changes = { ...changed.bylaws.changes, noticeDays: 21 }
    })
    expect(written.bylaws.changes.noticeDays).toBe(21)
    expect(amendingProblems(written)).toEqual([expect.objectContaining({ code: 'bylaws-changes-differ', level: 'error', about: { kind: 'policy', id: AMENDING } })])
  })

  it('leaves a rule written in a way its numbers cannot be read from, and says so', () => {
    const written = handbook()
    edit(written, (changed) => void (changed.policies[AMENDING] = { id: AMENDING, title: 'Changing the bylaws', topic: 'amendments', kind: 'statement', text: 'Two-thirds, after notice.' }))
    edit(written, (changed) => void (changed.bylaws.changes = { ...changed.bylaws.changes, noticeDays: 30 }))
    expect(written.policies[AMENDING]).toMatchObject({ kind: 'statement' })
    expect(amendingProblems(written)).toEqual([expect.objectContaining({ code: 'bylaws-changes-unread', level: 'advice' })])
  })

  it('keeps the words the group gave each reason, fact and example, and only those', () => {
    const written = handbook()
    const own = rule(written)
    const votes = own.requirements.find(({ id }) => id === 'votes')!
    votes.reason = 'Two thirds of us have to want it.'
    const fact = own.facts.find(({ id }) => id === 'votes-for')!
    fact.label = 'hands raised for it'
    own.examples[0].title = 'Our usual meeting'
    edit(written, (changed) => void (changed.bylaws.changes = { ...changed.bylaws.changes, noticeDays: 30 }))
    expect(rule(written).requirements.find(({ id }) => id === 'votes')?.reason).toBe('Two thirds of us have to want it.')
    expect(rule(written).facts.find(({ id }) => id === 'votes-for')?.label).toBe('hands raised for it')
    expect(rule(written).examples[0].title).toBe('Our usual meeting')
    // What the group never changed comes with the new numbers.
    expect(rule(written).examples[1].title).toBe('Sent out exactly 30 days ahead')
    expect(rule(written).requirements.find(({ id }) => id === 'notice')?.reason).toMatch(/30/)
    expect(changesSaidBy(rule(written))).toMatchObject({ noticeDays: 30 })
  })

  it('does not write over a rule that asks more of its own beside the numbers', () => {
    const written = handbook()
    rule(written).requirements.push({ id: 'in-writing', condition: { match: 'all', tests: [{ fact: 'change-notice', compare: 'at-least', to: { number: 0 } }] } })
    edit(written, (changed) => void (changed.bylaws.changes = { ...changed.bylaws.changes, noticeDays: 30 }))
    expect(rule(written).requirements.map(({ id }) => id)).toContain('in-writing')
    expect(amendingProblems(written)).toEqual([expect.objectContaining({ code: 'bylaws-changes-differ' })])
  })
})

describe('something that a group added to the one that a change is voted on as it was sent', () => {
  const added = () => {
    const written = handbook()
    written.bylaws.changes.atMeeting = 'as-sent'
    ruleAsBylaws(written)
    const sent = rule(written).requirements.find(({ id }) => id === 'as-sent')!
    expect(isNumbered(sent)).toBe(true)
    const own = { ...sent, condition: { match: 'all' as const, tests: [...(sent.condition as { tests: Test[] }).tests, { fact: 'votes-for', compare: 'at-least' as const, to: { number: 10 } }] } }
    rule(written).requirements.splice(rule(written).requirements.indexOf(sent), 1, own)
    return { written, own }
  }

  it('is its own, which a change is held to, and is not written over', () => {
    const { written, own } = added()
    expect(isNumbered(own)).toBe(false)
    expect(besideTheNumbers(written)?.requirements).toEqual([own])
    const before = structuredClone(rule(written))
    edit(written, (changed) => void (changed.bylaws.changes.noticeDays = 30))
    expect(rule(written)).toEqual(before)
  })

  it('stays, once, where the group has the rule say what the numbers do', () => {
    const { written, own } = added()
    written.bylaws.changes.noticeDays = 30
    ruleAsBylaws(written)
    expect(changesSaidBy(rule(written))).toMatchObject({ noticeDays: 30 })
    expect(rule(written).requirements.filter(({ id }) => id === 'as-sent')).toEqual([own])
    expect(amendingProblems(written)).toEqual([])
  })
})

describe('a parent organization’s rule for changing the bylaws', () => {
  const held = () => {
    const written = handbook()
    written.origins.city = { id: 'city', name: 'City Gardens', kind: 'parent', holds: { [`policies/${AMENDING}`]: 'what it was' } }
    return written
  }

  it('is never written over to say what this group’s bylaws do, nor they to say what it does', () => {
    const written = held()
    const theirs = structuredClone(rule(written))
    edit(written, (changed) => void (changed.bylaws.changes = { ...changed.bylaws.changes, noticeDays: 30 }))
    expect(rule(written)).toEqual(theirs)
    ruleAsBylaws(written)
    expect(rule(written)).toEqual(theirs)
    bylawsAsRule(written)
    expect(written.bylaws.changes.noticeDays).toBe(30)
  })

  it('is not this group’s to keep in step, so the checks do not ask it to', () => {
    const written = held()
    written.bylaws.changes = { ...written.bylaws.changes, noticeDays: 30 }
    expect(amendingProblems(written)).toEqual([])
  })
})

describe('a rule whose numbers the bylaws could not keep', () => {
  it('is said to differ from them, not only to be unread', () => {
    const written = handbook()
    const { condition } = rule(written).requirements.find(({ id }) => id === 'votes')!
    const [test] = (condition as { tests: { to: { share: { numerator: number } } }[] }).tests
    test.to.share.numerator = 1.5
    expect(changesSaidBy(rule(written))).toBeUndefined()
    expect(amendingProblems(written)).toEqual([expect.objectContaining({ code: 'bylaws-changes-differ', level: 'error' })])
  })

  it('or notice longer than a year', () => {
    const written = handbook()
    const notice = rule(written).requirements.findIndex(({ id }) => id === 'notice')
    const [{ at }] = knobsIn(rule(written), notice)
    written.policies[AMENDING] = turn(rule(written), new Map([[at, 400]]))
    expect(amendingProblems(written)).toEqual([expect.objectContaining({ code: 'bylaws-changes-differ', level: 'error' })])
  })
})

describe('choosing, where the two say different things', () => {
  /** Notice of 7 days in the rule, and 21 with the bylaws. */
  const differing = () => {
    const written = handbook()
    const notice = rule(written).requirements.findIndex(({ id }) => id === 'notice')
    const [{ at }] = knobsIn(rule(written), notice)
    written.policies[AMENDING] = turn(rule(written), new Map([[at, 7]]))
    written.bylaws.changes = { ...written.bylaws.changes, noticeDays: 21 }
    expect(amendingProblems(written)).toHaveLength(1)
    return written
  }

  it('has the rule say what the bylaws do', async () => {
    const written = differing()
    ruleAsBylaws(written)
    expect(changesSaidBy(rule(written))).toMatchObject({ noticeDays: 21 })
    expect(written.bylaws.changes.noticeDays).toBe(21)
    expect(amendingProblems(written)).toEqual([])
    const { report } = await check(written)
    expect(report.examples.filter(({ passed }) => !passed)).toEqual([])
  })

  it('has the bylaws say what the rule does', () => {
    const written = differing()
    bylawsAsRule(written)
    expect(written.bylaws.changes.noticeDays).toBe(7)
    expect(amendingProblems(written)).toEqual([])
  })

  it('keeps what the rule asks of its own, met in the new examples as in its own yes', async () => {
    const written = differing()
    const own = rule(written)
    own.facts.push({ id: 'in-writing', type: 'yes-no', label: 'the change was proposed in writing', negative: 'the change was not proposed in writing' })
    own.requirements.push({ id: 'in-writing', condition: { match: 'all', tests: [{ fact: 'in-writing', is: true }] } })
    for (const example of own.examples) example.facts['in-writing'] = true
    ruleAsBylaws(written)
    expect(rule(written).requirements.map(({ id }) => id)).toContain('in-writing')
    expect(rule(written).examples.every(({ facts }) => facts['in-writing'] === true)).toBe(true)
    expect(amendingProblems(written)).toEqual([])
    const { report } = await check(written)
    expect(report.examples.filter(({ passed }) => !passed)).toEqual([])
  })
})
