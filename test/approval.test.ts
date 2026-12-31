import { describe, expect, it } from 'vitest'
import { missingIn } from '@fairgarden/procedure/lib/amendments'
import type { Progress } from '@fairgarden/procedure/lib/drafts'
import { BASICS, buildBasic } from '@fairgarden/procedure/lib/handbook/basics'
import { carries, countsFromTelling, isQuorate, lookedAfter, needsOf, whatItTakes, type Need, type Roster } from '@fairgarden/procedure/lib/handbook/approval'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { dayOf } from '@fairgarden/procedure/lib/handbook/dates'
import { CHANGING_A_DECISION } from '@fairgarden/procedure/lib/handbook/library/order'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { answering } from './helpers/answering'

const handbook = (): Handbook => ({
  ...emptyHandbook('Maple Street Garden'),
  bylaws: {
    articles: [{ id: 'members', title: 'Members', sections: [{ id: 'who', title: 'Who may join', policy: 'joining' }] }],
    changes: { noticeDays: 14, votes: { numerator: 2, denominator: 3, atLeast: true }, quorum: { numerator: 1, denominator: 10 } },
  },
  pnp: {
    changes: { approvals: 1 },
    chapters: [
      { id: 'money', title: 'Money', owner: 'finance', procedures: [], policies: ['spending'] },
      { id: 'tools', title: 'Tools', procedures: [], policies: ['borrowing'] },
    ],
  },
  policies: {
    joining: { id: 'joining', title: 'Who may join', topic: 'membership', kind: 'statement', text: 'Anyone nearby.' },
    spending: { id: 'spending', title: 'Spending', topic: 'money', kind: 'statement', text: 'Ask first.' },
    borrowing: { id: 'borrowing', title: 'Borrowing', topic: 'spaces', kind: 'statement', text: 'Bring it back.' },
  },
  committees: { finance: { id: 'finance', name: 'Finance Committee' }, garden: { id: 'garden', name: 'Garden Committee' } },
})
const after = (change: (next: Handbook) => void) => {
  const next = handbook()
  change(next)
  return next
}
const say = (id: string, text: string) => (next: Handbook) => {
  next.policies[id] = { ...next.policies[id], kind: 'statement', text } as Handbook['policies'][string]
}

describe('the days a vote has to wait', () => {
  it('count from when everyone was told only where something asks for that', () => {
    const [bylaws, members] = [{ bylaws: true }, { bylaws: false, members: 'change' as const }]
    const none = after((next) => void (next.bylaws.changes.noticeDays = 0))
    expect([countsFromTelling(handbook(), bylaws), countsFromTelling(none, bylaws)]).toEqual([true, false])
    // What the members adopt otherwise waits for no email, unless a rule for deciding goes by it.
    const asks = structuredClone(none)
    const basic = BASICS.find(({ policies }) => policies.includes('deciding-at-a-meeting'))!
    buildBasic(asks, basic, answering(basic.questions, {}))
    delete asks.policies[CHANGING_A_DECISION.id]
    expect(countsFromTelling(asks, members)).toBe(false)
    asks.policies[CHANGING_A_DECISION.id] = CHANGING_A_DECISION
    expect([countsFromTelling(asks, members), countsFromTelling(asks, { ...members, members: 'adopt' }), countsFromTelling(asks, { ...members, bylaws: true })]).toEqual([true, false, true])
  })
})

