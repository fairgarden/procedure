import { describe, expect, it } from 'vitest'
import { addCommittee, addPosition } from '../lib/forms/outline.ts'
import { authorityIn, policiesOf } from '../lib/handbook/authority.ts'
import { setVoters } from '../lib/handbook/bodies.ts'
import { COMMON_NAMES, oneOfThem } from '../lib/handbook/calling.ts'
import { formFor, itemIn, questionsIn } from '../lib/handbook/checklist.ts'
import { pathOf } from '../lib/handbook/files.ts'
import { letInBy, whoeverIn } from '../lib/handbook/left-to.ts'
import { recordOfDues } from '../lib/handbook/library/dues-kept.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type Id } from '../lib/handbook/model.ts'
import { usualAnswers } from '../lib/handbook/questions.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { takeUpdate, updatesIn } from '../lib/handbook/updates.ts'
import { digestOfThing } from '../lib/handbook/written.ts'
import { answering, type Given } from './helpers/answering.ts'
import { asker } from './helpers/asking.ts'

/**
 * Whoever an answer names is who an app lets do it: each of them, and nobody
 * its words do not. Asked by role, of whole documents built with the pinned
 * OPA. Where the words are nothing the apps can go by, the draft says so.
 */

const [CHECKING, PEOPLE, APPLICANTS, DUES] = ['checking-somebodys-details', 'what-we-know-about-people', 'looking-over-applicants', 'dues-each-year'].map((id) => STARTERS.find((starter) => starter.id === id)!)
const membership = (id: Id) => `membership.fairgarden.org/policies/${id}`
const accounts = (id: Id) => `accounts.fairgarden.org/policies/${id}`

const group = (): Handbook => {
  const handbook = emptyHandbook('Maple Street')
  addPosition(handbook, 'Secretary', ['officers'])
  addPosition(handbook, 'Clerk', [])
  for (const name of ['Credentialing Committee', 'Membership Committee', 'Operations and Maintenance Committee']) addCommittee(handbook, name)
  return handbook
}
const answered = (from: typeof CHECKING, given: Given = {}, handbook = group()): Handbook => {
  buildStarter(handbook, from, answering(from.questions!, given))
  return handbook
}
/** As somebody does on the policy's own page: other words, and the answer keeps its id. */
const reword = (handbook: Handbook, policy: Id, outcome: Id, label: string): Handbook => {
  ;(handbook.policies[policy] as ChoicePolicy).outcomes.find(({ id }) => id === outcome)!.label = label
  return handbook
}
const said = (handbook: Handbook) => problemsIn(handbook).flatMap(({ code, level, what }) => (/^(?:answer|who)-/.test(code) ? [`${level} ${code}: ${what}`] : []))

const SECRETARY = ['Secretary']
const CLERK = ['Clerk']
const CREDENTIALING = ['Credentialing Committee']
const MEMBERSHIP = ['Membership Committee']
const NOBODY: string[] = []
const detail = { 'which-detail': 'address', 'person-asked': true }

