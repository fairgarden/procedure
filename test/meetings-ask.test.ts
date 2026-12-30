import { describe, expect, it } from 'vitest'
import { addCommittee, addPosition } from '../lib/forms/outline.ts'
import { checklistOf, everyItemOf } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, namespaceOf, type Handbook, type Id } from '../lib/handbook/model.ts'
import { standardNamed, standardsIn } from '../lib/handbook/standards.ts'
import { answering, type Given } from './helpers/answering.ts'
import { asker, type Answer } from './helpers/asking.ts'

/**
 * What Meetings asks of whole documents, written as the checklist writes them
 * and built as a distribution builds them: who sits where, who runs what, and
 * what a group settled about its minutes, its agendas and its ballots. What it
 * has not said has no answer, and Meetings goes by Robert's Rules.
 */

/** Everything on the checklist, answered as most groups do but for what is given. */
const group = async (first: Given = {}, given: Record<Id, Given> = {}, change?: (handbook: Handbook) => unknown, parent?: Handbook) => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden', ...first }))
  // One at a time, as somebody goes down the list: what one says changes what the next asks.
  for (const id of new Set([...checklistOf(handbook).map((item) => item.id), ...Object.keys(given)])) {
    const { form } = everyItemOf(handbook).find((item) => item.id === id) ?? {}
    form?.build(handbook, answering(form.questions, given[id]))
  }
  change?.(handbook)
  const ask = await asker(handbook, parent)
  return {
    handbook,
    /** Undefined where nothing answers it: the policy has nothing to ask then. */
    ask: (name: string, facts: Record<string, unknown> = {}): Answer | undefined => {
      const standard = `${name.split('/')[0]}.fairgarden.org/policies/${name.split('/')[1]}`
      expect(standardNamed(standard), standard).toBeDefined()
      try {
        return ask(standard, facts)
      } catch (error) {
        if (/is not valid in this instance/.test(String(error))) return undefined
        throw error
      }
    },
  }
}
/** Every position, each in a line: its title, whether somebody is elected to it, and what is known besides. */
const positions = ({ ask }: Group) =>
  (ask('authorities/positions')?.terms?.positions as { title: string; elected: boolean; on: string[]; term?: number; seats?: number }[] | undefined)?.map(({ title, elected, term, seats }) => [title, elected, ...(term ? [`${term} years`] : []), ...(seats ? [`${seats} seats`] : [])].join(', '))
type Group = Awaited<ReturnType<typeof group>>
const seats = ({ ask }: Group, ...roles: string[]) => ask('authorities/seats', { roles })?.terms
const bodies = ({ ask }: Group) => ask('authorities/bodies')?.terms?.bodies as { id: string; name: string; chair?: string; 'keeps-minutes'?: string; joining?: string; meets?: Record<string, string> }[]
const mayOrder = ({ ask }: Group, body: string, ...roles: string[]) => ask('meetings/ordering-the-agenda', { roles, body })?.allow
const mayBook = ({ ask }: Group, body: string, ...roles: string[]) => ask('meetings/booking-the-place', { roles, body })?.allow
const mayWrite = ({ ask }: Group, ...roles: string[]) => ask('authorities/position-keeping', { roles, position: { id: 'greeter', title: 'Greeter' }, elected: false })?.allow

/** The first Tuesday, after work, as most answer. */
const TUESDAY = { often: 'monthly', week: 'first', day: 'tuesday', starts: '18:30', ends: '19:30' }

const [EVENTS, WELCOME] = ['committee:events-committee', 'committee:membership-committee']

const held = ({ ask }: Group, position: string) => ask('meetings/holding-elections', { position })?.terms