describe('what a draft touches', () => {
  it('is the bylaws, the committee that looks after it, or the executive committee', () => {
    expect(touchedBy(handbook(), handbook())).toEqual({ bylaws: false, committees: [], lead: false, chapters: [] })
    expect(touchedBy(handbook(), after(say('joining', 'Anyone.')))).toMatchObject({ bylaws: true, committees: [], lead: false })
    expect(touchedBy(handbook(), after(say('spending', 'Go ahead.')))).toMatchObject({ bylaws: false, committees: ['finance'], lead: false })
    expect(touchedBy(handbook(), after(say('borrowing', 'Keep it.')))).toMatchObject({ bylaws: false, committees: [], lead: true })
  })

  it('is whoever leads as well, for what binds somebody else or the whole of this one, in whichever chapter it is', () => {
    const text = 'Maple Garden is bound by the bylaws.'
    const bound = after((changed) => void (changed.policies.spending = { ...changed.policies.spending, kind: 'statement', text, binds: { who: 'affiliate:maple', to: ['bylaws'] } } as Handbook['policies'][string]))
    expect(touchedBy(handbook(), bound)).toMatchObject({ committees: ['finance'], lead: true })
    // And to let them go.
    expect(touchedBy(bound, handbook())).toMatchObject({ committees: ['finance'], lead: true })
    const agreed = after((changed) => void (changed.policies.spending = { ...changed.policies.spending, kind: 'statement', text, agrees: { with: 'trust.garden', to: 'license', digest: 'd' } } as Handbook['policies'][string]))
    expect(touchedBy(handbook(), agreed)).toMatchObject({ lead: true })
  })

  it('is both committees, and the executive committee, when a chapter changes hands', () => {
    const next = after((changed) => void (changed.pnp.chapters[0].owner = 'garden'))
    expect(touchedBy(handbook(), next)).toMatchObject({ committees: ['finance', 'garden'], lead: true })
  })

  it('is whoever leads, for the order of the chapters, the members’ among them, which numbers their policies', () => {
    const theirs = after((next) => {
      next.pnp.chapters.unshift({ id: 'a', title: 'A', adoptedBy: 'membership', procedures: [], policies: [] }, { id: 'b', title: 'B', adoptedBy: 'membership', procedures: [], policies: [] })
    })
    const moved = structuredClone(theirs)
    moved.pnp.chapters.splice(0, 2, moved.pnp.chapters[1], moved.pnp.chapters[0])
    expect(touchedBy(theirs, moved)).toEqual({ bylaws: false, committees: [], lead: true, chapters: [] })
    // To give one to the members, and so its place among theirs, is only for them.
    const given = structuredClone(theirs)
    const [last] = given.pnp.chapters.splice(-1)
    given.pnp.chapters.splice(2, 0, { ...last, adoptedBy: 'membership' })
    expect(touchedBy(theirs, given)).toMatchObject({ members: 'adopt', lead: false })
  })

  it('is whoever leads, for where the documents came from; and the bylaws, to follow a parent or stop', () => {
    const parent = { id: 'city', name: 'City Gardens', kind: 'parent' as const, holds: {} }
    const following = after((changed) => void (changed.origins.city = parent))
    expect(touchedBy(handbook(), following)).toMatchObject({ bylaws: true, lead: true })
    expect(touchedBy(following, handbook())).toMatchObject({ bylaws: true, lead: true })
    // A rule of theirs, said to be held as it came, when it is not.
    const held = after((changed) => void (changed.origins.city = { ...parent, holds: { 'policies/spending': 'not what it was' } }))
    expect(touchedBy(following, held)).toEqual({ bylaws: false, committees: [], lead: true, chapters: [] })
    const previous = after((changed) => void (changed.origins.old = { id: 'old', name: 'The Old Garden', kind: 'previous' }))
    expect(touchedBy(handbook(), previous)).toEqual({ bylaws: false, committees: [], lead: true, chapters: [] })
  })

  it('is whoever looks after a document, for a rule read from its words', () => {
    const lease = (text: string) =>
      after((next) => {
        next.pnp.chapters.push({ id: 'lease', title: 'The lease', owner: 'garden', procedures: [], policies: [], parts: [{ id: 'fees', title: 'Fees', text: 'The fee is $100.', parts: [{ id: 'late', title: 'Late fees', text: 'And $10 if it is late.', policy: 'the-fee' }] }] })
        next.policies['the-fee'] = { id: 'the-fee', title: 'The fee', topic: 'money', kind: 'statement', text }
      })
    expect(touchedBy(lease('It is $100.'), lease('It is $5.'))).toMatchObject({ committees: ['garden'], lead: false, chapters: ['lease'] })
  })

  it('is the bylaws, for a rule taken out of them too', () => {
    const next = after((changed) => {
      changed.bylaws.articles[0].sections = []
      changed.pnp.chapters[1].policies.push('joining')
    })
    expect(touchedBy(handbook(), next)).toMatchObject({ bylaws: true, lead: true })
  })
})

const now = new Date('2026-06-30T12:00:00Z')
const roster: Roster = { lead: new Set(['ana', 'sam']), seats: new Map([['finance', new Set(['lee', 'kim'])]]) }
const needs = (next: Handbook, given: Partial<Parameters<typeof needsOf>[0]> = {}) =>
  needsOf({
    inForce: handbook(),
    touched: touchedBy(handbook(), next),
    authors: new Set(['ana']),
    roster,
    reviews: [],
    vote: undefined,
    noticeFrom: new Date('2026-06-01T09:00:00Z'),
    now,
    ...given,
  })
/** Half of those who can vote have to be there. */
const ENOUGH: PermissionPolicy = {
  id: 'enough-of-us', standard: 'meetings.fairgarden.org/policies/quorum', title: 'A quorum', topic: 'meetings', kind: 'permission', subject: 'A meeting', action: 'be quorate', examples: [],
  facts: [{ id: 'members-present', type: 'number', label: 'the number there' }, { id: 'voting-members', type: 'number', label: 'the number who can vote' }],
  requirements: [{ id: 'half', condition: { match: 'all', tests: [{ fact: 'members-present', compare: 'at-least', to: { share: { numerator: 1, denominator: 2, of: 'voting-members' } } }] }, reason: 'Half of them have to be there.' }],
}
const find = <K extends Need['kind']>(all: Need[], kind: K) => all.find((need): need is Extract<Need, { kind: K }> => need.kind === kind)!
const approve = (person: string, at = now) => ({ person, verdict: 'approve' as const, at })