describe('whoever some words name', () => {
  const read = (words: string, everybody = false) => whoeverIn(group(), words, { everybody })
  const [SEC, CRED, MEM] = ['position:secretary', 'committee:credentialing-committee', 'committee:membership-committee'] as const

  it.each([
    ['the secretary', [SEC]],
    ['the secretary or the Credentialing Committee', [SEC, CRED]],
    ['the secretary and the Credentialing Committee', [SEC, CRED]],
    ['the clerk, the secretary, or the Credentialing Committee', ['position:clerk', SEC, CRED]],
    ['either the secretary or an officer', [SEC, 'officers']],
    ['the Operations and Maintenance Committee or the secretary', ['committee:operations-and-maintenance-committee', SEC]],
    ['the members on the Membership Committee', [MEM]],
    ['the members of the Credentialing Committee', [CRED]],
    ['anybody on the Credentialing Committee', [CRED]],
    ['the chair of the Credentialing Committee', ['position:credentialing-committee-head']],
  ])('is each of them: %s', (words, roles) => {
    expect(read(words)).toEqual({ roles, unknown: [] })
  })

  // As people say it of one of several, and of their own.
  it.each([
    ['any of the officers', ['officers']],
    ['one of the officers', ['officers']],
    ['our secretary', [SEC]],
    ['the Membership Committee members', [MEM]],
    ['our secretary, one of the officers or the Membership Committee members', [SEC, 'officers', MEM]],
  ])('is as they are called: %s', (words, roles) => {
    expect(read(words)).toEqual({ roles, unknown: [] })
  })

  it('is nobody at all where any of them is nobody here, and says who that is', () => {
    expect(read('the secretary or our greeter')).toEqual({ roles: [], unknown: ['our greeter'] })
    // Nor is it all of the members, or the whole of a committee, where it may be fewer.
    for (const words of ['our members', 'the garden members', 'the new Membership Committee members', 'one of the officers’ friends', 'any of the officers but the clerk', 'our clerk’s deputy']) expect(read(words, true).roles, words).toEqual([])
  })

  it.each([
    'the secretary, once two officers agree',
    'the secretary and the clerk together',
    'both the secretary and the clerk',
    'anybody but the secretary or the clerk',
    'the secretary, with the Credentialing Committee',
    'two officers',
    'not the secretary but the Credentialing Committee',
  ])('is nobody where they say more than who: %s', (words) => {
    expect(read(words)).toEqual({ roles: [], unknown: [words] })
  })

  it('is everybody who belongs only where the words are that and nothing more, and where it can be', () => {
    for (const words of ['the members', 'every member', 'all members', 'the members in good standing']) {
      expect(read(words, true).roles).toEqual(['membership'])
      expect(read(words).roles).toEqual([])
    }
    for (const words of ['the members with a key', 'the members of the choir', 'the members at a meeting', 'the members who have a key']) expect(read(words, true).roles).toEqual([])
  })

  it('is the chair of a committee only where it has one, and never all of it', () => {
    const handbook = group()
    delete handbook.committees['credentialing-committee'].head
    expect(whoeverIn(handbook, 'the chair of the Credentialing Committee').roles).toEqual([])
  })

  it('is the whole membership anywhere else too only with a place or a time after it', () => {
    const handbook = group()
    const is = (words: string) => authorityIn(handbook, words)
    for (const words of ['the members', 'The members present', 'the members at a meeting', 'the members at their next meeting', 'the members, by vote at a meeting', 'the members once a year']) expect(is(words), words).toBe('membership')
    for (const words of ['the members on the Membership Committee', 'the members with a key', 'the members in good standing', 'the members or the clerk']) expect(is(words), words).toBeUndefined()
  })
})

/**
 * Words that name somebody here, and say more than that, or that somebody else
 * is there too. Whatever is in the way, it lets in an officer and nobody else.
 */
describe('words with somebody in them who is nobody here', () => {
  const garden = (): Handbook => {
    const handbook = group()
    for (const title of ['President', 'Treasurer']) addPosition(handbook, title, [])
    for (const name of ['Garden Committee', 'Events Committee']) addCommittee(handbook, name)
    return handbook
  }
  const everybodys = { secretary: SECRETARY, clerk: CLERK, president: ['President'], treasurer: ['Treasurer'], garden: ['Garden Committee'], 'garden head': ['Garden Committee Head'], events: ['Events Committee'], member: NOBODY }

  /** Whom each of the four that go by who is named lets in, asked by role; and what the page beside each says. */
  const letIn = async (words: string) => {
    const handbook = garden()
    answered(CHECKING, { who: words, right: 'also' }, handbook)
    answered(PEOPLE, { list: 'named', named: words }, handbook)
    answered(DUES, { 'kept-by': words }, handbook)
    const ask = await asker(handbook)
    const facts = { 'which-detail': 'legal-name', 'person-asked': false, 'on-probation': false }
    const asked = [accounts('verifying'), accounts('correcting'), membership('member-list'), membership('dues-keeping')]
    const shown = ['who-checks-somebodys-details', 'putting-a-detail-right', 'who-sees-the-list-of-members', 'who-keeps-the-record-of-dues']
    return {
      may: asked.map((standard) => Object.entries(everybodys).flatMap(([name, roles]) => (ask(standard, { ...facts, roles }).allow ? [name] : []))),
      shown: shown.map((policy) => letInBy(handbook, policy)!.by.map(({ who }) => who)),
    }
  }
  const each = <T,>(one: T) => Array.from({ length: 4 }, () => one)

  it.each([
    'the heads of the Garden Committee and the Events Committee',
    'any officer excluding the treasurer and the Garden Committee',
    'any officer besides the treasurer and the Garden Committee',
    'any officer apart from the treasurer and the Garden Committee',
    'anybody outside the Events Committee and the Garden Committee',
    'the president instead of the treasurer or the Garden Committee',
    'somebody chosen by the president or the Garden Committee',
    'somebody picked by the president or the Garden Committee',
    'whoever is named by the president or the Garden Committee',
    'a delegate of the president or the Garden Committee',
    'a majority of the officers and the Garden Committee',
    'the Garden Committee, the president permitting',
    'the Garden Committee, an officer being present',
    'the Garden Committee and a witness',
    'the Grounds and Events Committee',
    'every member, the treasurer permitting',
    'the members, the new ones apart',
  ])('lets in nobody but an officer: %s', async (words) => {
    expect(await letIn(words)).toEqual({ may: each(['secretary']), shown: each([[]]) })
  }, 60_000)

  it.each([
    ['the treasurer, the Garden Committee or the Events Committee', ['secretary', 'treasurer', 'garden', 'garden head', 'events'], ['position:treasurer', 'committee:garden-committee', 'committee:events-committee']],
    // It can be read both ways: whoever wrote it sees which it is.
    ['the head of the Garden Committee or the Events Committee', ['secretary', 'garden head', 'events'], ['position:garden-committee-head', 'committee:events-committee']],
    ['our clerk, or one of the officers', ['secretary', 'clerk'], ['position:clerk', 'officers']],
    ['the Garden Committee members', ['secretary', 'garden', 'garden head'], ['committee:garden-committee']],
  ])('lets in each of them where everybody is somebody, and says so: %s', async (words, may, shown) => {
    expect(await letIn(words)).toEqual({ may: each(may), shown: each([shown]) })
  }, 60_000)
})