describe('a garden with members, as most answer', () => {
  it('has who sits where, and who runs it, and goes by the book for the rest', async () => {
    const garden = await group()
    expect(bodies(garden).slice(0, 3)).toEqual([
      { id: 'membership', name: 'Members', chair: 'President', 'keeps-minutes': 'Secretary', meets: TUESDAY },
      { id: 'executive', name: 'Executive committee', chair: 'President', 'keeps-minutes': 'Secretary' },
      { id: EVENTS, name: 'Events Committee', chair: 'Events Committee Head', 'keeps-minutes': 'Events Committee Head' },
    ])
    expect(seats(garden, 'President')).toEqual({ bodies: ['executive', 'officers'], chairs: ['executive', 'membership'], 'keeps-minutes': [] })
    expect(seats(garden, 'Secretary')).toEqual({ bodies: ['executive', 'officers'], chairs: [], 'keeps-minutes': ['executive', 'membership'] })
    // Somebody with two of them sits on what either does.
    expect(seats(garden, 'Treasurer', 'Membership Committee Head')).toEqual({ bodies: [WELCOME, 'executive', 'officers'], chairs: [WELCOME], 'keeps-minutes': [WELCOME] })
    // Whoever is on a committee, and heads nothing.
    expect(seats(garden, 'Events Committee')).toEqual({ bodies: [EVENTS], chairs: [], 'keeps-minutes': [] })
    expect(seats(garden)).toEqual({ bodies: [], chairs: [], 'keeps-minutes': [] })

    expect(positions(garden)).toEqual(['President', 'Secretary', 'Treasurer', 'Vice President'].map((title) => `${title}, true, 1 years`).concat(['Events Committee Head, true', 'Membership Committee Head, true']))
    // How somebody joins either committee is nowhere said, nor when it meets.
    expect(bodies(garden).filter((body) => 'joining' in body)).toEqual([])
    expect(bodies(garden).flatMap(({ id, meets }) => (meets ? [id] : []))).toEqual(['membership'])
    expect(['President', 'Treasurer', 'Events Committee Head', 'Events Committee'].map((role) => mayWrite(garden, role))).toEqual([true, true, false, false])

    // Of an officer, all that the bylaws and the procedure say. Of the head of a committee, nothing: they are elected some other way.
    expect(held(garden, 'secretary')).toEqual({ seconded: false, runoff: 'everyone', declared: true, method: 'ballot', begins: 'close', 'candidates-days': 14, term: 1, 'in-a-row': 2, 'two-offices': false })
    expect(held(garden, 'events-committee-head')).toEqual({})
    expect(garden.ask('meetings/holding-elections', { position: 'beekeeper' })).toBeUndefined()
    expect(garden.ask('meetings/holding-elections')?.missing).toEqual(['position'])

    expect(garden.ask('meetings/minutes')?.terms).toEqual({ 'draft-due': 7, remind: 2, 'list-names': false })
    expect(garden.ask('meetings/meeting-from-elsewhere')?.terms).toMatchObject({ members: 'in-person', absent: 'no', proxies: false })
    // Neither is anything the group has said.
    expect(garden.ask('meetings/next-agenda')).toBeUndefined()
    expect(garden.ask('meetings/absentee-voting', { matter: 'election' })).toBeUndefined()

    expect(['President', 'Secretary', 'Treasurer'].map((role) => mayOrder(garden, 'membership', role))).toEqual([true, true, false])
    expect(['Events Committee Head', 'Events Committee', 'President'].map((role) => mayOrder(garden, EVENTS, role))).toEqual([true, false, false])
    expect(garden.ask('meetings/ordering-the-agenda', { roles: ['President'] })?.missing).toEqual(['body'])
    // A body that is not theirs is nobody's here to say.
    expect(garden.ask('meetings/ordering-the-agenda', { roles: ['President'], body: 'committee:chess' })).toBeUndefined()

    // The vice president books the places, and each committee's head for that committee.
    expect(garden.ask('meetings/place-keepers')).toMatchObject({ terms: { positions: ['Vice President'], 'committee-heads': true }, missing: [] })
    expect(['Vice President', 'Treasurer', 'Events Committee Head', 'Events Committee'].map((role) => mayBook(garden, 'membership', role))).toEqual([true, true, false, false])
    expect(['Vice President', 'Events Committee Head', 'Membership Committee Head', 'Events Committee'].map((role) => mayBook(garden, EVENTS, role))).toEqual([true, true, false, false])
    expect(garden.ask('meetings/booking-the-place')?.missing).toEqual(['body', 'roles'])
    expect(garden.ask('meetings/booking-the-place', { roles: ['President'], body: 'committee:chess' })).toBeUndefined()
  }, 120_000)
})