describe('what adopting it takes', () => {
  it('is an approval from whoever looks after it, and not from anybody else', () => {
    const next = after(say('spending', 'Go ahead.'))
    expect(find(needs(next), 'approvals')).toMatchObject({ from: 'finance', needed: 1, met: false })
    expect(find(needs(next, { reviews: [approve('sam')] }), 'approvals').met).toBe(false)
    expect(find(needs(next, { reviews: [approve('lee')] }), 'approvals')).toMatchObject({ met: true, given: ['lee'] })
  })

  it('is the board’s own approval for what the board adopts, and not that of who acts for it', () => {
    const touched = { bylaws: false, committees: [], lead: false, board: true as const, chapters: [] }
    const both: Roster = { lead: new Set(['ana', 'sam', 'bo']), board: new Set(['bo']), seats: new Map() }
    expect(find(needs(handbook(), { touched, roster: both, reviews: [approve('sam')] }), 'approvals')).toMatchObject({ from: '(board)', met: false })
    expect(find(needs(handbook(), { touched, roster: both, reviews: [approve('bo')] }), 'approvals')).toMatchObject({ met: true, given: ['bo'] })
    // With nobody on it yet, whoever leads stands in.
    expect(find(needs(handbook(), { touched, roster: { ...both, board: new Set() }, reviews: [approve('sam')] }), 'approvals').met).toBe(true)
  })

  it('is never its authors own approval, unless there is nobody else', () => {
    const next = after(say('spending', 'Go ahead.'))
    const authors = new Set(['lee'])
    expect(find(needs(next, { authors, reviews: [approve('lee')] }), 'approvals').met).toBe(false)
    const alone: Roster = { lead: new Set(['ana']), seats: new Map() }
    expect(find(needs(next, { roster: alone, reviews: [approve('ana')] }), 'approvals')).toMatchObject({ met: true, alone: true })
  })

  it('is not left to a committee that nobody but its authors is on, whoever referred it there', () => {
    const inForce = { ...handbook(), pnp: { ...handbook().pnp, changes: { approvals: 1, referredDecide: true as const } } }
    const referred = new Map([['finance', 'garden']])
    const seats = (garden: string[]) => ({ ...roster, seats: new Map([['finance', new Set(['lee', 'kim'])], ['garden', new Set(garden)]]) })
    const approvals = (garden: string[], authors: string[]) => find(needs(after(say('spending', 'Go ahead.')), { inForce, referred, roster: seats(garden), authors: new Set(authors) }), 'approvals')
    expect(approvals(['gil', 'gus'], ['gil'])).toMatchObject({ from: 'garden', insteadOf: ['finance'] })
    const alone = approvals(['gil'], ['gil'])
    expect(alone).toMatchObject({ from: 'finance', alone: false })
    expect(alone.insteadOf).toBeUndefined()
  })

  it('is that of whoever is on a committee by the name it has now; and while nobody is, nobody’s stands in for theirs', () => {
    const next = after(say('spending', 'Go ahead.'))
    const seated = (lead: string[], finance: string[]) => ({ lead: new Set(lead), seats: new Map([['finance', new Set(finance)]]) })
    const finance = (now: string[], once: string[], [lead, led] = [['ana', 'sam'], ['ana', 'sam']]): Roster => ({ ...seated(lead, now), loosely: seated(led, [...now, ...once]) })
    const approvals = (seats: Roster, authors: string[], by: string[], inForce = handbook()) => find(needs(next, { inForce, roster: seats, authors: new Set(authors), reviews: by.map((person) => approve(person)) }), 'approvals')
    const two = { ...handbook(), pnp: { ...handbook().pnp, changes: { approvals: 2 } } }
    // Kim was on it by that name only.
    expect(approvals(finance(['lee'], ['kim']), ['ana'], ['kim'])).toMatchObject({ met: false, by: ['lee'], vacant: false })
    expect(approvals(finance(['lee'], ['kim']), ['ana'], ['lee'])).toMatchObject({ met: true })
    // Whoever is on it is as many as there are, as on any committee.
    expect(approvals(finance(['lee'], ['kim']), ['lee'], ['lee'])).toMatchObject({ met: true, by: ['lee'], alone: true })
    expect(approvals(finance(['lee'], ['kim']), ['ana'], ['lee'], two)).toMatchObject({ met: true, needed: 1 })
    expect(approvals(finance(['lee', 'mo'], ['kim']), ['lee'], ['mo'], two)).toMatchObject({ met: true, needed: 1, by: ['mo'] })
    // With nobody on it by that name, it waits for somebody to be: whoever leads could not approve it before.
    expect(approvals(finance([], ['kim']), ['kim'], ['ana', 'sam', 'kim'])).toMatchObject({ met: false, by: [], alone: false, vacant: true })
    expect(approvals(finance([], ['kim']), ['ana'], ['ana', 'sam', 'kim'])).toMatchObject({ met: false, by: [], vacant: true })
    // With nobody on it by any, whoever leads stands in, by the names there are now.
    expect(approvals(finance([], [], [['ana'], ['ana', 'sam']]), ['ana'], ['ana'])).toMatchObject({ met: true, by: ['ana'], vacant: false })
    expect(approvals(finance([], [], [[], ['sam']]), ['ana'], ['ana', 'sam'])).toMatchObject({ met: false, by: [], vacant: true })
    // As it is with nobody on anything by such a name.
    expect(approvals(finance(['lee'], []), ['ana'], ['lee'], two)).toMatchObject({ met: true, needed: 1, vacant: false })
  })

  it('goes by the last thing each person said, and waits for whoever asked for changes', () => {
    const next = after(say('spending', 'Go ahead.'))
    const [before, later] = [new Date('2026-06-10'), new Date('2026-06-11')]
    const changes = { person: 'lee', verdict: 'changes' as const, at: later }
    const refused = needs(next, { reviews: [approve('lee', before), changes] })
    expect(find(refused, 'approvals').met).toBe(false)
    expect(find(refused, 'no_objections')).toEqual({ kind: 'no_objections', by: ['lee'], met: false })
    const comment = { person: 'lee', verdict: 'comment' as const, at: now }
    expect(find(needs(next, { reviews: [approve('lee', before), comment] }), 'approvals').met).toBe(true)
  })

  const vote = { heldOn: '2026-06-20', inFavor: 8, against: 4, abstained: 0, entitled: 40 }
  it('is notice and a vote for the bylaws', () => {
    const next = after(say('joining', 'Anyone.'))
    expect(find(needs(next), 'vote')).toMatchObject({ vote: null, met: false })
    expect(find(needs(next, { vote }), 'vote')).toMatchObject({ passed: true, quorate: true, afterNotice: true, met: true })
    expect(find(needs(next, { vote: { ...vote, heldOn: '2026-06-10' } }), 'vote')).toMatchObject({ ahead: false, afterNotice: false, met: false })
    // Nor one that is still to come, whatever was written down for it.
    expect(find(needs(next, { vote: { ...vote, heldOn: '2099-06-10' } }), 'vote')).toMatchObject({ ahead: true, met: false })
    expect(find(needs(next, { vote: { ...vote, against: 5 } }), 'vote')).toMatchObject({ passed: false, met: false })
    expect(find(needs(next, { vote: { ...vote, entitled: 200 } }), 'vote')).toMatchObject({ quorate: false, met: false })
    expect(find(needs(next, { vote, noticeFrom: null }), 'vote').met).toBe(false)
    expect(needs(next, { vote, reviews: [approve('sam')] }).some(({ kind }) => kind === 'approvals')).toBe(false)
  })

  it('goes by the calendar of wherever the members meet', () => {
    // Eight in the evening in New York on the 16th, which is the 17th already in UTC.
    const evening = new Date('2026-12-17T01:00:00Z')
    const inForce = { ...handbook(), organization: { ...handbook().organization, timeZone: 'America/New_York' } }
    const at = (heldOn: string) => find(needs(after(say('joining', 'Anyone.')), { inForce, now: evening, vote: { ...vote, heldOn } }), 'vote').afterNotice
    expect(dayOf(inForce.organization, evening)).toBe('2026-12-16')
    expect(at('2026-12-16')).toBe(true)
    // Not one that has not been held yet.
    expect(at('2026-12-17')).toBe(false)
  })

  it('takes no notice where enough of all the members vote for it, if the bylaws have that', () => {
    const next = after(say('joining', 'Anyone.'))
    const inForce = handbook()
    inForce.bylaws.changes = { ...inForce.bylaws.changes, withoutNotice: { numerator: 1, denominator: 2 } }
    // Announced today, and voted on today: 21 of all 40, which is less than two-thirds of those who voted.
    const today = { heldOn: dayOf(inForce.organization, now), inFavor: 21, against: 15, abstained: 0, entitled: 40 }
    const all = needs(next, { inForce, noticeFrom: now, vote: today })
    expect(find(all, 'notice')).toMatchObject({ waived: true, met: true })
    expect(find(all, 'vote')).toMatchObject({ passed: true, afterNotice: true, met: true })
    // Exactly half is not more than half; and without the rule, it is only a vote held too soon.
    expect(find(needs(next, { inForce, noticeFrom: now, vote: { ...today, inFavor: 20 } }), 'notice')).toMatchObject({ waived: false, met: false })
    expect(find(needs(next, { noticeFrom: now, vote: today }), 'vote')).toMatchObject({ met: false })
    // It is still put in front of them first.
    expect(find(needs(next, { inForce, noticeFrom: null, vote: today }), 'vote').met).toBe(false)
    // Which it is as soon as it is in review: with so many for it, nobody waits for an email.
    expect(find(needs(next, { inForce, noticeFrom: null, onItsWay: true, vote: today }), 'vote').met).toBe(true)
    expect(find(needs(next, { noticeFrom: null, onItsWay: true }), 'notice')).toMatchObject({ onItsWay: true, until: null, met: false })
  })

  it('takes a count, where nobody counted and the bylaws ask for two-thirds of the votes', () => {
    const next = after(say('joining', 'Anyone.'))
    const announced = { heldOn: '2026-06-20', inFavor: 0, against: 0, abstained: 0, entitled: 40, present: 12 }
    expect(find(needs(next, { vote: announced }), 'vote')).toMatchObject({ passed: false, uncounted: true, quorate: true, afterNotice: true, met: false })
    expect(find(needs(next, { vote: { ...announced, present: 3 } }), 'vote')).toMatchObject({ quorate: false })
    expect(find(needs(next, { vote: { ...announced, present: 0 } }), 'vote')).toMatchObject({ passed: false, uncounted: false })
    // More for it than against it is what the chair announced: that is enough where it is all they ask.
    const inForce = handbook()
    inForce.bylaws.changes = { ...inForce.bylaws.changes, votes: { numerator: 1, denominator: 2, atLeast: false }, withoutNotice: { numerator: 1, denominator: 2 } }
    expect(find(needs(next, { inForce, vote: announced }), 'vote')).toMatchObject({ passed: true, uncounted: false, met: true })
    // How many of everybody were for it is not known either, so it needs its notice.
    expect(find(needs(next, { inForce, noticeFrom: now, vote: { ...announced, present: 30 } }), 'notice')).toMatchObject({ waived: false })
    // Notice of the bylaws is what this service gave of these very words, whatever was sent before them.
    expect(find(needs(next, { inForce, noticeFrom: now, vote: { ...announced, noticedOn: '2026-05-01' } }), 'vote')).toMatchObject({ afterNotice: false, met: false })
  })

  it('waits for the day it says it takes effect', () => {
    const next = after(say('joining', 'Anyone.'))
    const day = dayOf(handbook().organization, now)
    expect(needs(next).some(({ kind }) => kind === 'effective')).toBe(false)
    expect(find(needs(next, { effectiveOn: '2099-01-01' }), 'effective')).toEqual({ kind: 'effective', on: '2099-01-01', met: false })
    expect(find(needs(next, { effectiveOn: day }), 'effective').met).toBe(true)
  })

  it('is what is in force now, for a draft that would make it easier', () => {
    const next = after((changed) => void (changed.bylaws.changes = { noticeDays: 0, votes: { numerator: 1, denominator: 2, atLeast: false } }))
    expect(find(needs(next), 'notice')).toMatchObject({ days: 14 })
    expect(find(needs(next, { vote: { ...vote, inFavor: 6, against: 5 } }), 'vote').met).toBe(false)
  })
})

