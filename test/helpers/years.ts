/**
 * Years of an organization, made up at random: meetings, what each of them
 * decided, when that is told and by which of its tellings, and what officers
 * do about it. With it goes the plainest account there is of what should come
 * of that, to hold the service to: see `playing-years.ts`.
 *
 * A year is all in its data, so one that went wrong can be played again, and
 * with less in it.
 */

/** The same row of numbers from 0 up to 1 for the same seed. */
export const dice = (seed: number): (() => number) => {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

/**
 * Numbers in the documents: one of the members' own; one that a committee
 * looks after; and two of one rule, which is written from questions.
 */
export const ABOUT = { quiet: 'quiet-hours/hours', lent: 'tool-hours/days', small: 'who-approves-spending/small', planned: 'who-approves-spending/planned' } as const
export type About = keyof typeof ABOUT
/** What they are when the year begins. */
export const START: Readonly<Record<About, number>> = { quiet: 8, lent: 8, small: 250, planned: 1000 }
/** What somebody moves that they be: as they are, now and then. */
export const VALUES: Readonly<Record<About, readonly number[]>> = { quiet: [8, 10, 12], lent: [8, 10, 12], small: [250, 300, 400], planned: [1000, 1500, 2000] }

export interface Meeting {
  id: string
  /** The day of the year. */
  day: number
  hour: number
}

/** One telling of what was decided. */
export interface Telling {
  revision: number
  value: number
  /** Whether it carried, and whether that is enough by the bylaws. */
  vote: 'lost' | 'weak' | 'enough'
  /** Told as put right at this one of the meetings, and whether that agreed. */
  corrected?: { at: number; agreed: boolean }
  /** The days it is told on: more than one, where it is told again. */
  days: number[]
}

export interface Motion {
  name: string
  about: About
  /** Which of the meetings it was at. */
  at: number
  /** The day it takes effect. */
  on?: number
  /** Somebody wrote it as a draft, with a sentence of its own beside the number, and it is told by the name and the version of that. */
  written?: true
  tellings: Telling[]
  /** The minutes that have it were approved at that one of the meetings, and told on that day. */
  approved?: { at: number; day: number }
}

/**
 * What somebody does of their own accord, whether or not it is of any use: to
 * one of the drafts there are then; or `reword`, to a policy in force, which
 * changes its title, its note or a sentence, and none of its numbers.
 */
export interface Act {
  day: number
  does: 'adopt' | 'give up' | 'catch up' | 'send' | 'take back' | 'check' | 'approve' | 'object' | 'put back' | 'change' | 'vote' | 'reword'
  /** Which draft or policy, and which of two sides: from 0 up to 1. */
  which: number
  side: number
}

export interface Year {
  seed: number
  meetings: Meeting[]
  motions: Motion[]
  acts: Act[]
  /** There is a rule for spending, with two numbers in it: as its questions write it, or in somebody's own words since, so that each goes by its place in the rule. */
  spending?: 'questions' | 'places'
  /** Officers look after each day, and see to whatever there is to see to; or only at the end; or nobody does but by chance. */
  officers: 'diligent' | 'late' | 'careless'
}

export const yearOf = (seed: number): Year => {
  const next = dice(seed)
  const chance = (of: number) => next() < of
  const from = (least: number, most: number) => least + Math.floor(next() * (most - least + 1))
  const one = <Of>(all: readonly Of[]): Of => all[Math.floor(next() * all.length)]

  const meetings: Meeting[] = []
  for (let nth = from(3, 5); nth > 0; nth -= 1) {
    const before = meetings.at(-1)
    // By no order of their names could anybody tell which was first.
    const id = `m${Math.floor(next() * 1e9).toString(36)}`
    meetings.push(before && before.hour < 20 && chance(0.35) ? { id, day: before.day, hour: before.hour + 3 } : { id, day: (before?.day ?? 0) + from(1, 50), hour: from(9, 19) })
  }

  const spending = chance(0.3)
  const abouts = (): readonly About[] => (spending ? (chance(0.3) ? ['small', 'planned', 'quiet'] : ['small', 'planned']) : chance(0.6) ? ['quiet'] : ['quiet', 'lent'])
  const motions: Motion[] = []
  meetings.forEach((meeting, at) => {
    for (const about of abouts()) {
      if (chance(0.25)) continue
      const told = meeting.day + (chance(0.25) ? from(5, 80) : from(0, 2))
      const values = VALUES[about]
      const first: Telling = { revision: 1, value: one(values), vote: chance(0.12) ? one(['weak', 'lost']) : 'enough', days: [told] }
      const motion: Motion = { name: `${about} ${motions.length + 1}`, about, at, tellings: [first], ...(chance(0.4) ? { on: meeting.day + from(1, 90) } : {}) }
      if ((about === 'quiet' || about === 'lent') && chance(0.25)) {
        motions.push({ ...motion, written: true, ...(at + 1 < meetings.length && chance(0.4) ? { approved: { at: at + 1, day: Math.max(meetings[at + 1].day + from(0, 5), told) } } : {}) })
        continue
      }
      // A slip, which is put right without a word of any meeting.
      if (chance(0.25)) motion.tellings.push({ revision: 2, value: one(values), vote: chance(0.25) ? one(['weak', 'lost']) : 'enough', days: [told + from(0, 25)] })
      const later = meetings.length - 1 - at
      if (later > 0 && chance(0.35)) {
        const [then, agreed] = [at + from(1, later), chance(0.85)]
        motion.tellings.push({ revision: motion.tellings.length + 1, value: one(values), vote: 'enough', corrected: { at: then, agreed }, days: [Math.max(meetings[then].day + from(0, 3), told)] })
        if (agreed && later > then - at && chance(0.3)) {
          const again = then + from(1, later - (then - at))
          motion.tellings.push({ revision: motion.tellings.length + 1, value: one(values), vote: 'enough', corrected: { at: again, agreed: true }, days: [meetings[again].day + from(0, 3)] })
        }
      }
      const last = motion.tellings.at(-1)!.corrected?.at ?? at + 1
      if (last < meetings.length && chance(0.4)) motion.approved = { at: last, day: Math.max(meetings[last].day + from(0, 5), told) }
      for (const telling of motion.tellings) if (chance(0.2)) telling.days.push(telling.days[0] + from(0, 40))
      motions.push(motion)
    }
  })

  const officers = one(['diligent', 'diligent', 'late', 'careless'] as const)
  const acts: Act[] = []
  const end = Math.max(...meetings.map(({ day }) => day)) + 60
  if (officers !== 'diligent') {
    for (let nth = from(2, officers === 'careless' ? 14 : 5); nth > 0; nth -= 1) {
      acts.push({ day: from(1, end), does: one(['adopt', 'adopt', 'adopt', 'give up', 'catch up', 'catch up', 'send', 'take back', 'check', 'approve', 'object', 'put back', 'change', 'vote'] as const), which: next(), side: next() })
    }
  }
  for (let nth = from(0, 3); nth > 0; nth -= 1) acts.push({ day: from(1, end), does: 'reword', which: next(), side: next() })
  acts.sort((left, right) => left.day - right.day)
  return { seed, meetings, motions, acts, ...(spending ? { spending: dice(~seed)() < 0.4 ? 'places' : 'questions' } : {}), officers }
}

/** The days on which something happens, the first of them first; and one long after, when every day that was decided has come. */
export const daysOf = ({ motions, acts }: Year): number[] => {
  const days = new Set([...motions.flatMap(({ on, tellings, approved }) => [...tellings.flatMap((telling) => telling.days), ...(on === undefined ? [] : [on]), ...(approved ? [approved.day] : [])]), ...acts.map(({ day }) => day)])
  const all = [...days].toSorted((left, right) => left - right)
  return [...all, (all.at(-1) ?? 0) + 120]
}

/** The same with one thing less in it, each way there is: to find what it is that goes wrong. */
export const lessOf = function* (year: Year): Generator<Year> {
  const without = <Of>(all: readonly Of[], nth: number) => all.toSpliced(nth, 1)
  for (const nth of year.motions.keys()) yield { ...year, motions: without(year.motions, nth) }
  for (const nth of year.acts.keys()) yield { ...year, acts: without(year.acts, nth) }
  for (const [nth, motion] of year.motions.entries()) {
    const as = (other: Motion): Year => ({ ...year, motions: year.motions.with(nth, other) })
    if (motion.approved) yield as({ ...motion, approved: undefined })
    if (motion.written) yield as({ ...motion, written: undefined })
    if (motion.on !== undefined) yield as({ ...motion, on: undefined })
    for (const [which, telling] of motion.tellings.entries()) {
      if (motion.tellings.length > 1) yield as({ ...motion, tellings: without(motion.tellings, which) })
      if (telling.days.length > 1) yield as({ ...motion, tellings: motion.tellings.with(which, { ...telling, days: telling.days.slice(0, 1) }) })
    }
  }
}
