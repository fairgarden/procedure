import { describe, expect, it } from 'vitest'
import { formFor, itemIn, questionsIn, standingOfItem } from '../lib/handbook/checklist.ts'
import { addCommittee, addPosition } from '../lib/forms/outline.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { MILESTONES } from '../lib/handbook/milestones.ts'
import { standardNamed, standardsIn } from '../lib/handbook/standards.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { updatesIn } from '../lib/handbook/updates.ts'
import { digestOfThing } from '../lib/handbook/written.ts'
import { answering, type Given } from './helpers/answering.ts'
import { asker } from './helpers/asking.ts'

/**
 * What the members and id services ask: who sees the list of members, and who
 * may check, correct and lock a detail in somebody's account. Each as they ask
 * it, by its standard, of documents written from the answers to the questions,
 * built with procedure's own policies as a distribution builds them.
 */

const LIST = 'membership.fairgarden.org/policies/member-list'
const VERIFYING = 'accounts.fairgarden.org/policies/verifying'
const CORRECTING = 'accounts.fairgarden.org/policies/correcting'
const LOCKING = 'accounts.fairgarden.org/policies/locking'
const SHARING = 'accounts.fairgarden.org/policies/sharing'

const starter = (id: string) => STARTERS.find((candidate) => candidate.id === id)!
const [CHECKING, PEOPLE, ACCOUNTS] = ['checking-somebodys-details', 'what-we-know-about-people', 'accounts-on-our-site'].map(starter)

/** A group with a secretary, somebody who greets people, and a committee for each. */
const group = (): Handbook => {
  const handbook = emptyHandbook('Maple Street')
  addPosition(handbook, 'Secretary', ['officers'])
  for (const name of ['Credentialing Committee', 'Membership Committee']) addCommittee(handbook, name)
  return handbook
}
const answered = (from: typeof CHECKING, given: Given = {}, handbook = group()): Handbook => {
  buildStarter(handbook, from, answering(from.questions!, given))
  return handbook
}

const OFFICER = ['Secretary']
const COMMITTEE = ['Credentialing Committee']
const MEMBER: string[] = []
const DETAILS = ['legal-name', 'preferred-name', 'address', 'residence']

describe('the questions two services ask', () => {
  it('are standards of their own, told what the services know', () => {
    expect([LIST, VERIFYING, CORRECTING, LOCKING].map((name) => [standardNamed(name)?.kind, standardNamed(name)?.facts])).toEqual([
      ['permission', { roles: 'choice', 'on-probation': 'yes-no' }],
      ['permission', { roles: 'choice', 'which-detail': 'choice' }],
      ['permission', { roles: 'choice', 'which-detail': 'choice', 'person-asked': 'yes-no' }],
      ['permission', { roles: 'choice', 'which-detail': 'choice' }],
    ])
  })

  it('are answered from what the templates write, by the standards they fill', () => {
    const handbook = answered(PEOPLE, {}, answered(CHECKING))
    const filled = standardsIn(handbook)
    expect(['membership.fairgarden.org/policies/list-readers', ...['checkers', 'corrections', 'locks'].map((id) => `accounts.fairgarden.org/policies/${id}`)].map((name) => filled.get(name)?.id)).toEqual([
      'who-sees-the-list-of-members',
      'who-checks-somebodys-details',
      'putting-a-detail-right',
      'locking-a-checked-detail',
    ])
  })

  it('have an answer where the documents say nothing: everybody sees the list, an officer checks and corrects what was asked about, and nobody locks', async () => {
    const ask = await asker(group())
    for (const probation of [true, false]) expect(ask(LIST, { roles: MEMBER, 'on-probation': probation }).allow).toBe(true)
    for (const detail of DETAILS) {
      expect(ask(VERIFYING, { roles: OFFICER, 'which-detail': detail }).allow).toBe(true)
      expect(ask(CORRECTING, { roles: OFFICER, 'which-detail': detail, 'person-asked': true }).allow).toBe(true)
      expect(ask(CORRECTING, { roles: OFFICER, 'which-detail': detail, 'person-asked': false }).allow).toBe(false)
      expect(ask(LOCKING, { roles: OFFICER, 'which-detail': detail }).allow).toBe(false)
      for (const roles of [MEMBER, COMMITTEE]) {
        expect(ask(VERIFYING, { roles, 'which-detail': detail }).allow).toBe(false)
        expect(ask(CORRECTING, { roles, 'which-detail': detail, 'person-asked': true }).allow).toBe(false)
      }
    }
  }, 60_000)
})