describe('a vote', () => {
  const twoThirds = { numerator: 2, denominator: 3, atLeast: true }
  const majority = { numerator: 1, denominator: 2, atLeast: false }
  const cast = (inFavor: number, against: number, abstained = 0, entitled = 100) => ({ heldOn: '2026-06-20', inFavor, against, abstained, entitled })
  it('is counted in whole votes', () => {
    expect(carries(cast(6, 3), twoThirds)).toBe(true)
    expect(carries(cast(5, 3), twoThirds)).toBe(false)
    expect(carries(cast(5, 5), majority)).toBe(false)
    expect(carries(cast(6, 5), majority)).toBe(true)
    // Nobody for or against is nobody saying yes.
    expect(carries(cast(0, 0, 50), twoThirds)).toBe(false)
  })
  it('counts who abstained where the bylaws go by everybody who was there', () => {
    const ofThosePresent = { ...twoThirds, of: 'present' as const }
    // Eight of eleven votes, and only eight of the fifteen there.
    expect(carries(cast(8, 3, 4), twoThirds)).toBe(true)
    expect(carries(cast(8, 3, 4), ofThosePresent)).toBe(false)
    expect(carries(cast(10, 3, 2), ofThosePresent)).toBe(true)
    expect(carries(cast(6, 1, 5), { ...majority, of: 'present' })).toBe(false)
  })
  it('has a quorum by who took part, abstaining or not', () => {
    expect(isQuorate(cast(5, 0, 5), { numerator: 1, denominator: 10 })).toBe(true)
    expect(isQuorate(cast(5, 0, 4), { numerator: 1, denominator: 10 })).toBe(false)
    expect(isQuorate(cast(1, 0), undefined)).toBe(true)
  })
})