describe('a garden that answered otherwise', () => {
  it('is gone by in each of them', async () => {
    const garden = await group(
      {},
      {
        leading: { leads: 'board' },
        directors: { term: '3' },
        'from-elsewhere': { absent: 'beforehand', matters: ['bylaws-amendment', 'election'] },
        'holding-a-meeting': { after: '10', remind: '3', names: 'yes', next: 'yes', booker: 'the greeter or the Events Committee', 'committees-place': 'same' },
        'setting-the-agenda': { keeper: 'the treasurer' },
        'looking-after-our-apps': { positions: 'the bookkeeper or the Events Committee' },
      },
      (handbook) => {
        addPosition(handbook, 'Chair of the Board', ['board'])
        handbook.positions[addPosition(handbook, 'Bookkeeper', [])].chosen = 'appointed'
        handbook.positions[addPosition(handbook, 'Greeter', [])].chosen = 'volunteers'
        handbook.committees['events-committee'].joining = 'open'
        handbook.committees['events-committee'].meets = { often: 'weekly', day: 'wednesday', starts: '18:00' }
        handbook.committees['membership-committee'].joining = 'vote'
        // One that nobody heads yet, for one season's work.
        const { id, head } = addCommittee(handbook, 'Fence Task Force')
        delete handbook.committees[id].head
        delete handbook.positions[head!]
      }
    )
    expect(bodies(garden).find(({ id }) => id === 'board')).toMatchObject({ chair: 'Chair of the Board', 'keeps-minutes': 'Secretary' })
    expect(seats(garden, 'Chair of the Board')).toMatchObject({ chairs: ['board'] })
    expect(bodies(garden).find(({ name }) => name === 'Fence Task Force')).toEqual({ id: 'committee:fence-task-force', name: 'Fence Task Force' })
    // Then whoever is on it has the agenda between them.
    expect(mayOrder(garden, 'committee:fence-task-force', 'Fence Task Force')).toBe(true)
    expect(mayOrder(garden, 'committee:fence-task-force', 'President')).toBe(false)

    expect(garden.ask('meetings/minutes')?.terms).toEqual({ 'draft-due': 10, remind: 3, 'list-names': true })
    expect(garden.ask('meetings/next-agenda')?.terms).toEqual({ 'at-the-meeting': true })
    expect(garden.ask('meetings/meeting-from-elsewhere')?.terms).toMatchObject({ absent: 'beforehand' })
    expect(['bylaws-amendment', 'election', 'other'].map((matter) => garden.ask('meetings/absentee-voting', { matter })?.allow)).toEqual([true, true, false])
    expect(garden.ask('meetings/absentee-voting')).toMatchObject({ allow: false, missing: ['matter'] })
    expect(bodies(garden).flatMap(({ name, joining }) => (joining ? [`${name}: ${joining}`] : []))).toEqual(['Events Committee: open', 'Membership Committee: vote'])
    expect(positions(garden)).toEqual(expect.arrayContaining(['President, true, 1 years', 'Director, true, 3 years', 'Chair of the Board, true, 3 years', 'Events Committee Head, false', 'Bookkeeper, false', 'Greeter, false']))
    // A committee's own day, and the board's as the bylaws settle it.
    expect(Object.fromEntries(bodies(garden).flatMap(({ id, meets }) => (meets ? [[id, meets]] : [])))).toEqual({ membership: TUESDAY, board: { ...TUESDAY, week: 'third' }, [EVENTS]: { often: 'weekly', day: 'wednesday', starts: '18:00' } })
    // One that several share, among them a committee, whose head it is to see to; for a committee as for anybody.
    expect(garden.ask('meetings/place-keepers')?.terms).toEqual({ positions: ['Events Committee Head', 'Greeter'], 'committee-heads': false })
    expect(['Greeter', 'Events Committee', 'Vice President', 'Bookkeeper'].map((role) => mayBook(garden, 'board', role))).toEqual([true, true, true, false])
    expect(mayBook(garden, WELCOME, 'Membership Committee Head')).toBe(false)
    // Whoever writes down who holds which position, and any officer.
    expect(['Bookkeeper', 'Events Committee', 'President', 'Greeter'].map((role) => mayWrite(garden, role))).toEqual([true, true, true, false])
    expect(garden.ask('authorities/position-keeping')).toMatchObject({ allow: false, missing: ['roles'] })
    // Whoever the agenda is left to, besides whoever runs it.
    expect(['Treasurer', 'President', 'Vice President'].map((role) => mayOrder(garden, 'membership', role))).toEqual([true, true, false])
  }, 120_000)
})

