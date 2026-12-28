import { describe, expect, it } from 'vitest'
import { checklistOf } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type StatementPolicy } from '../lib/handbook/model.ts'
import { policiesOf } from '../lib/handbook/authority.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { answering, type Given } from './helpers/answering.ts'
import { asker } from './helpers/asking.ts'

/**
 * Whoever something is left to can be anybody: "our greeter", who holds no
 * position the documents have. Such an answer has no role in it to read, and a
 * rule of procedure's that reads one without asking whether it is there would
 * keep the whole organization's policy from being built, for every service.
 */

const CONFIRMING = 'membership.fairgarden.org/policies/confirming'
const ADMINISTERING = 'procedure.fairgarden.org/policies/administering'

const answer = (handbook: Handbook, id: string, given: Given = {}) => {
  const starter = STARTERS.find((candidate) => candidate.id === id)!
  buildStarter(handbook, starter, answering(starter.questions!, given))
}

/** Everything on the checklist, answered as most groups do. */
const whole = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  for (const { form } of checklistOf(handbook)) form?.build(handbook, answering(form.questions))
  return handbook
}

describe('an organization that leaves something to somebody who is no position and no committee', () => {
  it('has a policy that is built, and an officer still welcomes whoever asks to join, and changes what an app goes by', async () => {
    const handbook = whole()
    answer(handbook, 'looking-over-applicants', { who: 'our greeter' })
    answer(handbook, 'looking-after-our-apps', { members: 'our webmaster', id: 'our webmaster', procedure: 'our webmaster', delivery: 'our webmaster', another: 'our webmaster' })
    // Neither is a role of theirs.
    const policies = policiesOf(handbook)
    for (const id of ['who-looks-over-an-applicant', 'who-looks-after-each-app']) expect((policies[id] as ChoicePolicy).outcomes.map(({ authority }) => authority)).toEqual([undefined])

    const ask = await asker(handbook)
    const officer = Object.values(handbook.positions).find(({ on }) => on.includes('officers'))!.title
    expect(ask(CONFIRMING, { roles: [officer] })).toEqual({ allow: true, reasons: {}, missing: [] })
    expect(ask(ADMINISTERING, { roles: [officer], 'which-app': 'members' })).toEqual({ allow: true, reasons: {}, missing: [] })
    for (const roles of [[], ['our greeter'], ['our webmaster']]) {
      expect(Object.keys(ask(CONFIRMING, { roles }).reasons!)).toEqual(['not-theirs'])
      expect(Object.keys(ask(ADMINISTERING, { roles, 'which-app': 'members' }).reasons!)).toEqual(['not-theirs'])
    }
  }, 120_000)

  it('is no different where the secretary looks after the apps, as most answer, and there is none yet', async () => {
    const handbook = emptyHandbook('Test')
    answer(handbook, 'looking-after-our-apps')
    const ask = await asker(handbook)
    expect(ask(ADMINISTERING, { roles: ['officers'], 'which-app': 'members' }).allow).toBe(true)
  }, 120_000)
})

describe('a fiscal year that is written in words alone', () => {
  it('has a policy that is built all the same', async () => {
    const handbook = whole()
    const { terms: _terms, ...year } = handbook.policies['the-fiscal-year'] as StatementPolicy
    handbook.policies['the-fiscal-year'] = { ...year, text: 'Our year starts when the season does.' }
    const ask = await asker(handbook)
    expect(ask(CONFIRMING, { roles: ['officers'] }).allow).toBe(true)
  }, 120_000)
})

describe('an answer that may not be there', () => {
  it('has a policy that is built all the same, where no case fits and nothing else is said', async () => {
    const handbook = emptyHandbook('Test')
    answer(handbook, 'checking-somebodys-details')
    answer(handbook, 'what-we-know-about-people')
    answer(handbook, 'dues-each-year')
    // As the editor allows, and the checks refuse: so from a folder that was changed by hand.
    for (const id of ['who-checks-somebodys-details', 'putting-a-detail-right', 'locking-a-checked-detail', 'who-sees-the-list-of-members', 'who-keeps-the-record-of-dues']) {
      const policy = handbook.policies[id] as ChoicePolicy
      delete policy.otherwise
      Object.assign(policy, { cases: [], examples: [], facts: [] })
    }
    const ask = await asker(handbook)
    const facts = { roles: [], 'which-detail': 'address', 'person-asked': true, 'on-probation': false }
    for (const standard of ['membership.fairgarden.org/policies/member-list', 'membership.fairgarden.org/policies/dues-keeping', ...['verifying', 'correcting', 'locking'].map((id) => `accounts.fairgarden.org/policies/${id}`)]) {
      expect(ask(standard, facts).allow, standard).toBe(false)
      if (!standard.endsWith('locking')) expect(ask(standard, { ...facts, roles: ['officers'] }).allow, standard).toBe(true)
    }
  }, 120_000)
})