describe('who may see the list of members', () => {
  const who = { member: { roles: MEMBER, 'on-probation': false }, newcomer: { roles: MEMBER, 'on-probation': true }, officer: { roles: OFFICER, 'on-probation': false }, committee: { roles: ['Membership Committee'], 'on-probation': false } }

  it.each([
    ['members', 'every member', { member: true, newcomer: true, officer: true, committee: true }],
    ['settled', 'every member whose trial is over', { member: true, newcomer: false, officer: true, committee: true }],
    ['named', 'the Membership Committee', { member: false, newcomer: false, officer: true, committee: true }],
  ])('is as it was answered: %s', async (list, says, may) => {
    const handbook = answered(PEOPLE, { list, named: 'the Membership Committee' })
    const { lead, outcomes, notes } = handbook.policies['who-sees-the-list-of-members'] as ChoicePolicy
    expect(`${lead} ${outcomes[0].label}`).toBe(`The list of members is for ${says}`)
    expect(notes).toContain('Every member is on it, by the name they go by, unless their membership has lapsed or is suspended')
    const ask = await asker(handbook)
    expect(Object.fromEntries(Object.entries(who).map(([each, facts]) => [each, ask(LIST, facts).allow]))).toEqual(may)
  }, 60_000)

  it('is every member, as picked already, and offers the committee there is for it', () => {
    const questions = questionsIn(group(), formFor(PEOPLE)!)
    expect(questions.find(({ id }) => id === 'list')?.value).toBe('members')
    expect(questions.find(({ id }) => id === 'named')?.value).toBe('the Membership Committee')
  })
})