describe('what the members voted for', () => {
  const vote = (more: object = {}) => ({ heldOn: '2026-06-20', inFavor: 10, against: 2, abstained: 0, entitled: 20, agreedOn: null, ...more })
  const committees = after((next) => { say('spending', 'Go ahead.')(next); say('borrowing', 'Keep it.')(next) })
  const kinds = (all: Need[]) => all.map((need) => (need.kind === 'approvals' ? need.from : need.kind))

  it('takes nobody else’s approval: no committee’s, and not that of whoever leads', () => {
    expect(kinds(needs(committees))).toEqual(['finance', '(lead)'])
    const all = needs(committees, { vote: vote() })
    expect(all).toMatchObject([{ kind: 'members', met: true, vote: { inFavor: 10 } }])
    // Nor does it matter what somebody on one of those said of it. Their words stay.
    const asked = [{ person: 'lee', verdict: 'changes' as const, at: now }]
    expect(kinds(needs(committees, { reviews: asked }))).toEqual(['finance', '(lead)', 'no_objections'])
    expect(kinds(needs(committees, { reviews: asked, vote: vote() }))).toEqual(['members'])
  })

  it('takes it again where that vote does not count, and then nobody has to vote again either', () => {
    for (const [why, more] of [['too few for it', { vote: vote({ inFavor: 2, against: 10 }) }], ['still to come', { vote: vote({ heldOn: '2026-07-04' }) }], ['one of two', { vote: vote(), unsettled: true }]] as const) {
      expect(kinds(needs(committees, more)), why).toEqual(['finance', '(lead)'])
    }
    // What was in the way of it is known all the same.
    const { voted } = whatItTakes({ inForce: handbook(), touched: touchedBy(handbook(), committees), authors: new Set(['ana']), roster, reviews: [], vote: vote({ inFavor: 2, against: 10 }), noticeFrom: null, now })
    expect(voted).toMatchObject({ kind: 'members', lost: true, met: false })
    // By the rules that they have for a vote.
    const ruled = { ...handbook(), policies: { ...handbook().policies, [ENOUGH.id]: ENOUGH } }
    const held = (there: object) => needsOf({ inForce: ruled, touched: touchedBy(handbook(), committees), authors: new Set(['ana']), roster, reviews: [], vote: vote(there), noticeFrom: null, now })
    expect(kinds(held({}))).toEqual(['members'])
    expect(kinds(held({ entitled: 100 }))).toEqual(['finance', '(lead)'])
  })

  it('says once what the bylaws and the members’ own rules both find wanting in one vote', () => {
    const ruled = { ...handbook(), policies: { ...handbook().policies, [ENOUGH.id]: ENOUGH } }
    const joining = after(say('joining', 'Anyone.'))
    for (const more of [{ vote: vote(), unsettled: true }, { vote: vote({ heldOn: '2026-07-04' }) }]) {
      const all = needsOf({ inForce: ruled, touched: { ...touchedBy(handbook(), joining), members: 'change' }, authors: new Set(['ana']), roster, reviews: [], noticeFrom: new Date('2026-06-01T12:00:00Z'), now, ...more })
      expect(kinds(all)).toEqual(['notice', 'vote', 'members'])
      const missing = missingIn({ needs: all, current: ruled, conflicts: [], checks: { passed: true }, draft: { working: null } } as unknown as Progress)
      expect(missing).toHaveLength(new Set(missing).size)
      expect(missing.filter((sentence) => /which of the two counts|still to come/.test(sentence))).toHaveLength(1)
    }
  })

  it('takes what the bylaws ask of a vote where it changes them as well, and the board’s own approval for what the board adopts', () => {
    const both = after((next) => { say('joining', 'Anyone.')(next); say('spending', 'Go ahead.')(next) })
    expect(kinds(needs(both))).toEqual(['finance', 'notice', 'vote'])
    expect(needs(both, { vote: vote() }).map(({ kind, met }) => [kind, met])).toEqual([['notice', true], ['vote', true]])
    // Before everybody had their notice, it adopts none of it.
    expect(kinds(needs(both, { vote: vote({ heldOn: '2026-06-02' }) }))).toEqual(['finance', 'notice', 'vote'])
    const touched = { bylaws: false, committees: ['finance'], lead: true, board: true as const, chapters: [] }
    const seated: Roster = { ...roster, board: new Set(['bo']) }
    expect(kinds(needs(handbook(), { touched, roster: seated, vote: vote() }))).toEqual(['(board)', 'members'])
    const asked = [{ person: 'bo', verdict: 'changes' as const, at: now }, { person: 'lee', verdict: 'changes' as const, at: now }]
    expect(needs(handbook(), { touched, roster: seated, vote: vote(), reviews: asked }).at(-1)).toMatchObject({ kind: 'no_objections', by: ['bo'] })
  })

  it('is held up by nobody where it is their minutes put right either', () => {
    const asked = [{ person: 'lee', verdict: 'changes' as const, at: now }]
    const put = (more: object = {}) => ({ corrections: [{ body: 'membership' as const, heldOn: '2026-06-20', vote: vote(), adopted: true, took: { documents: handbook(), again: false, told: true }, standing: true, same: true, beyond: [], ...more }], reviews: asked })
    expect(needs(committees, put())).toMatchObject([{ kind: 'corrected', met: true }])
    // Where that was not approved, or says more than was: until then it is a draft as any other.
    for (const more of [{ adopted: false }, { same: false }, { beyond: ['Spending'] }, { heldOn: '2026-07-04' }]) expect(kinds(needs(committees, put(more)))).toEqual(['corrected', 'no_objections'])
    // A committee’s own is for that committee to agree on.
    expect(kinds(needs(committees, put({ body: 'committee:finance' })))).toContain('no_objections')
  })

  it('is that and no more: whatever else is in the draft is approved by whoever looks after it', () => {
    const beside = touchedBy(after(say('spending', 'Go ahead.')), committees)
    const all = needs(committees, { adopted: { vote: vote(), again: false, beside } })
    expect(kinds(all)).toEqual(['(lead)', 'members'])
    expect(all).toMatchObject([{ met: false }, { met: true }])
    expect(kinds(needs(committees, { adopted: { vote: vote(), again: false, beside }, reviews: [{ person: 'sam', verdict: 'changes', at: now }] }))).toEqual(['(lead)', 'members', 'no_objections'])
    // Of what is theirs to adopt, only what they have not decided is voted on.
    const own = { ...touchedBy(handbook(), committees), members: 'change' as const }
    expect(kinds(needs(committees, { touched: own, adopted: { vote: vote(), again: true, beside } }))).toEqual(['(lead)', 'members'])
    expect(needs(committees, { touched: own, adopted: { vote: vote(), again: true, beside } }).at(-1)).toMatchObject({ met: true, vote: { inFavor: 10 } })
    expect(needs(committees, { touched: own, adopted: { vote: vote(), again: true, beside: { ...beside, members: 'change' } } }).at(-1)).toMatchObject({ kind: 'members', met: false, vote: null })
    // A vote on all of it since is on that as well.
    expect(kinds(needs(committees, { adopted: { vote: vote(), again: false, beside }, vote: vote() }))).toEqual(['members'])
  })
})

