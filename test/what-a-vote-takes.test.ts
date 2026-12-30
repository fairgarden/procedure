import { beforeAll, describe, expect, it } from 'vitest'
import { carries, isQuorate, whatItTakes, type Need, type Roster, type Vote } from '@fairgarden/procedure/lib/handbook/approval'
import type { Touched } from '@fairgarden/procedure/lib/handbook/changes'
import { daysAfter } from '@fairgarden/procedure/lib/handbook/dates'
import { decidedBy, decidedByBody, tooFewOf } from '@fairgarden/procedure/lib/handbook/deciding'
import type { Handbook, PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { asker } from './helpers/asking'
import { IN_WORDS, RULED, VOTING, withCommittee } from './helpers/voting'

/**
 * What a vote takes is worked out twice: here, where it is written down on a
 * draft, and in the policy that is delivered with the documents, which whoever
 * holds the meeting asks. Each organization below is asked both ways, of every
 * way that so many people could have voted, and has to say the same in the same
 * words.
 */

type Asker = Awaited<ReturnType<typeof asker>>
interface Said {
  allow: boolean
  reasons: Record<string, string>
  missing: string[]
  also: { unmet: Record<string, string>; unsaid: Record<string, string> }
  silent: string[]
}

const THERE = 'meetings.fairgarden.org/policies/enough-there'
const VOTES = 'meetings.fairgarden.org/policies/enough-votes'
const said = (ask: Asker, standard: string, facts: Record<string, unknown>) => ask(standard, facts) as unknown as Said | undefined
const counts = (answer: Said | undefined) => answer!.allow && Object.keys(answer!.also.unmet).length === 0
/** Everything it says is in the way, of the count and beside it. */
const inTheWay = ({ reasons, also }: Said) => [...new Set([...Object.values(reasons), ...Object.values(also.unmet)])].sort()

/** As many as a half, a third, and two-thirds of each come out even: the edge of every rule there is. */
const ENTITLED = 6
/** How many of an executive committee there are, all of them there: whether they are is what no vote that is written down says. */
const EXECUTIVE = { 'executive-present': 5, 'executive-size': 5 }
const OFFICERS = 'At least 2 of them officers.'
/** Every way that some or all of them voted. */
const WAYS = Array.from({ length: ENTITLED + 1 }, (_, inFavor) =>
  Array.from({ length: ENTITLED + 1 - inFavor }, (_, against) => Array.from({ length: ENTITLED + 1 - inFavor - against }, (_, abstained) => ({ inFavor, against, abstained, entitled: ENTITLED })))
).flat(2)
const told = ({ inFavor, against, abstained, entitled }: Pick<Vote, 'inFavor' | 'against' | 'abstained' | 'entitled'>) => ({ body: 'membership', present: inFavor + against + abstained, 'entire-body': entitled, 'votes-for': inFavor, 'votes-against': against, ...EXECUTIVE })

const MADE = { ...VOTING, ...RULED }
const NAMES = Object.keys(MADE)
const made = new Map<string, { handbook: Handbook; ask: Asker }>()
beforeAll(async () => {
  for (const [name, make] of Object.entries({ ...MADE, ...IN_WORDS })) {
    const handbook = withCommittee(make())
    made.set(name, { handbook, ask: await asker(handbook) })
  }
}, 180_000)

const SENT = '2026-06-01'
const noticeFrom = new Date(`${SENT}T12:00:00Z`)
const now = new Date('2026-07-30T12:00:00Z')
const roster: Roster = { lead: new Set(['ana']), seats: new Map() }
const touching = (more: Partial<Touched>): Touched => ({ bylaws: false, committees: [], lead: false, chapters: [], ...more })
const asking = (inForce: Handbook, touched: Touched, vote?: Vote, more: object = {}) => whatItTakes({ inForce, touched, authors: new Set(['ana']), roster, reviews: [], vote, noticeFrom, now, ...more })
/** Whether what it takes of a vote is there: not whose approval it takes besides. */
const isVoted = (needs: Need[]) => needs.filter(({ kind }) => ['vote', 'members', 'consent'].includes(kind)).every(({ met }) => met)

describe.each(NAMES)('a vote by %s', (name) => {
  it('of the members decides what the policy says it does, in the same words', () => {
    const { handbook, ask } = made.get(name)!
    for (const way of WAYS)
      for (const [again, wereTold] of [[false, true], [true, true], [true, false]]) {
        const here = decidedBy(handbook, way, { again, told: wereTold })
        const there = said(ask, VOTES, { ...told(way), matters: again ? ['again'] : ['decision'], 'members-told': wereTold })
        const how = JSON.stringify({ ...way, again, wereTold })
        const own = here.lost ? ['There are not more votes for it than against it.'] : []
        expect(inTheWay(there!), how).toEqual([...here.because, ...own].sort())
        expect(counts(there), how).toBe(here.passed)
        expect(there!.missing, how).toEqual([])
        // All of it is how many there are and how they voted, whether or not so many could ever be.
        expect(there!.also.unmet, how).toEqual({})
      }
  })

  it('on the bylaws counts where the policy says so, on the first day that it can and not the day before', () => {
    const { handbook, ask } = made.get(name)!
    const { held } = asking(handbook, touching({ bylaws: true }))
    expect(held).toEqual({ heldTo: ['bylaws'], noticedOn: SENT, voteFrom: daysAfter(SENT, handbook.bylaws.changes.noticeDays) })
    for (const way of WAYS)
      for (const heldOn of [daysAfter(held.voteFrom!, -1), held.voteFrom!]) {
        const here = isVoted(asking(handbook, touching({ bylaws: true }), { ...way, heldOn }).needs)
        const there = said(ask, VOTES, { ...told(way), matters: held.heldTo, 'members-told': true, 'change-notice': (Date.parse(heldOn) - Date.parse(SENT)) / 86_400_000, 'voted-as-sent': true })
        // Before anybody had the words, there was nothing to vote on, whatever notice the bylaws ask.
        expect(counts(there) && heldOn >= SENT, JSON.stringify({ ...way, heldOn })).toBe(here)
        if (heldOn === held.voteFrom) expect(there!.also.unmet, JSON.stringify(way)).toEqual({})
      }
  })

  it('of everything a draft changes is held to what `heldTo` says, and to nothing else', () => {
    const { handbook, ask } = made.get(name)!
    const drafts = { committee: touching({ committees: ['repairs-committee'] }), adopt: touching({ members: 'adopt' }), change: touching({ members: 'change' }), both: touching({ bylaws: true, members: 'change' }) }
    for (const [what, touched] of Object.entries(drafts)) {
      const { heldTo, noticedOn } = asking(handbook, touched).held
      expect(noticedOn).toBe(SENT)
      expect(heldTo, what).toEqual({ committee: ['decision'], adopt: ['decision'], change: name === 'same' ? ['decision'] : ['decision', 'again'], both: name === 'same' ? ['bylaws', 'decision'] : ['bylaws', 'decision', 'again'] }[what])
      for (const way of WAYS.filter(({ inFavor, against, abstained }) => inFavor + against + abstained > 2))
        for (const heldOn of [SENT, '2026-06-02', '2026-06-15']) {
          const { needs, voted } = asking(handbook, touched, { ...way, heldOn })
          const there = said(ask, VOTES, { ...told(way), matters: heldTo, 'members-told': heldOn > noticedOn!, 'change-notice': (Date.parse(heldOn) - Date.parse(noticedOn!)) / 86_400_000, 'voted-as-sent': true })
          // What a committee looks after takes no vote: one that is not enough is only told.
          expect(counts(there), JSON.stringify({ what, ...way, heldOn })).toBe(isVoted(needs) && voted === undefined)
        }
    }
  })

  it('takes as many of them being there as the policy says', () => {
    const { handbook, ask } = made.get(name)!
    for (let present = 1; present <= ENTITLED; present++) {
      const vote = { inFavor: present, against: 0, abstained: 0, entitled: ENTITLED }
      const there = said(ask, THERE, { body: 'membership', present, 'entire-body': ENTITLED, ...EXECUTIVE })
      const { because } = decidedBy(handbook, vote, { again: false, told: true })
      // No answer is for the rules of order to give: only where the documents say nothing of who has to be there.
      if (!there) expect(because, String(present)).toEqual([])
      else expect(Object.values(there.reasons).sort(), String(present)).toEqual([...because].sort())
      if (name in VOTING) expect(there, String(present)).toBeDefined()
    }
    // Four are fewer than some documents ask for, as while a seat is empty.
    for (const body of ['board', 'executive', 'officers', 'committee:repairs-committee'] as const)
      for (const entitled of [ENTITLED, 4])
        for (let present = 1; present <= entitled; present++) {
          const how = `${body} ${present} of ${entitled}`
          // Whoever is there is an officer.
          const facts = { body, present, 'entire-body': entitled, 'officers-present': present }
          const vote = { inFavor: present, against: 0, abstained: 0, entitled }
          const few = tooFewOf(handbook, body, vote)
          const there = said(ask, THERE, facts)
          // How many of them have to be officers is for the policy alone to say: no vote that is written down has it.
          expect(Object.values(there?.reasons ?? {}).filter((reason) => reason !== OFFICERS).sort(), how).toEqual([...few].sort())
          if (there) expect(there.allow, how).toBe(few.length === 0)
          const votes = said(ask, VOTES, { ...facts, matters: ['decision'], 'votes-for': present, 'votes-against': 0 })
          expect(votes ? votes.allow : true, how).toBe(decidedByBody(handbook, body, vote).passed)
        }
  })
})

const DAYS = 86_400_000
const isAsked = (needs: Need[]) => needs.find((need) => need.kind === 'vote')!

describe.each(Object.keys(IN_WORDS))('a vote on the bylaws, whose own words ask for %s', (name) => {
  it('counts where both the numbers and those words have it so, and says what they say is in the way or still to be told', () => {
    const { handbook, ask } = made.get(name)!
    const { changes } = handbook.bylaws
    const { voteFrom } = asking(handbook, touching({ bylaws: true })).held
    for (const way of WAYS)
      for (const heldOn of [SENT, daysAfter(SENT, 13), daysAfter(SENT, 14), daysAfter(voteFrom!, -1), voteFrom!]) {
        const need = isAsked(asking(handbook, touching({ bylaws: true }), { ...way, heldOn }).needs)
        const days = (Date.parse(heldOn) - Date.parse(SENT)) / DAYS
        const there = said(ask, VOTES, { ...told(way), matters: ['bylaws'], 'members-told': heldOn > SENT, 'change-notice': days, 'voted-as-sent': true })!
        const how = JSON.stringify({ ...way, heldOn })
        expect(there.missing, how).toEqual([])
        const byNumbers = carries({ ...way, heldOn }, changes.votes) && isQuorate({ ...way, heldOn }, changes.quorum) && days >= changes.noticeDays
        expect(need.met, how).toBe(byNumbers && counts(there))
        // Nothing passes with as many against it, which the numbers say already. What they say of the notice and the votes is not said twice.
        const words = inTheWay(there).filter((reason) => !/^There are not more votes for it|^Every member has to see the change|^The number of votes for/.test(reason))
        expect([...need.because].sort(), how).toEqual(words)
        expect(Object.values(there.also.unsaid), how).toEqual(need.unsaid.map((words) => `Nobody has said whether this is in the way: “${words}”`))
        // Off the count alone: it was voted down where those who were there would have had it, had they all been for it.
        const all = isAsked(asking(handbook, touching({ bylaws: true }), { ...way, inFavor: way.inFavor + way.against + way.abstained, against: 0, abstained: 0, heldOn }).needs)
        expect(need.passed, how).toBe(carries({ ...way, heldOn }, changes.votes) && need.because.every((reason) => all.because.includes(reason)))
      }
  }, 60_000)
})

describe('a vote that nobody counted, on the bylaws', () => {
  it('waits for a count where their own words ask for a share that only a count shows', () => {
    const { handbook } = made.get('more than half of those there, reviewed first')!
    const announced = { inFavor: 0, against: 0, abstained: 0, entitled: ENTITLED, present: 5, heldOn: '2026-06-20' }
    expect(isAsked(asking(handbook, touching({ bylaws: true }), announced).needs)).toMatchObject({ passed: false, uncounted: true, because: [], met: false })
    expect(isAsked(asking(handbook, touching({ bylaws: true }), { ...announced, consent: true }).needs)).toMatchObject({ passed: true, uncounted: false, because: [], unsaid: ['It is reviewed first.'], met: true })
  })
})

describe('a vote that nobody counted, where no count would help', () => {
  it('is told what is in the way, and is asked for no count', () => {
    const { handbook } = made.get('the words that were sent, with four for it')!
    const announced = (present: number) => isAsked(asking(handbook, touching({ bylaws: true }), { inFavor: 0, against: 0, abstained: 0, entitled: ENTITLED, present, heldOn: '2026-06-20' }).needs)
    // Three can't be four, however they voted: nobody has said that too few of them were for it either.
    expect(announced(3)).toMatchObject({ passed: false, lost: false, uncounted: false, because: ['It is voted on as it was sent, and four are for it.'], met: false })
    expect(announced(5)).toMatchObject({ passed: false, lost: false, uncounted: true, because: [], met: false })
  })
})

describe('the first day that a vote on the bylaws counts', () => {
  it('is the later of the two, where their own words ask for a longer notice than the numbers do', () => {
    const from = (name: string) => asking(made.get(name)!.handbook, touching({ bylaws: true })).held.voteFrom
    expect(from('a longer notice, and most of everybody')).toBe(daysAfter(SENT, 21))
    expect(from('two meetings, and no days')).toBe(daysAfter(SENT, 56))
    expect(from('more than half of those there, reviewed first')).toBe(daysAfter(SENT, 14))
  })

  it('is the one on the draft’s page as well, and once there is a vote, that waits for no longer than the numbers do', () => {
    const { handbook } = made.get('a longer notice, and most of everybody')!
    const on = (day: string, vote?: Vote, more: object = {}) => asking(handbook, touching({ bylaws: true }), vote, { now: new Date(`${day}T12:00:00Z`), ...more }).needs.find(({ kind }) => kind === 'notice')
    const [three, two] = [new Date('2026-06-22T12:00:00Z'), new Date('2026-06-15T12:00:00Z')]
    expect(on('2026-06-16')).toMatchObject({ days: 21, until: three, met: false })
    expect(on('2026-06-22')).toMatchObject({ days: 21, until: three, met: true })
    // Five of six for it do without the three weeks, by the policy's own words: nothing is left to wait for.
    const early = { inFavor: 5, against: 1, abstained: 0, entitled: ENTITLED, heldOn: '2026-06-16' }
    expect(on('2026-06-16', early)).toMatchObject({ days: 14, until: two, met: true })
    expect(asking(handbook, touching({ bylaws: true }), early, { now: new Date('2026-06-16T12:00:00Z') }).needs.every(({ met }) => met)).toBe(true)
    expect(isAsked(asking(handbook, touching({ bylaws: true }), { ...early, inFavor: 4, against: 2 }).needs)).toMatchObject({ met: false, because: ['Everybody is told three weeks before.'] })
    expect(on('2026-06-16', early, { agreed: true })).toMatchObject({ days: 14, until: two, met: true })
    // Where the numbers ask for none, a notice in words is one all the same.
    const none = structuredClone(handbook)
    none.bylaws.changes.noticeDays = 0
    expect(asking(none, touching({ bylaws: true }), undefined, { now: new Date('2026-06-02T12:00:00Z') }).needs[0]).toMatchObject({ kind: 'notice', days: 21, met: false })
  })
})

describe('what everybody has agreed to already', () => {
  it('stands by what it was held to then, and is asked nothing anew by the words of the bylaws', () => {
    const { handbook } = made.get('more than half of those there, reviewed first')!
    const vote = { inFavor: 3, against: 2, abstained: 1, entitled: ENTITLED, heldOn: '2026-06-20' }
    expect(isAsked(asking(handbook, touching({ bylaws: true }), vote).needs)).toMatchObject({ met: false, passed: false, because: ['More than half of those there are for it.'] })
    expect(isAsked(asking(handbook, touching({ bylaws: true }), vote, { agreed: true }).needs)).toMatchObject({ met: true, because: [], unsaid: [] })
  })
})

describe('a vote that is enough, and does not count', () => {
  const late = () => ({ ...told({ inFavor: 5, against: 1, abstained: 0, entitled: 6 }), matters: ['bylaws'], 'members-told': true, 'change-notice': 3, 'voted-as-sent': true })

  it('is said to be enough, with what else is in the way of it', () => {
    const answer = said(made.get('usual')!.ask, VOTES, late())!
    expect(answer).toMatchObject({ allow: true, reasons: {}, missing: [], silent: [] })
    expect(answer.also).toEqual({ unmet: { 'amending-the-bylaws/notice': 'Every member has to see the change, word for word, 14 days before the meeting. Decide it at a later one.' }, unsaid: {} })
  })

  it('is not enough, where the number of votes is in the way as well', () => {
    const answer = said(made.get('usual')!.ask, VOTES, { ...late(), 'votes-for': 3, 'votes-against': 3 })!
    expect(answer.allow).toBe(false)
    expect(Object.keys(answer.reasons)).toEqual(['amending-the-bylaws/votes'])
    expect(Object.keys(answer.also.unmet)).toEqual(['amending-the-bylaws/notice'])
  })

  it('says what nobody has told it, in a sentence that can be read out', () => {
    const { 'voted-as-sent': _, ...facts } = late()
    const { also } = said(made.get('usual')!.ask, VOTES, { ...facts, 'change-notice': 14 })!
    expect(also.unmet).toEqual({})
    expect(Object.values(also.unsaid)).toEqual([expect.stringMatching(/^Nobody has said whether this is in the way: “It is voted on word for word as it was sent out\..+”$/)])
  })
})

describe('more than anybody can come to', () => {
  it('is no quorum of whoever is there, and nothing that would count later', () => {
    const { ask } = made.get('more than half of the votes, and ten there of fewer than that')!
    const words = 'Half of the members have to be there.'
    for (const present of [1, ENTITLED]) {
      expect(said(ask, THERE, { body: 'membership', present, 'entire-body': ENTITLED })).toMatchObject({ allow: false, reasons: { 'quorum/half': words }, also: { unmet: {}, unsaid: {} } })
      expect(said(ask, VOTES, { ...told({ inFavor: present, against: 0, abstained: 0, entitled: ENTITLED }), matters: ['decision'], 'members-told': true })).toMatchObject({ allow: false, reasons: { 'quorum/half': words }, also: { unmet: {}, unsaid: {} } })
    }
    expect(said(ask, THERE, { body: 'membership', present: 10, 'entire-body': 12 })).toMatchObject({ allow: true, reasons: {} })
  })

  it('is so of an executive committee with an empty seat', () => {
    const { ask } = made.get('executive')!
    const four = said(ask, THERE, { body: 'executive', present: 4, 'entire-body': 4, 'officers-present': 4 })!
    expect(four.allow).toBe(false)
    expect(Object.values(four.reasons)).toEqual(['At least 5 of the executive committee.'])
    expect(four.also).toEqual({ unmet: {}, unsaid: {} })
  })

  it('is so of as many votes as make a quorum, which bylaws can ask for', async () => {
    const asMany = async (name: string) => {
      const handbook = MADE[name]()
      const policy = handbook.policies['changing-the-bylaws'] as PermissionPolicy
      policy.facts.push({ id: 'quorum-votes', type: 'number', label: 'the number of members that make a quorum' })
      policy.requirements.push({ id: 'votes-make-a-quorum', condition: { match: 'all', tests: [{ fact: 'votes-for', compare: 'at-least', to: { fact: 'quorum-votes' } }] }, reason: 'As many have to be for it as make a quorum.' })
      const ask = await asker(handbook)
      return (inFavor: number) => said(ask, VOTES, { ...told({ inFavor, against: 0, abstained: ENTITLED - inFavor, entitled: ENTITLED }), matters: ['bylaws'], 'members-told': true, 'change-notice': 60, 'voted-as-sent': true })
    }
    const short = { 'amending-the-bylaws/votes-make-a-quorum': 'As many have to be for it as make a quorum.' }
    const ofHalf = await asMany('more than half of the votes, and a quorum by itself')
    expect(ofHalf(2)).toMatchObject({ allow: false, reasons: short, also: { unmet: {}, unsaid: {} } })
    expect(ofHalf(3)).toMatchObject({ allow: true, reasons: {}, also: { unmet: {}, unsaid: {} } })
    const ofTen = await asMany('more than half of the votes, and ten there of fewer than that')
    expect(ofTen(6)).toMatchObject({ allow: false, reasons: short, also: { unmet: {}, unsaid: {} } })
  })

  it('is worked out as well of five thousand', () => {
    const { ask } = made.get('a quorum, and as many for it as make one')!
    const of = (inFavor: number) => said(ask, VOTES, { ...told({ inFavor, against: 0, abstained: 5000 - inFavor, entitled: 5000 }), matters: ['bylaws'], 'members-told': true, 'change-notice': 60, 'voted-as-sent': true })
    expect(of(2499)).toMatchObject({ allow: false, reasons: { 'amending-the-bylaws/votes-make-a-quorum': 'As many have to be for it as make a quorum.' } })
    expect(of(2500)).toMatchObject({ allow: true, reasons: {}, also: { unmet: {}, unsaid: {} } })
  })
})

describe('what cannot be', () => {
  const vote = { ...told({ inFavor: 4, against: 1, abstained: 0, entitled: 6 }), matters: ['decision'], 'members-told': true }

  it('is never enough, and says which of it that is', () => {
    const { ask } = made.get('usual')!
    expect(said(ask, VOTES, vote)).toMatchObject({ allow: true, missing: [] })
    for (const [more, missing] of [
      [{ present: 8 }, ['entire-body', 'present']],
      [{ 'votes-for': 9 }, ['present', 'votes-against', 'votes-for']],
      [{ 'votes-against': -3 }, ['votes-against']],
      [{ present: 0, 'entire-body': 0, 'votes-for': 0, 'votes-against': 0 }, []],
    ] as const) {
      const answer = said(ask, VOTES, { ...vote, ...more })!
      expect(answer.allow, JSON.stringify(more)).toBe(false)
      expect(answer.missing).toEqual(missing)
    }
    expect(said(ask, THERE, { body: 'membership', present: 12, 'entire-body': 6 })).toMatchObject({ allow: false, missing: ['entire-body', 'present'] })
  })
})

describe('a rule of somebody’s own', () => {
  const more = (requirements: PermissionPolicy['requirements'], facts: PermissionPolicy['facts']) => {
    const handbook = MADE['two-thirds of the votes, and no quorum']()
    const rule = handbook.policies['deciding-at-a-meeting'] as PermissionPolicy
    rule.facts.push(...facts)
    rule.requirements.push(...requirements)
    return handbook
  }
  const vote = { ...told({ inFavor: 6, against: 4, abstained: 0, entitled: 12 }), matters: ['decision'], 'members-told': true }

  it('that turns on a choice nobody told says so, and never that the votes are enough', async () => {
    const kind = { id: 'kind-of-motion', type: 'choice', label: 'the kind of motion', choices: [{ id: 'big', label: 'big' }, { id: 'small', label: 'small' }] } as const
    const ask = await asker(more([{ id: 'kind', condition: { match: 'all', tests: [{ fact: 'kind-of-motion', among: ['big'] }] }, reason: 'Only a big one.' }], [structuredClone(kind) as never]))
    for (const inFavor of [6, 8]) expect(said(ask, VOTES, { ...vote, 'votes-for': inFavor, 'votes-against': 10 - inFavor }), String(inFavor)).toMatchObject({ allow: false, missing: ['kind-of-motion'] })
  }, 30_000)

  it('on removing a director asks for the notice itself, and not only that everybody knew', async () => {
    const handbook = VOTING.elect()
    const everybody = { id: 'all-members', type: 'number', label: 'the number of all members' } as const
    handbook.policies['removing-a-director'] = { id: 'removing-a-director', title: 'Removing a director', topic: 'officers', kind: 'permission', purpose: 'So everybody knows.', subject: 'The members', action: 'remove a director', standard: 'membership.fairgarden.org/policies/removal-by-members', facts: [{ id: 'votes-for', type: 'number', label: 'the number of votes for it' }, everybody, { id: 'notice-given', type: 'yes-no', label: 'everybody had the reasons in writing first', negative: 'they did not' }], requirements: [{ id: 'most', condition: { match: 'all', tests: [{ fact: 'votes-for', compare: 'more-than', to: { share: { numerator: 1, denominator: 2, of: 'all-members' } } }] }, reason: 'More than half of all members.' }, { id: 'reasons', condition: { match: 'all', tests: [{ fact: 'notice-given', is: true }] }, reason: 'Everybody has the reasons first.' }], examples: [] }
    handbook.pnp.chapters.push({ id: 'removing-a-director', title: 'Removing a director', procedures: [], policies: ['removing-a-director'], adoptedBy: 'membership' })
    const ask = await asker(handbook)
    const facts = { ...vote, matters: ['removing-an-officer'], position: 'director', 'votes-for': 7, 'votes-against': 3 }
    // Not every member has a vote, so how many there are of them is told as well.
    expect(said(ask, VOTES, facts)).toMatchObject({ allow: false, missing: ['all-members'] })
    expect(said(ask, VOTES, { ...facts, 'all-members': 14 })).toMatchObject({ allow: false, reasons: { 'removal-by-members/most': 'More than half of all members.' } })
    const words = 'Nobody has said whether this is in the way: “Everybody has the reasons first.”'
    expect(said(ask, VOTES, { ...facts, 'all-members': 12 })).toMatchObject({ allow: true, missing: [], also: { unmet: {}, unsaid: { 'removal-by-members/reasons': words } } })
    expect(said(ask, VOTES, { ...facts, 'all-members': 12, 'notice-given': false })!.also).toEqual({ unmet: { 'removal-by-members/reasons': 'Everybody has the reasons first.' }, unsaid: {} })
    expect(said(ask, VOTES, { ...facts, 'all-members': 12, 'notice-given': true })!.also).toEqual({ unmet: {}, unsaid: {} })
  }, 30_000)
})

describe('what is only somebody’s', () => {
  const vote = { ...told({ inFavor: 5, against: 1, abstained: 0, entitled: 6 }), matters: ['removing-an-officer'], 'members-told': true }

  it('is asked of whom it is about: how an officer is removed says nothing of a director', () => {
    const { ask } = made.get('elect')!
    expect(said(ask, VOTES, { ...vote, position: 'treasurer' })).toMatchObject({ allow: true, silent: [] })
    expect(said(ask, VOTES, { ...vote, position: 'director' })).toMatchObject({ allow: true, silent: ['removing-an-officer'] })
    expect(said(ask, VOTES, vote)).toMatchObject({ allow: false, reasons: {}, missing: ['position'] })
  })

  it('asks for the hearing that an officer has a right to, and holds nothing against the count', () => {
    const { ask } = made.get('cause')!
    const { allow, also } = said(ask, VOTES, { ...vote, position: 'treasurer', 'officer-notice': 30, 'officer-heard': false })!
    expect(allow).toBe(true)
    expect(Object.keys(also.unmet)).toEqual(['officer-removal/heard'])
    expect(Object.keys(also.unsaid)).toEqual(['officer-removal/found'])
  })

  it('asks what ending a membership does, as well as a decision', () => {
    const { ask } = made.get('ends')!
    const ending = { ...vote, matters: ['ending-a-membership'] }
    expect(said(ask, VOTES, { ...ending, 'votes-for': 3, 'votes-against': 2, present: 5 })!.reasons).toEqual({ 'expulsion/two-thirds': 'The number of votes for the motion must be at least two-thirds of the votes cast.' })
    expect(Object.keys(said(ask, VOTES, { ...ending, 'notice-given': 10, 'offered-hearing': true })!.also.unmet)).toEqual(['expulsion/notice'])
    expect(said(made.get('usual')!.ask, VOTES, ending)!.silent).toEqual(['ending-a-membership'])
  })

  it('has to be told how many of the executive committee are there, where the documents ask that', () => {
    const { ask } = made.get('committee')!
    const { 'executive-present': _there, 'executive-size': _size, ...facts } = vote
    const decision = { ...facts, matters: ['decision'] }
    expect(said(ask, VOTES, decision)).toMatchObject({ allow: false, missing: ['executive-present', 'executive-size'] })
    expect(said(ask, VOTES, { ...decision, 'executive-present': 2, 'executive-size': 5 })!.allow).toBe(false)
    expect(said(ask, VOTES, { ...decision, 'executive-present': 3, 'executive-size': 5 })!.allow).toBe(true)
  })
})

describe('an empty office', () => {
  const filling = (name: string, position: string) => made.get(name)!.ask('membership.fairgarden.org/policies/filling-an-office', { position }) as unknown as { outcome: string | null; authority: string | null; missing: string[] }

  it('is filled by whom the documents say, whichever office it is', () => {
    expect(filling('usual', 'president')).toMatchObject({ outcome: 'vice-president', authority: 'position:vice-president', missing: [] })
    expect(filling('usual', 'treasurer')).toMatchObject({ authority: 'executive', missing: [] })
    expect(filling('elect', 'treasurer')).toMatchObject({ authority: 'board', missing: [] })
    expect(filling('usual', 'beekeeper')).toMatchObject({ outcome: null, missing: ['is-presidency'] })
  })
})

describe('the first day that a vote counts', () => {
  it('is so many days later by the calendar, whatever hour it was sent at and whichever night the clocks were changed', () => {
    const { handbook } = made.get('usual')!
    const inForce = { ...handbook, organization: { ...handbook.organization, timeZone: 'America/New_York' } }
    // An hour before midnight, a week before the clocks go forward.
    const { held } = asking(inForce, touching({ bylaws: true }), undefined, { noticeFrom: new Date('2026-03-02T04:30:00Z') })
    expect(held).toMatchObject({ noticedOn: '2026-03-01', voteFrom: '2026-03-15' })
    const vote = { inFavor: 6, against: 0, abstained: 0, entitled: 6 }
    const on = (heldOn: string) => isVoted(asking(inForce, touching({ bylaws: true }), { ...vote, heldOn }, { noticeFrom: new Date('2026-03-02T04:30:00Z') }).needs)
    expect([on('2026-03-14'), on('2026-03-15')]).toEqual([false, true])
  })

  it('is not known while nobody has the words', () => {
    const { handbook } = made.get('usual')!
    expect(asking(handbook, touching({ bylaws: true }), undefined, { noticeFrom: null }).held).toEqual({ heldTo: ['bylaws'] })
  })
})
