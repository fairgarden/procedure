import type { Need } from '@fairgarden/procedure/lib/handbook/approval'

/**
 * Whether a draft can go forward, and what is in the way: worked out from
 * what its page knows of it, apart from how it is said and drawn. See
 * `Readiness.tsx`.
 */

/** What is known of a draft that is being written, or is in review. */
export interface Known {
  state: 'open' | 'review'
  /** How many things it writes or changes. */
  things: number
  /** What has to be put right before anybody else reads it. */
  errors: number
  /** Whether anything is in force that it could be behind of. */
  after: boolean
  /** Something has been adopted since it was started, or last caught up. */
  behind: boolean
  /** How many things it and what was adopted since both changed. */
  conflicts: number
  /** How many things it goes by that are not where it is going. */
  needed: number
  /** Something in it is in no saved version: in review, nobody else sees that yet. */
  unsaved: boolean
  /** What the checks said of the version there is, beside what is in force: `stale` where they have not been run on the two together, `none` where there is no version. */
  checks: 'passed' | 'failed' | 'stale' | 'none'
  needs: readonly Need[]
  /** Everything adopting it takes is there: see `progressOf`. */
  ready: boolean
  /** The app a meeting was held in told how the vote went: whoever keeps that puts it right there, and the next is most likely held there too. */
  told: boolean
  /** What each person last said of the version there is. */
  words: readonly { person: string; verdict: 'approve' | 'changes' | 'comment' }[]
}

/** Who is looking at it, and what they may do. */
export interface Looking {
  sub: string
  editable: boolean
  officer: boolean
  /** They have a position, or a group: what lets somebody start a draft lets them run the checks on one. */
  drafts: boolean
}

export type Row =
  | { kind: 'things'; met: boolean; count: number }
  | { kind: 'errors'; met: boolean; count: number }
  | { kind: 'behind'; met: boolean; conflicts: number }
  | { kind: 'need'; met: boolean; need: Exclude<Need, { kind: 'no_objections' }> }
  | { kind: 'words'; met: boolean; people: number; asking: number }
  | { kind: 'checks'; met: boolean; said: 'passed' | 'failed' | 'stale' }
  | { kind: 'unsent'; met: false }
  | { kind: 'needed'; met: false; count: number }
  | { kind: 'agreed'; met: true }
  | { kind: 'in-force'; met: false }

/**
 * What counts, a row for each: ticked, or in the way. What was never asked of
 * it has none, so that nobody reads that nothing is wrong with what there is
 * nothing of.
 */
export const rowsOf = (known: Known): Row[] => {
  const { state, things, errors, after, behind, conflicts, needed, unsaved, checks, needs, words } = known
  const goesBy: Row[] = needed > 0 ? [{ kind: 'needed', met: false, count: needed }] : []
  if (state === 'open') {
    if (things === 0) return goesBy
    return [
      { kind: 'things', met: true, count: things },
      { kind: 'errors', met: errors === 0, count: errors },
      ...(after ? [{ kind: 'behind' as const, met: !behind, conflicts }] : []),
      // Nobody is asked to agree to it yet: but this is for whoever is writing it to put right, and so it is said by now.
      ...needs.flatMap((need) => (need.kind === 'settled' || (need.kind === 'corrected' && !need.met) ? [{ kind: 'need' as const, met: false, need }] : [])),
      // Sending it runs them: only what they found is in the way, and what both changed is said already.
      ...(checks === 'failed' && !unsaved && conflicts === 0 ? [{ kind: 'checks' as const, met: false, said: checks }] : []),
      ...goesBy,
    ]
  }
  const asking = words.filter(({ verdict }) => verdict === 'changes').length
  return [
    ...(things === 0 ? [{ kind: 'things' as const, met: false, count: 0 }] : needs.flatMap((need) => (need.kind === 'no_objections' ? [] : [{ kind: 'need' as const, met: need.met, need }]))),
    ...(words.length > 0 ? [{ kind: 'words' as const, met: !needs.some(({ kind }) => kind === 'no_objections'), people: words.length, asking }] : []),
    ...(unsaved ? [{ kind: 'unsent' as const, met: false as const }] : []),
    // Behind, and nothing in both: it can be adopted as it is, on top of what there is now.
    ...(conflicts > 0 ? [{ kind: 'behind' as const, met: false, conflicts }] : []),
    ...(checks === 'none' || (checks === 'failed' && conflicts > 0) ? [] : [{ kind: 'checks' as const, met: checks === 'passed', said: checks }]),
    ...goesBy,
  ]
}

