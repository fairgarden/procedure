import { describe, expect, it } from 'vitest'
import { agreedRows, fellShort, nextOf, rowsOf, votedDown, wordsOn, type Known, type Looking } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/readiness'
import type { Need } from '@fairgarden/procedure/lib/handbook/approval'

const approval = (more: Partial<Extract<Need, { kind: 'approvals' }>> = {}): Need => ({ kind: 'approvals', from: 'finance', needed: 1, given: [], by: ['sam'], met: false, alone: false, vacant: false, ...more })
const notice: Need = { kind: 'notice', days: 14, from: null, until: null, onItsWay: false, couldNot: false, letters: 0, waived: false, met: false }
const vote: Need = { kind: 'members', vote: null, ahead: false, rules: [], because: [], lost: false, carried: false, uncounted: false, unsettled: false, alsoAsk: [], met: false }
const counted = { heldOn: '2026-06-01', inFavor: 2, against: 9, abstained: 0, entitled: 12 }
const rule = { votes: { numerator: 2, denominator: 3, atLeast: true }, noticeDays: 14 } as Extract<Need, { kind: 'vote' }>['rule']
/** Of the bylaws, as nobody has voted yet: `more` is what there is of it. */
const bylaws = (more: Partial<Extract<Need, { kind: 'vote' }>> = {}): Need => ({ kind: 'vote', rule, first: false, because: [], unsaid: [], vote: null, ahead: false, passed: false, lost: false, uncounted: false, quorate: false, afterNotice: false, byTheNumbers: false, unsettled: false, met: false, ...more })
const consent: Need = { kind: 'consent', by: 'Oak Street Garden', on: null, met: false }
/** What a meeting decided goes against a policy in force. */
const settled: Need = { kind: 'settled', against: [{ policy: 'spending', title: 'Spending', says: 'It costs $900.' }], met: false }
/** The minutes put right at a later meeting, by `more` of what that takes. */
const corrected = (more: Partial<Extract<Need, { kind: 'corrected' }>> = {}): Need => ({ kind: 'corrected', body: 'membership', heldOn: '2026-07-01', vote: { ...counted, heldOn: '2026-07-01' }, same: true, beyond: [], ahead: false, passed: false, uncounted: false, because: [], alsoAsk: [], met: false, ...more })

/** Written, in order and up to date: whatever a test is about is said over it. */
const open = (more: Partial<Known> = {}): Known => ({ state: 'open', things: 2, errors: 0, after: true, behind: false, conflicts: 0, needed: 0, unsaved: false, checks: 'none', needs: [], ready: false, told: false, words: [], ...more })
const review = (more: Partial<Known> = {}): Known => open({ state: 'review', checks: 'passed', needs: [approval()], ...more })

const writer: Looking = { sub: 'ana', editable: true, officer: false, drafts: true }
const approver: Looking = { sub: 'sam', editable: false, officer: false, drafts: true }
const officer: Looking = { sub: 'olu', editable: false, officer: true, drafts: true }
const member: Looking = { sub: 'kim', editable: false, officer: false, drafts: false }

const kinds = (known: Known) => rowsOf(known).map(({ kind, met }) => `${met ? '+' : '-'}${kind}`)

