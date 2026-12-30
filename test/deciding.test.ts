import { describe, expect, it } from 'vitest'
import { buildBasic, BASICS } from '@fairgarden/procedure/lib/handbook/basics'
import { couldBe, decidedBy, decidedOn, rulesForDeciding, tooFewOf, turnOnNotice } from '@fairgarden/procedure/lib/handbook/deciding'
import { CHANGING_A_DECISION } from '@fairgarden/procedure/lib/handbook/library/order'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { answering } from './helpers/answering'

/** Whether a vote of the members decided something, by the group's own rules for deciding. */

const having = (...policies: PermissionPolicy[]): Handbook => ({ ...emptyHandbook('Maple Street Garden'), policies: Object.fromEntries(policies.map((policy) => [policy.id, policy])) })

const usual = (given: Record<string, unknown> = {}): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  const basic = BASICS.find(({ policies }) => policies.includes('deciding-at-a-meeting'))!
  buildBasic(handbook, basic, answering(basic.questions, given))
  return handbook
}

const votes = (inFavor: number, against: number, abstained = 0, entitled = 14) => ({ inFavor, against, abstained, entitled })
const once = { again: false, told: true }

describe('a vote of the members', () => {
  it('passes by the group’s own rule: enough of them there, and enough of them for it', () => {
    const handbook = usual()
    expect(rulesForDeciding(handbook, { again: false }).map(({ id }) => id)).toEqual(['deciding-at-a-meeting'])
    expect(decidedBy(handbook, votes(5, 3), once)).toEqual({ rules: ['deciding-at-a-meeting'], because: [], lost: false, alsoAsk: [], passed: true })
    // Someone who abstains is there.
    expect(decidedBy(handbook, votes(3, 1, 6), once).passed).toBe(true)
    const few = decidedBy(handbook, votes(4, 0), once)
    expect(few).toMatchObject({ passed: false, lost: false })
    expect(few.because).toHaveLength(1)
    expect(decidedBy(handbook, votes(5, 5), once)).toMatchObject({ passed: false, because: ['There are not more votes for it than against it.'] })
  })

  it('is held to what going back on a decision takes, where the group has that', () => {
    const handbook = usual()
    handbook.policies[CHANGING_A_DECISION.id] = CHANGING_A_DECISION
    expect(decidedBy(handbook, votes(5, 4), { again: true, told: true })).toMatchObject({ passed: true, rules: ['deciding-at-a-meeting', 'changing-a-decision'] })
    // Nobody knew it was coming: more of them have to be behind it.
    expect(decidedBy(handbook, votes(5, 4), { again: true, told: false })).toMatchObject({ passed: false, because: [expect.stringContaining('Not every member knew this was coming')] })
    expect(decidedBy(handbook, votes(8, 5), { again: true, told: false }).passed).toBe(true)
    // Adopting something for the first time goes back on nothing.
    expect(decidedBy(handbook, votes(5, 4), { again: false, told: false }).passed).toBe(true)
  })

  it('turns on whether everyone was told only where one of those rules asks that, itself or through another', () => {
    const turnsOnNotice = (documents: Handbook, how: { again: boolean }) => turnOnNotice(documents, rulesForDeciding(documents, how))
    const handbook = usual()
    delete handbook.policies[CHANGING_A_DECISION.id]
    expect(turnsOnNotice(handbook, { again: true })).toBe(false)
    handbook.policies[CHANGING_A_DECISION.id] = CHANGING_A_DECISION
    expect([turnsOnNotice(handbook, { again: true }), turnsOnNotice(handbook, { again: false })]).toEqual([true, false])
    // A rule that leaves something to one that asks it; and two that ask each other, which come to an end.
    const first = Object.values(usual().policies).find((policy) => policy.kind === 'permission')!
    const through: PermissionPolicy = { ...(first as PermissionPolicy), facts: [{ id: 'may-change', type: 'yes-no', label: 'it may be changed', policy: 'changing' } as never], requirements: [], always: true }
    const changing = { ...CHANGING_A_DECISION, id: 'changing' }
    expect(turnsOnNotice(having(through, changing), { again: false })).toBe(true)
    const each = { ...changing, facts: [{ id: 'decided', type: 'yes-no', label: 'it was decided', policy: through.id } as never] }
    expect(turnsOnNotice(having(through, each), { again: false })).toBe(false)
  })

  it('has more for it than against it whatever a rule says, or where there is none', () => {
    expect(decidedBy(having(), votes(2, 1), once)).toMatchObject({ passed: true, rules: [] })
    expect(decidedBy(having(), votes(1, 1), once)).toMatchObject({ passed: false, lost: true })
    const anything: PermissionPolicy = { ...CHANGING_A_DECISION, id: 'deciding-at-a-meeting', facts: [], requirements: [], examples: [], always: true }
    expect(decidedBy(having(anything), votes(1, 3), once)).toMatchObject({ passed: false, lost: true })
  })

  it('works out from the same count whether there was a quorum, and says what the count cannot say', () => {
    const quorum: PermissionPolicy = {
      id: 'enough-of-us', standard: 'meetings.fairgarden.org/policies/quorum', title: 'A quorum', topic: 'meetings', kind: 'permission', subject: 'A meeting', action: 'be quorate', examples: [],
      facts: [{ id: 'members-present', type: 'number', label: 'members present' }],
      requirements: [{ id: 'ten', condition: { match: 'all', tests: [{ fact: 'members-present', compare: 'at-least', to: { number: 10 } }] }, reason: 'Ten have to be there.' }],
    }
    const deciding: PermissionPolicy = {
      id: 'how-we-decide', standard: 'meetings.fairgarden.org/policies/deciding', title: 'How we decide', topic: 'voting', kind: 'permission', subject: 'The members', action: 'decide', examples: [],
      facts: [{ id: 'quorum-present', type: 'yes-no', label: 'there is a quorum', negative: 'there is no quorum' }, { id: 'conflicted-left', type: 'yes-no', label: 'whoever has a conflict of interest left the room', negative: 'somebody with one stayed' }],
      requirements: [
        { id: 'quorate', condition: { match: 'all', tests: [{ fact: 'quorum-present', is: true }] }, reason: 'There is no quorum.' },
        { id: 'left', condition: { match: 'all', tests: [{ fact: 'conflicted-left', is: true }] }, reason: 'Somebody with a conflict stayed.' },
      ],
    }
    const handbook = having(quorum, deciding)
    expect(decidedBy(handbook, votes(9, 1), once)).toEqual({ rules: ['enough-of-us', 'how-we-decide'], because: [], lost: false, alsoAsk: ['how-we-decide'], passed: true })
    expect(decidedBy(handbook, votes(8, 1), once)).toMatchObject({ passed: false, because: ['Ten have to be there.', 'There is no quorum.'] })
  })
})