/** The same of one that everybody has agreed to, and that is in force once the site has been updated with it. */
export const agreedRows = (needed: number): Row[] => [{ kind: 'agreed', met: true }, ...(needed > 0 ? [{ kind: 'needed' as const, met: false as const, count: needed }] : []), { kind: 'in-force', met: false }]

/** The one thing whoever is looking can do next. */
export type Step =
  /** To begin: nothing is written yet. */
  | 'start'
  | 'fix'
  /** What has been adopted since is only taken in beside a saved version. */
  | 'save'
  /** Choose between what both changed: a form of its own. */
  | 'settle'
  | 'catch-up'
  | 'see-checks'
  | 'send'
  | 'send-changes'
  /** Somebody asked for changes: read which, and make them. */
  | 'answer'
  /** What a meeting decided goes against something in force: change the one or the other. */
  | 'agree'
  /** It puts minutes right, and is not what was approved with them: nothing else can be adopted for that. */
  | 'put-back'
  | 'adopt'
  | 'review'
  | 'check'
  | 'vote'
  /** Two votes of one day are written down, and somebody has to say which of them counts. */
  | 'settle-votes'
  /** Too few were for it in the vote that was written down: to write down another. */
  | 'vote-again'
  /** It was not voted down, and does not count, for having been too soon, or with too few there, or since nobody counted: the same, and nothing to change. */
  | 'vote-over'
  /** Too few were for it, for whoever is writing it: to change it first. */
  | 'change-again'
  /** The members have voted for it, and another organization has yet to agree. */
  | 'consent'
  /** In review with nothing left in it for anybody to agree to. */
  | 'take-back'

/** Whom it waits for, or what, where there is nothing for whoever is looking to do. */
export type Waiting = { for: 'officer' | 'writer' | 'settle-votes' | 'vote' | 'vote-over' | 'checks' | 'nothing' } | { for: 'need'; need: Exclude<Need, { kind: 'no_objections' }> }

/** Whether two votes of one day are written down, and nobody has said which of them counts. */
export const isUnsettled = (need: Need): boolean => (need.kind === 'vote' || need.kind === 'members') && need.unsettled

/** Whether it is a vote that was held and is not enough: too few for it, too few there, too soon, or never counted where it takes a count. */
export const fellShort = (need: Need): boolean => (need.kind === 'vote' || need.kind === 'members') && need.vote !== null && !need.met && !need.ahead && !need.unsettled

/** Of one that is not: whether that is for how many were against it, and not only for how many were there, or when, or for want of a count. */
export const votedDown = (need: Need): boolean => fellShort(need) && !(need.kind === 'vote' ? need.passed || need.uncounted : need.kind === 'members' && need.carried)

/** Whether it puts minutes right that were approved so, and says something else than that. */
const isNotAsApproved = (need: Need): boolean => need.kind === 'corrected' && need.passed && !need.ahead && !need.same

