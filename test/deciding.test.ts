import { describe, expect, it } from 'vitest'
import { buildBasic, BASICS } from '@fairgarden/procedure/lib/handbook/basics'
import { decidedBy, rulesForDeciding } from '@fairgarden/procedure/lib/handbook/deciding'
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