describe('checking somebody’s details', () => {
  it('is on the checklist of everybody, once more people join', () => {
    const handbook = group()
    const item = itemIn(handbook, 'checking-details')!
    expect(item.milestone).toBe('growing')
    expect(MILESTONES.indexOf('growing')).toBeGreaterThan(0)
    expect(standingOfItem(handbook, item)).toBe('open')
    expect(standingOfItem(answered(CHECKING), item)).toBe('settled')
  })

  it('is the secretary’s as picked already, or the credentialing committee’s where there is one', () => {
    const who = (handbook: Handbook) => questionsIn(handbook, formFor(CHECKING)!).find(({ id }) => id === 'who')?.value
    expect(who(emptyHandbook('Test'))).toBe('the secretary')
    expect(who(group())).toBe('the Credentialing Committee')
  })

  it('lets whoever it is left to check every detail, and any officer, and nobody else', async () => {
    const ask = await asker(answered(CHECKING, { who: 'the Credentialing Committee' }))
    for (const detail of DETAILS) {
      for (const roles of [OFFICER, COMMITTEE]) {
        expect(ask(VERIFYING, { roles, 'which-detail': detail })).toEqual({ allow: true, reasons: {}, missing: [] })
        // As picked already: once the person has asked, and nothing is locked.
        expect(ask(CORRECTING, { roles, 'which-detail': detail, 'person-asked': true }).allow).toBe(true)
        expect(Object.keys(ask(CORRECTING, { roles, 'which-detail': detail, 'person-asked': false }).reasons!)).toContain('not-asked')
        expect(ask(LOCKING, { roles, 'which-detail': detail }).allow).toBe(false)
      }
      expect(Object.keys(ask(VERIFYING, { roles: MEMBER, 'which-detail': detail }).reasons!)).toEqual(['not-theirs'])
      expect(ask(CORRECTING, { roles: MEMBER, 'which-detail': detail, 'person-asked': true }).allow).toBe(false)
    }
    expect(ask(VERIFYING, { 'which-detail': 'residence' })).toEqual({ allow: false, reasons: {}, missing: ['roles'] })
  }, 60_000)

  it('is an officer’s where it is left to somebody that the documents know nothing else of', async () => {
    const ask = await asker(answered(PEOPLE, { list: 'named', named: 'the clerk' }, answered(CHECKING, { who: 'the clerk', locked: ['address'] })))
    const facts = { 'which-detail': 'address', 'person-asked': true, 'on-probation': false }
    for (const standard of [LIST, VERIFYING, CORRECTING, LOCKING]) {
      expect([OFFICER, ['clerk'], MEMBER].map((roles) => ask(standard, { ...facts, roles }).allow), standard).toEqual([true, false, false])
    }
  }, 60_000)

  it('lets a detail be put right as it was answered: without their asking, or by nobody but them', async () => {
    const facts = (roles: string[], asked: boolean) => ({ roles, 'which-detail': 'address', 'person-asked': asked })
    const also = await asker(answered(CHECKING, { who: 'the Credentialing Committee', right: 'also' }))
    for (const asked of [true, false]) {
      expect([OFFICER, COMMITTEE, MEMBER].map((roles) => also(CORRECTING, facts(roles, asked)).allow)).toEqual([true, true, false])
    }
    const never = await asker(answered(CHECKING, { who: 'the Credentialing Committee', right: 'never' }))
    for (const asked of [true, false]) {
      expect([OFFICER, COMMITTEE, MEMBER].map((roles) => never(CORRECTING, facts(roles, asked)).allow)).toEqual([false, false, false])
    }
  }, 60_000)

  it('locks the details that were picked, all of them, or none', async () => {
    const locked = async (picked: string[]) => {
      const ask = await asker(answered(CHECKING, { who: 'the Credentialing Committee', locked: picked }))
      for (const detail of DETAILS) expect(ask(LOCKING, { roles: MEMBER, 'which-detail': detail }).allow).toBe(false)
      for (const roles of [OFFICER, COMMITTEE]) expect(DETAILS.filter((detail) => ask(LOCKING, { roles, 'which-detail': detail }).allow)).toEqual(picked)
    }
    await locked(['legal-name', 'preferred-name'])
    await locked(DETAILS)
  }, 60_000)

  it('says how each is checked, that nothing of a document is kept, and that they are told', () => {
    const { steps } = answered(CHECKING).procedures['somebody-has-a-detail-checked']
    const said = steps.map(({ actor, action, details = '' }) => `${actor} ${action}. ${details}`).join('\n')
    expect(said).toContain('A legal name is checked by a document that they show (such as a driver’s license), a voided check of theirs, or the name on a payment from them.')
    expect(said).toContain('Where they get mail is checked by a letter sent there, with a word in it that they tell whoever checks.')
    expect(said).toContain('people here know them by it')
    expect(said).toContain('no copy, no picture and no number')
    // Every way answered away leaves a sentence still.
    const none = answered(CHECKING, { who: 'the clerk', legal: [], mail: [], lives: [] }).procedures['somebody-has-a-detail-checked'].steps[1]
    expect(none.details).toContain('A legal name is checked in whatever way they and the clerk agree on.')
    const told = answered(CHECKING, { right: 'also' }).policies['putting-a-detail-right']
    expect(told.notes).toContain('told each time what was changed, and by whom')
  })

  it('is said in the words of whoever belongs', () => {
    const handbook = group()
    handbook.organization.member = { one: 'resident', many: 'residents' }
    answered(CHECKING, { 'goes-by': 'two' }, handbook)
    answered(PEOPLE, { list: 'settled' }, handbook)
    expect(handbook.procedures['somebody-has-a-detail-checked'].steps[1].details).toContain('two residents say that they know them by it')
    expect((handbook.policies['who-sees-the-list-of-members'] as ChoicePolicy).outcomes[0].label).toBe('every resident whose trial is over')
    // In no sentence of it; an id is a name of its own.
    const sentences: string[] = []
    JSON.stringify([handbook.policies, handbook.procedures], (_, value: unknown) => (typeof value === 'string' && value.includes(' ') && sentences.push(value), value))
    expect(sentences.filter((text) => /\bmembers?\b/i.test(text))).toEqual([])
    const asked = questionsIn(handbook, formFor(PEOPLE)!).find(({ id }) => id === 'list')
    expect(asked?.label).toBe('Who may see the list of residents?')
  })
})