describe('an organization of another kind', () => {
  it('has its board as who meets, where that alone votes, and no ballots before a meeting', async () => {
    const board = await group({ votes: 'board' }, { 'from-elsewhere': { absent: 'beforehand' } })
    expect(bodies(board).slice(0, 2)).toEqual([
      { id: 'membership', name: 'Board', chair: 'President', 'keeps-minutes': 'Secretary', meets: TUESDAY },
      { id: 'executive', name: 'Executive committee', chair: 'President', 'keeps-minutes': 'Secretary' },
    ])
    expect(board.ask('meetings/absentee-voting', { matter: 'election' })).toBeUndefined()
    expect(board.ask('meetings/minutes')?.terms).toMatchObject({ 'draft-due': 7 })
  }, 120_000)

  it('has its delegates, where organizations send them', async () => {
    const federation = await group({ votes: 'delegates' }, { 'from-elsewhere': { absent: 'beforehand' } })
    expect(bodies(federation)[0]).toEqual({ id: 'membership', name: 'Delegates', chair: 'President', 'keeps-minutes': 'Secretary', meets: TUESDAY })
    expect(federation.ask('meetings/absentee-voting', { matter: 'bylaws-amendment' })?.allow).toBe(true)
  }, 120_000)

  it('has its own bodies and not those of the organization it is a part of', async () => {
    const parent = emptyHandbook('Land Trust')
    writeFirst(parent, answering(FIRST_QUESTIONS, { name: 'Land Trust', purpose: 'To keep land for gardens', votes: 'board' }))
    addCommittee(parent, 'Land Committee')
    const garden = await group({}, { meetings: { week: 'second' }, electing: { win: 'runoff', unopposed: 'vote' } }, (handbook) => (handbook.origins.trust = { id: namespaceOf(parent.organization), name: 'Land Trust', kind: 'parent' }), parent)
    expect(bodies(garden).map(({ id }) => id)).not.toContain('committee:land-committee')
    expect(bodies(garden)[0]).toMatchObject({ name: 'Members' })
    expect(positions(garden)).toHaveLength(6)
    // Nor is the day theirs, where both say one.
    expect(bodies(garden)[0].meets).toEqual({ ...TUESDAY, week: 'second' })
    expect(garden.ask('meetings/place-keepers')?.terms).toMatchObject({ positions: ['Vice President'] })
    // Nor how it elects its officers, whatever theirs do.
    expect(held(garden, 'treasurer')).toMatchObject({ runoff: 'two-most', declared: false, term: 1 })
    expect(seats(garden, 'President')).toMatchObject({ chairs: ['executive', 'membership'] })
  }, 120_000)
})

describe('how an election is held', () => {
  it('is said as far as the documents say, with every answer as the group gave it', async () => {
    const garden = await group(
      {},
      { electing: { nominated: 'seconded', win: 'most', ballot: 'hands', unopposed: 'vote' }, officers: { term: '2', begins: 'once', 'in-a-row': '0', 'two-offices': 'yes' }, leading: { leads: 'board' }, directors: { term: '3', 'in-a-row': '1' } },
      // Put another way since, so nothing says how many days that is.
      (handbook) => (handbook.procedures['electing-officers']?.steps.find(({ id }) => id === 'share') ?? { action: '' }).action = 'tells everybody who is standing in good time'
    )
    expect(held(garden, 'president')).toEqual({ seconded: true, runoff: 'tied', declared: false, method: 'hands', begins: 'once', term: 2, 'two-offices': true })
    // The members elect directors the way they elect officers, and each serves as long as a director does.
    expect(held(garden, 'director')).toEqual({ seconded: true, runoff: 'tied', declared: false, method: 'hands', term: 3, 'in-a-row': 1 })
  }, 120_000)
})

describe('documents that say nothing of it', () => {
  it('answer nothing, and hold up nothing else', async () => {
    const nothing = emptyHandbook('Test')
    expect([...standardsIn(nothing).keys()]).toEqual([])
    const ask = await asker(nothing)
    for (const name of ['authorities.fairgarden.org/policies/seats', 'authorities.fairgarden.org/policies/bodies', 'authorities.fairgarden.org/policies/positions', 'meetings.fairgarden.org/policies/ordering-the-agenda', 'meetings.fairgarden.org/policies/place-keepers', 'meetings.fairgarden.org/policies/booking-the-place', 'meetings.fairgarden.org/policies/holding-elections']) expect(ask(name, { roles: ['President'], body: 'membership', position: 'president' })).toBeUndefined()
    // Before anything is written down, it is the officers all the same.
    expect(['officers', 'Greeter'].map((role) => ask('authorities.fairgarden.org/policies/position-keeping', { roles: [role] })?.allow)).toEqual([true, false])
  }, 120_000)
})
