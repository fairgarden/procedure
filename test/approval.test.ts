import { describe, expect, it } from 'vitest'
import { BASICS, buildBasic } from '@fairgarden/procedure/lib/handbook/basics'
import { carries, isQuorate, needsOf, type Need, type Roster } from '@fairgarden/procedure/lib/handbook/approval'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { dayOf } from '@fairgarden/procedure/lib/handbook/dates'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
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