describe('whom the apps let in, as the page beside a policy says it', () => {
  const shown = (handbook: Handbook, policy: Id) => {
    const { locks, by } = letInBy(handbook, policy)!
    return { locks, by: by.map(({ answer, who }) => [answer, who]) }
  }
  const [LIST, RIGHT, LOCKING, CHECKED] = ['who-sees-the-list-of-members', 'putting-a-detail-right', 'locking-a-checked-detail', 'who-checks-somebodys-details']

  it('is what the rule has for each answer', () => {
    expect(shown(answered(PEOPLE), LIST)).toEqual({ locks: false, by: [['every member', 'everybody']] })
    expect(shown(answered(PEOPLE, { list: 'settled' }), LIST)).toEqual({ locks: false, by: [['every member whose trial is over', 'in-full']] })
    expect(shown(answered(PEOPLE, { list: 'named', named: 'the members' }), LIST)).toEqual({ locks: false, by: [['the members', 'everybody']] })
    expect(shown(reword(answered(PEOPLE), LIST, 'every-member', 'a few of us'), LIST)).toEqual({ locks: false, by: [['a few of us', []]] })
    expect(shown(answered(CHECKING), RIGHT)).toEqual({ locks: false, by: [['the secretary', ['position:secretary']], ['nobody but them', 'nobody']] })
    expect(shown(answered(CHECKING, { right: 'never' }), RIGHT)).toEqual({ locks: false, by: [['nobody but them', 'nobody']] })
    expect(shown(reword(answered(CHECKING, { right: 'also' }), RIGHT, 'whoever', 'whoever it is about'), RIGHT)).toEqual({ locks: false, by: [['whoever it is about', 'nobody']] })
  })

  it('is whoever checks a detail, for locking one, and nobody where none is locked', () => {
    expect(shown(answered(CHECKING), LOCKING)).toEqual({ locks: true, by: [] })
    const locked = answered(CHECKING, { who: 'the clerk or the Credentialing Committee', locked: ['address'] })
    expect(shown(locked, LOCKING)).toEqual({ locks: true, by: [['the clerk or the Credentialing Committee', ['position:clerk', 'committee:credentialing-committee']]] })
    expect(shown(reword(structuredClone(locked), LOCKING, 'locked', 'kept as it is'), LOCKING)).toEqual({ locks: true, by: [] })
    delete locked.policies[CHECKED]
    expect(shown(locked, LOCKING)).toEqual({ locks: true, by: [['', []]] })
  })

  it('is nothing for a policy that is about something else', () => {
    const handbook = answered(APPLICANTS)
    for (const id of Object.keys(handbook.policies)) expect(letInBy(handbook, id), id).toBeUndefined()
    expect(letInBy(handbook, 'no-such-policy')).toBeUndefined()
  })
})