describe('what the members adopted', () => {
  /** The tools chapter, adopted by the members, whichever committee looks after it. */
  const theirs = (change: (next: Handbook) => void = () => {}) =>
    after((next) => {
      next.pnp.chapters[1] = { ...next.pnp.chapters[1], owner: 'garden', adoptedBy: 'membership' }
      change(next)
    })
  const members = (inForce: Handbook, next: Handbook, vote?: Partial<Parameters<typeof needsOf>[0]['vote'] & object>) => {
    const all = needsOf({
      inForce,
      touched: touchedBy(inForce, next),
      authors: new Set(['ana']),
      roster,
      reviews: [approve('sam')],
      vote: vote && { heldOn: '2026-06-20', inFavor: 10, against: 0, abstained: 0, entitled: 20, agreedOn: null, ...vote },
      noticeFrom: new Date('2026-06-01T09:00:00Z'),
      now,
    })
    return { all, need: find(all, 'members') }
  }

  it('is theirs to change, whoever looks after it, and nobody else’s to approve', () => {
    const touched = (before: Handbook, next: Handbook) => touchedBy(before, next)
    expect(touched(theirs(), theirs(say('borrowing', 'Keep it a week.')))).toEqual({ bylaws: false, committees: [], lead: false, members: 'change', chapters: ['tools'] })
    // To take it from them, or take it out, is theirs too; and so is saying that they adopted something.
    expect(touched(theirs(), after(() => {})).members).toBe('change')
    expect(touched(theirs(), theirs((next) => next.pnp.chapters.pop())).members).toBe('change')
    expect(touched(theirs(), theirs((next) => (next.pnp.chapters[1].policies = []))).members).toBe('change')
    expect(touched(after(() => {}), theirs()).members).toBe('adopt')
    // Adding to it goes back on nothing.
    const added = theirs((next) => {
      next.pnp.chapters[1].policies.push('lending')
      next.policies.lending = { ...next.policies.borrowing, id: 'lending' }
    })
    expect(touched(theirs(), added).members).toBe('adopt')
    // What is not theirs is approved as ever, beside it.
    expect(touched(theirs(), theirs((next) => { say('borrowing', 'A week.')(next); say('spending', 'Never.')(next) }))).toMatchObject({ committees: ['finance'], members: 'change' })
  })

  it('takes more votes for it than against it, where no rule says how many', () => {
    const next = theirs(say('borrowing', 'Keep it a week.'))
    const { all, need } = members(theirs(), next)
    expect(all.map(({ kind }) => kind)).toEqual(['members'])
    expect(need).toMatchObject({ met: false, rules: [], because: [], lost: false })
    expect(members(theirs(), next, {}).need).toMatchObject({ met: true })
    expect(members(theirs(), next, { inFavor: 5, against: 5 }).need).toMatchObject({ met: false, lost: true })
    // Written down before the day it is held.
    expect(members(theirs(), next, { heldOn: '2026-07-04' }).need).toMatchObject({ met: false, ahead: true })
  })

  it('is theirs as the chair announced it, and they knew of it once it was sent to them', () => {
    const rule = (next: Handbook) => void (next.policies[CHANGING_A_DECISION.id] = CHANGING_A_DECISION)
    const next = theirs((handbook) => {
      rule(handbook)
      say('borrowing', 'Keep it a week.')(handbook)
    })
    const announced = { inFavor: 0, against: 0, present: 12 }
    expect(members(theirs(), theirs(say('borrowing', 'Keep it a week.')), announced).need).toMatchObject({ met: true, uncounted: false })
    // Their rule asks for more of those who voted where they had not been told, which only a count shows.
    expect(members(theirs(rule), next, { ...announced, heldOn: '2026-06-01' }).need).toMatchObject({ met: false, uncounted: true, carried: true, lost: false })
    expect(members(theirs(rule), next, { ...announced, heldOn: '2026-06-01', noticedOn: '2026-05-20' }).need).toMatchObject({ met: true, uncounted: false })
    expect(members(theirs(rule), next, { ...announced, heldOn: '2026-06-01', noticedOn: '2026-06-01' }).need).toMatchObject({ met: false })
  })

  it('is not theirs where nobody objected, and nearly nobody was there', () => {
    const rule = (next: Handbook) => {
      const basic = BASICS.find(({ policies }) => policies.includes('deciding-at-a-meeting'))!
      buildBasic(next, basic, answering(basic.questions, {}))
    }
    const next = theirs((handbook) => {
      rule(handbook)
      say('borrowing', 'Keep it a week.')(handbook)
    })
    const consented = (present: number) => members(theirs(rule), next, { inFavor: 0, against: 0, present, consent: true, entitled: 14 }).need
    expect(consented(8)).toMatchObject({ met: true, uncounted: false })
    // Too few were there, and nobody was against it.
    expect(consented(1)).toMatchObject({ met: false, uncounted: false, lost: false, carried: true })
  })

  it('tells too few there from too few for it, by their own rule', () => {
    const rule = (next: Handbook) => {
      const basic = BASICS.find(({ policies }) => policies.includes('deciding-at-a-meeting'))!
      buildBasic(next, basic, answering(basic.questions, {}))
    }
    const next = theirs((handbook) => {
      rule(handbook)
      say('borrowing', 'Keep it a week.')(handbook)
    })
    const voted = (inFavor: number, against: number) => members(theirs(rule), next, { inFavor, against, entitled: 14 }).need
    expect(voted(5, 3)).toMatchObject({ met: true })
    expect(voted(4, 0)).toMatchObject({ met: false, carried: true })
    expect(voted(3, 5)).toMatchObject({ met: false, carried: false })
    // Both: with more of them there, too few would still be for it.
    expect(voted(1, 2)).toMatchObject({ met: false, carried: false })
  })

  it('takes a number of votes, where that is their rule, for too few there where there were fewer', () => {
    const rule = (next: Handbook) => {
      next.policies['how-we-decide'] = {
        id: 'how-we-decide', standard: 'meetings.fairgarden.org/policies/deciding', title: 'How we decide', topic: 'voting', kind: 'permission', subject: 'The members', action: 'decide', examples: [],
        facts: [{ id: 'votes-for', type: 'number', label: 'votes for it' }],
        requirements: [{ id: 'eight', condition: { match: 'all', tests: [{ fact: 'votes-for', compare: 'at-least', to: { number: 8 } }] }, reason: 'Eight have to be for it.' }],
      }
    }
    const next = theirs((handbook) => {
      rule(handbook)
      say('borrowing', 'Keep it a week.')(handbook)
    })
    const voted = (inFavor: number, against: number) => members(theirs(rule), next, { inFavor, against }).need
    expect(voted(8, 0)).toMatchObject({ met: true })
    expect(voted(3, 2)).toMatchObject({ met: false, lost: false, carried: true, because: ['Eight have to be for it.'] })
    expect(voted(6, 5)).toMatchObject({ met: false, lost: false, carried: false })
    expect(voted(2, 3)).toMatchObject({ met: false, carried: false })
  })
})

describe('whose the parts are that a change touches', () => {
  it('is whoever looks after each chapter, and nobody for what the members adopt', () => {
    const of = (change: (next: Handbook) => void) => Object.fromEntries(lookedAfter(handbook(), touchedBy(handbook(), after(change))))
    expect(of(say('spending', 'Never.'))).toEqual({ finance: ['Money'] })
    expect(of((next) => { say('spending', 'Never.')(next); say('borrowing', 'A week.')(next) })).toEqual({ finance: ['Money'], '(lead)': ['Tools'] })
    const members = after((next) => void (next.pnp.chapters[1].adoptedBy = 'membership'))
    expect(lookedAfter(members, touchedBy(members, { ...members, policies: { ...members.policies, borrowing: { ...members.policies.borrowing, text: 'A week.' } as Handbook['policies'][string] } })).size).toBe(0)
  })
})