describe('a vote that nobody counted', () => {
  const announced = (present: number, entitled = 14) => ({ ...votes(0, 0, 0, entitled), present })

  it('is any vote that can have carried with as many there', () => {
    expect(couldBe(announced(7)).map(({ inFavor, against, abstained }) => [inFavor, against, abstained])).toEqual([[7, 0, 0], [1, 0, 6], [4, 3, 0]])
    expect(couldBe(announced(8)).map(({ inFavor, against, abstained }) => [inFavor, against, abstained])).toEqual([[8, 0, 0], [1, 0, 7], [4, 3, 1]])
    for (const present of [1, 2, 3, 30, 31]) {
      for (const { inFavor, against, abstained } of couldBe(announced(present))) {
        expect(inFavor).toBeGreaterThan(against)
        expect(inFavor + against + abstained).toBe(present)
      }
    }
    expect(couldBe(announced(0))).toMatchObject([{ inFavor: 0 }])
    // One that was counted went as it went.
    expect(couldBe(votes(5, 3))).toEqual([votes(5, 3)])
  })

  it('decides whatever more votes for it than against it decide, with enough of them there', () => {
    expect(decidedOn(usual(), announced(8), once)).toMatchObject({ passed: true, uncounted: false })
    expect(decidedOn(having(), announced(2), once)).toMatchObject({ passed: true })
    const few = decidedOn(usual(), announced(4), once)
    expect(few).toMatchObject({ passed: false, uncounted: false, lost: false })
    expect(few.because).toHaveLength(1)
    // Nobody was there to be for it.
    expect(decidedOn(having(), announced(0), once)).toMatchObject({ passed: false, uncounted: false, lost: true })
  })

  it('does not where the rules ask for a share of the votes, which is for a count to show', () => {
    const handbook = usual()
    handbook.policies[CHANGING_A_DECISION.id] = CHANGING_A_DECISION
    expect(decidedOn(handbook, announced(12), { again: true, told: true })).toMatchObject({ passed: true, uncounted: false })
    expect(decidedOn(handbook, announced(12), { again: true, told: false })).toMatchObject({ passed: false, uncounted: true, because: [], lost: false })
  })
})