/** Whoever belongs is a gardener, a resident, or one of the staff: some words are the same for one as for many. */
describe('a group with its own word for whoever belongs', () => {
  const WHOLE: Record<string, string> = { unit: 'unit owners', voting: 'voting members' }
  const WORDS = [...COMMON_NAMES.map((name) => WHOLE[name] ?? name), 'crew', 'clergy', 'faculty', 'kin']
  const called = (many: string) => ({ member: { one: oneOfThem(many), many } })
  const LIST = 'who-sees-the-list-of-members'
  const answers = ['members', 'settled'] as const
  /** The draft objects to nothing, and the rule still knows the answer by its id. */
  const stands = (handbook: Handbook, list: (typeof answers)[number], what: string) => {
    expect(said(handbook), what).toEqual([])
    expect(letInBy(handbook, LIST)!.by.map(({ who }) => who), what).toEqual([list === 'members' ? 'everybody' : 'in-full'])
  }

  it.each(answers)('has a policy that nobody changed stand as it is, by any of those words, and after another is taken: %s', (list) => {
    for (const many of WORDS) {
      const from = group()
      setVoters(from, called(many))
      answered(PEOPLE, { list }, from)
      stands(from, list, many)
      for (const next of ['residents', 'staff', 'members']) {
        const since = structuredClone(from)
        setVoters(since, called(next))
        stands(since, list, `${many}, and ${next} since`)
      }
      const to = answered(PEOPLE, { list })
      setVoters(to, called(many))
      stands(to, list, `members, and ${many} since`)
    }
    // Nobody but its directors, where the board alone decides.
    const board = answered(PEOPLE, { list })
    setVoters(board, { boardRun: true })
    stands(board, list, 'directors')
  })

  it('is told what it was in its own words, where somebody did change it', () => {
    const before = (member?: string) => {
      const handbook = group()
      if (member) setVoters(handbook, called(member))
      const list = reword(answered(PEOPLE, {}, handbook), LIST, 'every-member', 'a few of us')
      return problemsIn(list).find(({ code }) => code === 'answer-reworded')?.before
    }
    expect([before(), before('gardeners'), before('staff')]).toEqual(['every member', 'every gardener', 'every staff'])
  })

  it('has everybody let in, where they are called the same as one of them', async () => {
    const handbook = group()
    setVoters(handbook, called('staff'))
    answered(PEOPLE, {}, handbook)
    const ask = await asker(handbook)
    expect(ask(membership('member-list'), { roles: [], 'on-probation': false }).allow).toBe(true)
    expect(whoeverIn(handbook, 'every staff', { everybody: true }).roles).toEqual(['membership'])
  }, 60_000)
})