describe('what counts for a draft, a row for each', () => {
  it('is nothing before anything is written, and then what it takes to send it', () => {
    expect(kinds(open({ things: 0, behind: true }))).toEqual([])
    expect(kinds(open())).toEqual(['+things', '+errors', '+behind'])
    expect(kinds(open({ errors: 3, behind: true, conflicts: 1, needed: 2 }))).toEqual(['+things', '-errors', '-behind', '-needed'])
    // Before anything is in force there is nothing to be behind of.
    expect(kinds(open({ after: false }))).toEqual(['+things', '+errors'])
  })

  it('says what the checks found only where nothing has been typed since', () => {
    expect(kinds(open({ checks: 'failed' }))).toContain('-checks')
    expect(kinds(open({ checks: 'failed', unsaved: true }))).not.toContain('-checks')
    // They fail for what both changed, which has a row of its own.
    expect(kinds(open({ checks: 'failed', behind: true, conflicts: 1 }))).toEqual(['+things', '+errors', '-behind'])
    // Sending it runs them.
    expect(kinds(open({ checks: 'stale' }))).toEqual(['+things', '+errors', '+behind'])
  })

  it('is each thing adopting it takes, in review, with who asks for changes on the row of what was said', () => {
    expect(kinds(review())).toEqual(['-need', '+checks'])
    const words = [
      { person: 'sam', verdict: 'changes' as const },
      { person: 'olu', verdict: 'approve' as const },
    ]
    const asked = review({ needs: [approval(), { kind: 'no_objections', by: ['sam'], met: false }], words })
    expect(kinds(asked)).toEqual(['-need', '-words', '+checks'])
    expect(rowsOf(asked)[1]).toEqual({ kind: 'words', met: false, people: 2, asking: 1 })
    expect(kinds(review({ unsaved: true, checks: 'stale', needed: 1 }))).toEqual(['-need', '-unsent', '-checks', '-needed'])
    expect(kinds(review({ things: 0, needs: [] }))).toEqual(['-things', '+checks'])
  })

  it('is behind, in review, only where both changed the same thing: it can be adopted on top of anything else', () => {
    expect(kinds(review({ behind: true }))).toEqual(['-need', '+checks'])
    expect(kinds(review({ behind: true, conflicts: 2 }))).toEqual(['-need', '-behind', '+checks'])
  })

  it('is that a correction was approved with the minutes, and what is in the way of that before it is sent', () => {
    expect(kinds(open({ needs: [corrected()] }))).toEqual(['+things', '+errors', '+behind', '-need'])
    expect(kinds(open({ needs: [corrected({ passed: true, met: true })] }))).toEqual(['+things', '+errors', '+behind'])
    expect(kinds(review({ needs: [corrected({ passed: true, met: true })] }))).toEqual(['+need', '+checks'])
  })

  it('is what the site has yet to be updated with, once everybody has agreed', () => {
    expect(agreedRows(0).map(({ kind }) => kind)).toEqual(['agreed', 'in-force'])
    expect(agreedRows(2)[1]).toEqual({ kind: 'needed', met: false, count: 2 })
  })
})