export const nextOf = (known: Known, { sub, editable, officer, drafts }: Looking): { step: Step } | { waits: Waiting } => {
  const { state, things, errors, behind, conflicts, unsaved, checks, needs, ready, told } = known
  if (state === 'open') {
    if (!editable) return { waits: { for: 'writer' } }
    if (things === 0) return { step: 'start' }
    if (errors > 0) return { step: 'fix' }
    if (behind) return { step: unsaved ? 'save' : conflicts > 0 ? 'settle' : 'catch-up' }
    if (needs.some(isNotAsApproved)) return { step: 'put-back' }
    return { step: checks === 'failed' && !unsaved ? 'see-checks' : 'send' }
  }
  if (editable && unsaved) return { step: 'send-changes' }
  if (editable && conflicts > 0) return { step: 'settle' }
  if (things === 0) return editable ? { step: 'take-back' } : { waits: { for: 'writer' } }
  if (ready) return officer ? { step: 'adopt' } : { waits: { for: 'officer' } }
  const unmet = needs.flatMap((need) => (need.met || need.kind === 'no_objections' ? [] : [need]))
  const objecting = needs.flatMap((need) => (need.kind === 'no_objections' ? need.by : []))
  // It can't be put into force as it is, whoever agrees to it: what they agree to is another version, once this is settled.
  if (editable && unmet.some(({ kind }) => kind === 'settled')) return { step: 'agree' }
  if (editable && unmet.some(isNotAsApproved)) return { step: 'put-back' }
  // Whose approval counts, and who has not given it. Somebody who asked for changes has had their say.
  if (unmet.some((need) => need.kind === 'approvals' && need.by.includes(sub) && !need.given.includes(sub)) && !objecting.includes(sub)) return { step: 'review' }
  // Theirs to answer, whoever asked: somebody can ask it of what they wrote themselves.
  if (editable && objecting.length > 0) return { step: 'answer' }
  if (editable && checks === 'failed') return { step: 'see-checks' }
  if (drafts && checks === 'stale' && conflicts === 0 && !unsaved) return { step: 'check' }
  // Whoever is writing it has been told to by now, each with what to do about it: nobody waits for themselves.
  if (unsaved || conflicts > 0 || objecting.length > 0 || checks === 'failed') return { waits: { for: 'writer' } }
  const settling = unmet.find(({ kind }) => kind === 'settled')
  if (settling) return { waits: { for: 'need', need: settling } }
  if (unmet.some(isNotAsApproved)) return { waits: { for: 'writer' } }
  // Before anything is said of either: which of them it goes by is not known.
  if (unmet.some(isUnsettled)) return officer ? { step: 'settle-votes' } : { waits: { for: 'settle-votes' } }
  // Nobody writes down by hand how a vote went, where the meeting's own app has.
  const writes = officer && !told
  if (unmet.some(votedDown)) return writes ? { step: 'vote-again' } : editable ? { step: 'change-again' } : { waits: { for: 'vote' } }
  if (unmet.some(fellShort)) return writes ? { step: 'vote-over' } : { waits: { for: 'vote-over' } }
  const voting = unmet.some(({ kind }) => kind === 'vote' || kind === 'members')
  // Before a vote that needs notice, there is none to write down: but for one that so many are for that it needs none, which is what writing it down shows.
  const early = unmet.some(({ kind }) => kind === 'notice') && !unmet.some((need) => need.kind === 'vote' && need.rule.withoutNotice)
  if (writes && voting && !early) return { step: 'vote' }
  if (officer && !voting && unmet.some(({ kind }) => kind === 'consent')) return { step: 'consent' }
  // The day it takes effect is only waited for once it could: the checks come before it.
  const [first] = unmet.filter(({ kind }) => kind !== 'effective')
  if (!first && checks === 'stale') return { waits: { for: 'checks' } }
  return unmet.length > 0 ? { waits: { for: 'need', need: first ?? unmet[0] } } : { waits: { for: 'nothing' } }
}

/** What each person last said of one version of it: a comment leaves an approval standing. */
export const wordsOn = (reviews: readonly { person: string; verdict: 'approve' | 'changes' | 'comment'; commit: string }[], version: string | null): Known['words'] => {
  const last = new Map<string, 'approve' | 'changes' | 'comment'>()
  // The oldest first, as they are kept.
  for (const { person, verdict, commit } of reviews) if (commit === version && (verdict !== 'comment' || !last.has(person))) last.set(person, verdict)
  return [...last].map(([person, verdict]) => ({ person, verdict }))
}