describe('a vote where nobody objected', () => {
  const consent = (present: number, entitled = 14) => ({ ...votes(0, 0, 0, entitled), present, consent: true })

  it('is as if everybody who was there had voted for it, and nobody else', () => {
    expect(couldBe(consent(9))).toEqual([{ ...consent(9), inFavor: 9, against: 0, abstained: 0 }])
    expect(couldBe(consent(0))).toEqual([{ ...consent(0), inFavor: 0, against: 0, abstained: 0 }])
  })

  it('takes as many there as any vote does', () => {
    const handbook = usual()
    expect(decidedOn(handbook, consent(8), once)).toMatchObject({ passed: true, uncounted: false })
    expect(decidedOn(handbook, consent(7), once)).toMatchObject({ passed: false, uncounted: false, because: [expect.any(String)] })
    expect(decidedOn(handbook, consent(1), once).passed).toBe(false)
    expect(decidedOn(having(), consent(0), once)).toMatchObject({ passed: false })
  })

  it('is a share of all the members where the group’s rule asks for one', () => {
    const most: PermissionPolicy = {
      id: 'how-we-decide', standard: 'meetings.fairgarden.org/policies/deciding', title: 'How we decide', topic: 'voting', kind: 'permission', subject: 'The members', action: 'decide', examples: [],
      facts: [{ id: 'votes-for', type: 'number', label: 'votes for it' }, { id: 'voting-members', type: 'number', label: 'members who can vote' }],
      requirements: [{ id: 'most', condition: { match: 'all', tests: [{ fact: 'votes-for', compare: 'at-least', to: { share: { numerator: 2, denominator: 3, of: 'voting-members' } } }] }, reason: 'It takes two-thirds of all the members.' }],
    }
    expect(decidedOn(having(most), consent(9), once)).toMatchObject({ passed: false, uncounted: false, because: ['It takes two-thirds of all the members.'] })
    expect(decidedOn(having(most), consent(10), once)).toMatchObject({ passed: true })
  })
})

describe('how many of a board or a committee have to be there', () => {
  const there = (present: number, entitled: number) => ({ ...votes(0, 0, 0, entitled), present, consent: true })
  const written = (policy: string) => {
    const handbook = emptyHandbook('Maple Street Garden')
    const basic = BASICS.find(({ policies }) => policies.includes(policy))!
    buildBasic(handbook, basic, answering(basic.questions, {}))
    return handbook
  }

  it('is what the documents say of it, and nothing where they say nothing', () => {
    expect(tooFewOf(having(), 'committee:garden', there(1, 9))).toEqual([])
    const handbook = written('what-committees-decide')
    expect(tooFewOf(handbook, 'committee:garden', there(1, 5))).toEqual([expect.stringMatching(/^To decide anything, it takes .+ of the people on it being there\.$/)])
    expect(tooFewOf(handbook, 'committee:garden', there(4, 5))).toEqual([])
    // What a committee takes says nothing of the board.
    expect(tooFewOf(handbook, 'board', there(1, 5))).toEqual([])
  })
})