describe('the one thing to do next', () => {
  it('is, for whoever is writing it, what is in the way before sending it', () => {
    expect(nextOf(open({ things: 0, behind: true }), writer)).toEqual({ step: 'start' })
    expect(nextOf(open({ errors: 1, behind: true }), writer)).toEqual({ step: 'fix' })
    expect(nextOf(open({ behind: true }), writer)).toEqual({ step: 'catch-up' })
    expect(nextOf(open({ behind: true, conflicts: 1 }), writer)).toEqual({ step: 'settle' })
    // Catching up is refused while something is in no saved version.
    expect(nextOf(open({ behind: true, conflicts: 1, unsaved: true }), writer)).toEqual({ step: 'save' })
    expect(nextOf(open({ checks: 'failed' }), writer)).toEqual({ step: 'see-checks' })
    expect(nextOf(open({ unsaved: true }), writer)).toEqual({ step: 'send' })
    expect(nextOf(open(), member)).toEqual({ waits: { for: 'writer' } })
  })

  it('is a review only for somebody whose approval counts and is still to come', () => {
    expect(nextOf(review(), approver)).toEqual({ step: 'review' })
    expect(nextOf(review(), writer)).toMatchObject({ waits: { for: 'need', need: { kind: 'approvals' } } })
    expect(nextOf(review(), member)).toMatchObject({ waits: { for: 'need', need: { kind: 'approvals' } } })
    expect(nextOf(review({ needs: [approval({ needed: 2, by: ['sam', 'pat'], given: ['sam'] })] }), approver)).toMatchObject({ waits: { for: 'need' } })
  })

  it('is to answer what was asked for, and to wait for that for whoever asked', () => {
    const asked = review({ needs: [approval(), { kind: 'no_objections', by: ['sam'], met: false }] })
    expect(nextOf(asked, writer)).toEqual({ step: 'answer' })
    expect(nextOf(asked, approver)).toEqual({ waits: { for: 'writer' } })
    // Asked for by somebody who works on it, it is theirs to do: they would be told to wait for themselves.
    expect(nextOf(asked, { ...approver, editable: true })).toEqual({ step: 'answer' })
    const herself = review({ needs: [approval({ given: ['sam'], met: true }), { kind: 'no_objections', by: ['ana'], met: false }] })
    expect(nextOf(herself, writer)).toEqual({ step: 'answer' })
    // Changed since, it is theirs to send.
    expect(nextOf({ ...asked, unsaved: true }, writer)).toEqual({ step: 'send-changes' })
  })

  it('is an officer’s to adopt, once it has everything, and to write down the vote it waits for', () => {
    const met = [approval({ given: ['sam'], met: true })]
    expect(nextOf(review({ needs: met, ready: true }), officer)).toEqual({ step: 'adopt' })
    expect(nextOf(review({ needs: met, ready: true }), member)).toEqual({ waits: { for: 'officer' } })
    expect(nextOf(review({ needs: [vote] }), officer)).toEqual({ step: 'vote' })
    expect(nextOf(review({ needs: [vote] }), member)).toMatchObject({ waits: { need: { kind: 'members' } } })
    // The vote is held once the notice is up.
    expect(nextOf(review({ needs: [notice, vote] }), officer)).toMatchObject({ waits: { need: { kind: 'notice' } } })
  })

  it('is to say which of two votes of one day counts, for an officer, before anything is said of how either went', () => {
    for (const need of [bylaws({ vote: counted, unsettled: true }), { ...vote, vote: counted, lost: true, unsettled: true } as Need]) {
      for (const told of [true, false]) {
        const two = review({ told, needs: [need] })
        expect(nextOf(two, officer)).toEqual({ step: 'settle-votes' })
        for (const looking of [writer, member]) expect(nextOf(two, looking)).toEqual({ waits: { for: 'settle-votes' } })
      }
      // Neither counts yet, so neither was lost.
      expect([fellShort(need), votedDown(need)]).toEqual([false, false])
    }
  })

  it('is an officer’s to adopt where the minutes put it right, and nobody’s to vote on again where they did not', () => {
    const met = corrected({ passed: true, met: true })
    expect(nextOf(review({ told: true, needs: [met], ready: true }), officer)).toEqual({ step: 'adopt' })
    for (const looking of [officer, writer, member]) expect(nextOf(review({ told: true, needs: [corrected()] }), looking)).toMatchObject({ waits: { for: 'need', need: { kind: 'corrected' } } })
    // One that came to the same words since is settled first, by whoever can work on it.
    expect(nextOf(open({ behind: true, conflicts: 1, needs: [met] }), { ...officer, editable: true })).toEqual({ step: 'settle' })
  })

  it('is to put back what was approved with the minutes, where the draft says something else', () => {
    const other = corrected({ passed: true, same: false })
    for (const known of [open({ needs: [other] }), review({ told: true, needs: [other] })]) {
      expect(nextOf(known, { ...officer, editable: true })).toEqual({ step: 'put-back' })
      expect(nextOf(known, member)).toEqual({ waits: { for: 'writer' } })
    }
    // Where not enough were for it, putting it back is no help.
    expect(nextOf(review({ told: true, needs: [corrected({ same: false })] }), { ...officer, editable: true })).toMatchObject({ waits: { need: { kind: 'corrected' } } })
  })

  it('is another vote, or to change it first, once the one that was held is not enough', () => {
    for (const lost of [{ ...vote, vote: counted, lost: true }, bylaws({ vote: counted, lost: true, quorate: true, afterNotice: true }), bylaws({ vote: counted, lost: true })]) {
      const held = review({ needs: [approval({ given: ['sam'], met: true }), lost as Need] })
      expect(fellShort(lost as Need)).toBe(true)
      expect(nextOf(held, officer)).toEqual({ step: 'vote-again' })
      expect(nextOf(held, writer)).toEqual({ step: 'change-again' })
      expect(nextOf(held, member)).toEqual({ waits: { for: 'vote' } })
    }
    // One that is written down for a day still to come has not been held.
    const ahead = review({ needs: [bylaws({ vote: counted, ahead: true })] })
    expect(nextOf(ahead, officer)).toEqual({ step: 'vote' })
    expect(nextOf(ahead, member)).toMatchObject({ waits: { need: { kind: 'vote' } } })
  })

  it('is another vote, and nothing to change, where it was not voted down, but too soon, or with too few there, or never counted', () => {
    const carried = { ...counted, inFavor: 11, against: 0 }
    for (const over of [bylaws({ vote: carried, passed: true, quorate: true }), bylaws({ vote: carried, passed: true, afterNotice: true }), { ...vote, vote: carried, carried: true, because: ['There is no quorum.'] } as Need, bylaws({ vote: { ...counted, inFavor: 0, against: 0, present: 11 }, uncounted: true, quorate: true, afterNotice: true }), bylaws({ vote: { ...counted, inFavor: 0, against: 0, present: 11 }, because: ['It takes fifty votes.'], quorate: true, afterNotice: true })]) {
      // Whether the notice is up by now or not.
      for (const needs of [[over], [notice, over]]) {
        expect(votedDown(over)).toBe(false)
        expect(nextOf(review({ needs }), officer)).toEqual({ step: 'vote-over' })
        expect(nextOf(review({ needs }), writer)).toEqual({ waits: { for: 'vote-over' } })
        expect(nextOf(review({ needs }), member)).toEqual({ waits: { for: 'vote-over' } })
      }
    }
  })

  it('is never to write down a vote that the app the meeting was held in has told', () => {
    const lost = review({ told: true, needs: [bylaws({ vote: counted, lost: true })] })
    expect(nextOf(lost, officer)).toEqual({ waits: { for: 'vote' } })
    expect(nextOf(lost, { ...officer, editable: true })).toEqual({ step: 'change-again' })
    const over = review({ told: true, needs: [bylaws({ vote: { ...counted, inFavor: 11, against: 0 }, passed: true, afterNotice: true })] })
    expect(nextOf(over, officer)).toEqual({ waits: { for: 'vote-over' } })
    expect(nextOf(review({ told: true, needs: [bylaws({ vote: counted, ahead: true })] }), officer)).toMatchObject({ waits: { need: { kind: 'vote' } } })
    // When somebody else agreed to it is no part of what the meeting tells.
    expect(nextOf(review({ told: true, needs: [bylaws({ vote: { ...counted, inFavor: 9, against: 2 }, passed: true, quorate: true, afterNotice: true, met: true }), consent] }), officer)).toEqual({ step: 'consent' })
  })

  it('is to write down the vote before the notice is up only where enough votes do without it', () => {
    expect(nextOf(review({ needs: [notice, bylaws()] }), officer)).toMatchObject({ waits: { need: { kind: 'notice' } } })
    const without = review({ needs: [notice, bylaws({ rule: { ...rule, withoutNotice: { numerator: 2, denominator: 3 } } })] })
    expect(nextOf(without, officer)).toEqual({ step: 'vote' })
    expect(nextOf(without, member)).toMatchObject({ waits: { need: { kind: 'notice' } } })
  })

  it('is the day another organization agreed, once the vote is in', () => {
    const voted = review({ needs: [bylaws({ vote: { ...counted, inFavor: 9, against: 2 }, passed: true, quorate: true, afterNotice: true, met: true }), consent] })
    expect(nextOf(voted, officer)).toEqual({ step: 'consent' })
    expect(nextOf(voted, member)).toMatchObject({ waits: { need: { kind: 'consent' } } })
    // One form has both, and the vote comes first.
    expect(nextOf(review({ needs: [bylaws(), consent] }), officer)).toEqual({ step: 'vote' })
  })

  it('is to have what was decided agree with what is in force, before anybody votes on it', () => {
    const against = review({ needs: [settled, approval(), vote] })
    expect(nextOf(against, writer)).toEqual({ step: 'agree' })
    expect(nextOf(against, { ...officer, editable: true })).toEqual({ step: 'agree' })
    // Approving it now would be for nothing.
    expect(nextOf(against, { ...approver, editable: true })).toEqual({ step: 'agree' })
    // Whose approval it takes can say what they think of it all the same.
    expect(nextOf(against, approver)).toEqual({ step: 'review' })
    expect(nextOf(against, member)).toEqual({ waits: { for: 'need', need: settled } })
    // It is said while it is being written too, and it can be sent like that: somebody else may have to settle it.
    expect(kinds(open({ needs: [settled, approval()] }))).toEqual(['+things', '+errors', '+behind', '-need'])
    expect(nextOf(open({ needs: [settled] }), writer)).toEqual({ step: 'send' })
  })

  it('is to take it out of review, for whoever is writing it, where nothing is left in it', () => {
    const empty = review({ things: 0, needs: [], checks: 'stale' })
    expect(nextOf(empty, writer)).toEqual({ step: 'take-back' })
    expect(nextOf(empty, approver)).toEqual({ waits: { for: 'writer' } })
  })

  it('never has whoever is writing it wait for whoever is writing it', () => {
    const needs: Need[] = [approval(), { kind: 'no_objections', by: ['ana'], met: false }, notice, bylaws(), bylaws({ vote: counted }), vote, consent, settled]
    for (const checks of ['passed', 'failed', 'stale'] as const)
      for (const conflicts of [0, 1])
        for (const unsaved of [false, true])
          for (const things of [0, 2])
            for (const need of needs)
              for (const who of [writer, { ...officer, editable: true }, { ...writer, drafts: false }])
                expect(nextOf(review({ checks, conflicts, unsaved, things, needs: [need] }), who)).not.toEqual({ waits: { for: 'writer' } })
  })

  it('is the checks before the day it takes effect, since it cannot be adopted that day without them', () => {
    const later: Need = { kind: 'effective', on: '2027-01-01', met: false }
    expect(nextOf(review({ checks: 'stale', needs: [later] }), member)).toEqual({ waits: { for: 'checks' } })
    expect(nextOf(review({ needs: [later] }), officer)).toEqual({ waits: { for: 'need', need: later } })
  })

  it('is to run the checks again where something was adopted since, for anybody who may', () => {
    const stale = review({ behind: true, checks: 'stale', needs: [approval({ given: ['sam'], met: true })] })
    expect(nextOf(stale, writer)).toEqual({ step: 'check' })
    expect(nextOf(stale, member)).toEqual({ waits: { for: 'checks' } })
  })
})

describe('what each person last said of a version', () => {
  it('leaves an approval standing under a comment, and what was said of another version out', () => {
    const said = [
      { person: 'sam', verdict: 'changes' as const, commit: 'one' },
      { person: 'sam', verdict: 'approve' as const, commit: 'two' },
      { person: 'kim', verdict: 'comment' as const, commit: 'two' },
      { person: 'sam', verdict: 'comment' as const, commit: 'two' },
    ]
    expect(wordsOn(said, 'two')).toEqual([
      { person: 'sam', verdict: 'approve' },
      { person: 'kim', verdict: 'comment' },
    ])
    expect(wordsOn(said, null)).toEqual([])
  })
})