describe('who an app lets do something', () => {
  const may = async (handbook: Handbook, standard: string, facts: object, among: Record<string, string[]>) => {
    const ask = await asker(handbook)
    return Object.entries(among).flatMap(([name, roles]) => (ask(standard, { ...facts, roles }).allow ? [name] : []))
  }
  const all = { nobody: NOBODY, secretary: SECRETARY, clerk: CLERK, credentialing: CREDENTIALING, membership: MEMBERSHIP }
  const on = { 'on-probation': false }

  it('is the secretary or the Credentialing Committee, as the owner says it: each of them checks, puts right and locks', async () => {
    const handbook = answered(CHECKING, { who: 'the clerk or the Credentialing Committee', locked: ['address'] })
    expect(said(handbook)).toEqual([])
    for (const each of ['verifying', 'correcting', 'locking']) expect(await may(handbook, accounts(each), detail, all), each).toEqual(['secretary', 'clerk', 'credentialing'])
  }, 60_000)

  it('is the committee, and not every member, where the list is for the members on it', async () => {
    for (const [named, who] of [['the members on the Membership Committee', ['secretary', 'membership']], ['the members with a key', ['secretary']], ['the members in good standing', Object.keys(all)]] as const) {
      expect(await may(answered(PEOPLE, { list: 'named', named }), membership('member-list'), on, all), named).toEqual(who)
    }
    expect(said(answered(PEOPLE, { list: 'named', named: 'the members with a key' }))).toEqual(['advice who-is-nobody: the members with a key'])
  }, 60_000)

  it('goes by the words once they are changed by hand, where they name somebody', async () => {
    const list = reword(answered(PEOPLE), 'who-sees-the-list-of-members', 'every-member', 'the officers')
    expect(said(list)).toEqual([])
    expect(await may(list, membership('member-list'), on, all)).toEqual(['secretary'])
    const right = reword(answered(CHECKING, { right: 'never' }), 'putting-a-detail-right', 'themselves', 'the Credentialing Committee')
    expect(await may(right, accounts('correcting'), detail, all)).toEqual(['secretary', 'credentialing'])
  }, 60_000)

  it('is nobody but an officer where the words are no longer those the rule knows, and the draft objects', async () => {
    const list = reword(answered(PEOPLE), 'who-sees-the-list-of-members', 'every-member', 'a few of us')
    expect(said(list)).toEqual(['error answer-reworded: a few of us'])
    expect(await may(list, membership('member-list'), on, all)).toEqual(['secretary'])
    // Locked, by an answer that said the opposite; and open, by one that said it was locked: neither locks anything.
    for (const [locked, outcome, words] of [[[], 'open', 'locked, and is changed only once the change is checked'], [['legal-name', 'preferred-name', 'address', 'residence'], 'locked', 'theirs to change at any time']] as const) {
      const handbook = reword(answered(CHECKING, { locked }), 'locking-a-checked-detail', outcome, words)
      expect(said(handbook)).toEqual([`error answer-reworded: ${words}`])
      expect(await may(handbook, accounts('locking'), detail, all)).toEqual([])
    }
    // What is wrong is theirs alone to put right in other words than the template's, too.
    for (const words of ['only the person themselves', 'nobody', 'whoever it is about']) {
      const right = reword(answered(CHECKING, { right: 'also' }), 'putting-a-detail-right', 'whoever', words)
      expect(said(right), words).toEqual([`error answer-unknown: ${words}`])
      expect(await may(right, accounts('correcting'), detail, all), words).toEqual([])
    }
  }, 60_000)

  it('is an officer’s alone where the words say more than who, as the policy says that an officer always can', async () => {
    const words = 'the clerk, once two officers agree'
    const handbook = answered(CHECKING, { who: words, right: 'never' })
    expect(said(handbook)).toEqual([`advice who-is-nobody: ${words}`])
    expect(await may(handbook, accounts('verifying'), detail, all)).toEqual(['secretary'])
  }, 60_000)

  it('is said while it is written where it is nobody here, or not any more', () => {
    expect(said(answered(CHECKING, { who: 'the members' }))).toEqual(['advice who-is-nobody: the members', 'advice who-is-nobody: the members'])
    const renamed = answered(CHECKING, { who: 'the Credentialing Committee', right: 'never' })
    expect(said(renamed)).toEqual([])
    renamed.committees['credentialing-committee'].name = 'Records Committee'
    expect(said(renamed)).toEqual(['advice who-is-nobody: the Credentialing Committee'])
    // Before anybody has said who does what, there is nobody to be.
    expect(said(answered(CHECKING, {}, emptyHandbook('Test')))).toEqual([])
    // The whole membership is not offered for it.
    const who = questionsIn(group(), formFor(CHECKING)!).find(({ id }) => id === 'who')
    expect(who).toMatchObject({ who: true, some: true })
  })

  it('is one name alone for who welcomes somebody, as before, and the draft says so', async () => {
    const handbook = answered(APPLICANTS, { who: 'the clerk or the Membership Committee' })
    expect(said(handbook)).toEqual(['advice who-is-several: the clerk or the Membership Committee'])
    expect(await may(handbook, membership('confirming'), {}, all)).toEqual(['secretary'])
    expect(said(answered(APPLICANTS, { who: 'our greeter' }))).toEqual(['advice who-is-nobody: our greeter'])
    expect(said(answered(APPLICANTS, { who: 'the clerk or our greeter' }))).toEqual(['advice who-is-several: the clerk or our greeter'])
    // One of them alone, in words that were nobody's before, and still are.
    expect(said(answered(APPLICANTS, { who: 'our clerk' }))).toEqual(['advice who-is-nobody: our clerk'])
    expect((policiesOf(handbook)['who-looks-over-an-applicant'] as ChoicePolicy).outcomes).toEqual([{ id: 'whoever', label: 'the clerk or the Membership Committee' }])
  }, 60_000)

  it('is whoever is called that now, once a committee took another name and a new one has its old one', async () => {
    const handbook = answered(CHECKING, { who: 'the Records Committee' }, (() => {
      const before = group()
      addCommittee(before, 'Garden Committee')
      before.committees['garden-committee'].name = 'Records Committee'
      addCommittee(before, 'Garden Committee')
      return before
    })())
    expect(await may(handbook, accounts('verifying'), detail, { garden: ['Garden Committee'], records: ['Records Committee'] })).toEqual(['records'])
  }, 60_000)

  it('keeps the record of dues: the treasurer, where there is one, or whoever is named, and any officer', async () => {
    const handbook = group()
    const picked = () => questionsIn(handbook, formFor(DUES)!).find(({ id }) => id === 'kept-by')?.value
    expect(picked()).toBe('an officer')
    addPosition(handbook, 'Treasurer', [])
    expect(picked()).toBe('the treasurer')
    expect(await may(group(), membership('dues-keeping'), {}, all)).toEqual(['secretary'])
    const kept = answered(DUES, { 'kept-by': 'the treasurer or the clerk' }, handbook)
    expect(await may(kept, membership('dues-keeping'), {}, { ...all, treasurer: ['Treasurer'] })).toEqual(['secretary', 'clerk', 'treasurer'])
    const { lead, outcomes, notes } = kept.policies['who-keeps-the-record-of-dues'] as ChoicePolicy
    expect(`${lead} ${outcomes[0].label}. ${notes}`).toBe('The record of who has paid their dues is kept by the treasurer or the clerk. They see what everybody has paid, and each member sees their own. An officer can do it as well.')
  }, 60_000)

  it('offers whoever the documents say keeps the record of dues already, in either form, and the treasurer only where they say nobody', () => {
    const handbook = group()
    addPosition(handbook, 'Treasurer', [])
    const standing = itemIn(handbook, 'good-standing')!.form!
    const picked = (form = formFor(DUES)!, of = handbook) => questionsIn(of, form).find(({ id }) => id === 'kept-by')?.value
    expect([picked(), picked(standing)]).toEqual(['the treasurer', 'the treasurer'])
    const collected = structuredClone(handbook)
    standing.build(handbook, answering(standing.questions, { dues: 'yes', 'kept-by': 'the Membership Committee' }))
    expect(picked()).toBe('the Membership Committee')
    // Taken as it comes, they collect them and write them down as well.
    const form = formFor(DUES)!
    form.build(handbook, usualAnswers(questionsIn(handbook, form)))
    expect(handbook.procedures['collecting-the-dues'].steps.map(({ actor }) => actor)).toEqual(Array(4).fill('The Membership Committee'))
    // Whatever was said here is still what was said.
    answered(DUES, { 'kept-by': 'the clerk' }, handbook)
    expect(picked()).toBe('the clerk')
    // The other way around, where the bylaws’ form would write over it.
    answered(DUES, { 'kept-by': 'the clerk' }, collected)
    expect(picked(standing, collected)).toBe('the clerk')
    // A policy of the group's own for it, and one whose answer turns on something.
    const own = group()
    own.policies.books = { ...recordOfDues('the Credentialing Committee'), id: 'books', standard: membership('dues-keepers') }
    expect(picked(undefined, own)).toBe('the Credentialing Committee')
    const turning = own.policies.books as ChoicePolicy
    turning.cases = [{ id: 'one', condition: { match: 'any', tests: [] }, outcome: 'whoever' }]
    expect(picked(undefined, own)).toBe('an officer')
  })

  it('has whoever keeps the record of dues collect them, and offers that to a group whose steps are the template’s, never over its own words', () => {
    const actors = (handbook: Handbook) => handbook.procedures['collecting-the-dues'].steps.map(({ actor }) => actor)
    expect(actors(answered(DUES, { 'kept-by': 'the clerk' }))).toEqual(Array(4).fill('The clerk'))
    // As an earlier release wrote it, where there is no treasurer.
    const older = (change: (handbook: Handbook) => void = () => undefined) => {
      const handbook = answered(DUES, { 'kept-by': 'an officer' })
      const steps = handbook.procedures['collecting-the-dues'].steps
      for (const step of steps.slice(0, 3)) step.actor = 'The treasurer'
      const path = pathOf('procedures', 'collecting-the-dues')
      handbook.written![path] = { ...handbook.written![path], digest: digestOfThing(handbook.procedures['collecting-the-dues']), of: 'an earlier release' }
      change(handbook)
      const [thing] = updatesIn(handbook).flatMap(({ things }) => things.filter((each) => each.path === path))
      return { handbook, path, thing }
    }
    const { handbook, path, thing } = older()
    expect(thing).toMatchObject({ edited: 'no' })
    expect(actors(handbook).slice(0, 3)).toEqual(Array(3).fill('The treasurer'))
    expect(takeUpdate(handbook, path)).toBe(true)
    expect(actors(handbook)).toEqual(Array(4).fill('An officer'))
    // Changed since by the group, it is shown beside theirs, as theirs.
    expect(older((changed) => void (changed.procedures['collecting-the-dues'].steps[0].actor = 'Ana')).thing).toMatchObject({ edited: 'yes' })
  })
})