describe('a legal name, asked about by a service', () => {
  const facts = (detail: string, ours: boolean) => ({ 'which-detail': detail, 'person-agreed': true, 'service-is-ours': ours })
  /** What the id service asks for a legal name: documents from before it know it only as part of the profile. */
  const given = (ask: Awaited<ReturnType<typeof asker>>, ours: boolean) => ['profile', 'legal-name'].every((detail) => ask(SHARING, facts(detail, ours)).allow)

  it('is a detail of its own, which somebody else’s service is not given with a name and an email address', async () => {
    const handbook = answered(ACCOUNTS, { shared: 'basics' })
    const { facts: known, requirements } = handbook.policies['giving-a-service-what-it-asks'] as PermissionPolicy
    expect(known.find(({ id }) => id === 'which-detail')).toMatchObject({ choices: expect.arrayContaining([{ id: 'legal-name', label: 'their legal name' }, { id: 'profile', label: 'the name they go by' }]) })
    expect(requirements.at(-1)!.reason).toBe('Somebody else’s service is given the name they go by and an email address, and nothing more.')
    const ask = await asker(handbook)
    expect([given(ask, false), given(ask, true)]).toEqual([false, true])
    expect(ask(SHARING, facts('profile', false)).allow).toBe(true)
  }, 60_000)

  it('is given by documents from before it was one only where they do not say which details are: those answer that they do not know it', async () => {
    for (const [shared, says] of Object.entries({ any: [true, true], basics: [false, false], ours: [false, true] })) {
      const handbook = answered(ACCOUNTS, { shared })
      const policy = handbook.policies['giving-a-service-what-it-asks'] as PermissionPolicy
      for (const fact of policy.facts) if (fact.type === 'choice') fact.choices = fact.choices.filter(({ id }) => id !== 'legal-name')
      policy.examples = policy.examples.filter(({ facts }) => facts['which-detail'] !== 'legal-name')
      const ask = await asker(handbook)
      expect([given(ask, false), given(ask, true)], shared).toEqual(says)
      // Refused, and never by a reason that is not true: until they are written again, not even our own services are given it.
      expect(ask(SHARING, facts('legal-name', true)).missing, shared).toEqual(shared === 'basics' ? ['which-detail'] : [])
    }
  }, 60_000)

  it('changes nothing that was adopted by itself: what is new in a template is offered, to take or to leave', () => {
    const handbook = answered(PEOPLE, {}, answered(ACCOUNTS, { shared: 'basics' }))
    expect(updatesIn(handbook)).toEqual([])
    // As the release before wrote them: with no list of members, and less exact about the name.
    const path = 'policies/giving-a-service-what-it-asks.json'
    const sharing = handbook.policies['giving-a-service-what-it-asks'] as PermissionPolicy
    sharing.requirements.at(-1)!.reason = 'Somebody else’s service is given a name and an email address, and nothing more.'
    handbook.written![path] = { ...handbook.written![path], digest: digestOfThing(sharing), of: 'the-release-before' }
    const before = structuredClone(handbook)
    expect(updatesIn(handbook).flatMap(({ things }) => things.map((thing) => thing.path))).toEqual([path])
    expect(handbook).toEqual(before)
    // Left alone, it says what it said.
    expect(sharing.requirements.at(-1)!.reason).toContain('given a name and')
  })
})
