import { nameKey } from './committee-names.ts'
import { capitalize, listInEnglish, lowerFirst, monthName } from './english.ts'
import { MONTHS, type AgendaKind, type Handbook, type MeetingBody, type Month } from './model.ts'
import { monthsFrom } from './regular-days.ts'

/**
 * What comes round, and the meetings there are for it: which months it is in,
 * and what becomes of it in a month without a meeting. Nothing is written down
 * for a meeting that isn't held: whoever acts for them then takes it, or it is
 * at a meeting there is, the next one or the last before. It is asked as
 * somebody picks a month, and said where the year is read.
 *
 * Apart from the year itself, since a form in a browser loads it. The CLI does
 * as well, natively, so it keeps to syntax Node can strip.
 */

/** How often something is that has months of its own, and how many months it is from one to the next. */
export const APART = { quarter: 3, 'half-year': 6, year: 12 } as const
export type Apart = keyof typeof APART
export const isApart = (often: string): often is Apart => Object.hasOwn(APART, often)

const isMonth = (month: string | undefined): month is Month => MONTHS.includes(month as Month)
const inOrder = (months: readonly Month[]): Month[] => MONTHS.filter((month) => months.includes(month))

/** The months of what is so often, from the one that was picked, in the order of the year. */
export const monthsApart = (often: Apart, first: Month): Month[] => inOrder(monthsFrom(first, MONTHS[(MONTHS.indexOf(first) + MONTHS.length - 1) % MONTHS.length], APART[often]))

/**
 * The month that *The year* has the election or the dues in, as its questions
 * wrote it: for a rule on the same thing to start from, where the year was
 * written first. It starts from theirs in the same way (`library/the-year.ts`),
 * so that neither is found against the other for what was only left as it stood.
 */
export const monthInTheYear = ({ policies }: Pick<Handbook, 'policies'>, line: 'election' | 'dues'): Month | undefined => {
  const term = Object.hasOwn(policies, 'the-year') ? policies['the-year'].terms?.find(({ id }) => id === line) : undefined
  const months = term?.type === 'schedule' && term.value.unit === 'year' ? term.value.months : undefined
  return months?.length === 1 ? months[0] : undefined
}

/** A body that acts for the members in a month in which they don't meet. */
export interface Acting {
  body: 'executive' | 'board'
  /** At the start of a sentence: "The executive committee". */
  who: string
  many: boolean
  /** The months it meets in, where the documents say. */
  months?: readonly Month[]
}

/** A body that has no meeting in some months. */
export interface Meets {
  /** Whose meeting, at the start of a sentence: "The members". */
  who: string
  /** Whether they are several, as the members are, and "don't" meet: a board "doesn't". */
  many: boolean
  /** The months they meet in. */
  months: readonly Month[]
  /** Of the members alone: whoever can take something in a month that they don't meet in, the first who meets then. */
  acting?: readonly Acting[]
}

/** Who acts in some months: in each the first of them who meets then, each with its months; and those of them in which none does. */
export const actingIn = (acting: readonly Acting[] = [], missed: readonly Month[]): { takers: { by: Acting; months: Month[] }[]; nobody: Month[] } => {
  const by = new Map(missed.map((month) => [month, acting.find(({ months }) => months?.includes(month) ?? true)]))
  const those = (one: Acting | undefined) => inOrder(missed.filter((month) => by.get(month) === one))
  return { takers: acting.flatMap((one) => (those(one).length > 0 ? [{ by: one, months: those(one) }] : [])), nobody: those(undefined) }
}

/** What another body has in some months, as the documents have it, of something that comes before the members. */
export interface Away {
  body: 'executive' | 'board'
  /** In the middle of a sentence: "the executive committee". */
  who: string
  months: readonly Month[]
  /** Only because the members don't meet then: not where it was left with them all the same. */
  because?: true
}

/** Those there are, by what a question calls each: `membership`, `board`, `executive`, and a committee by its name, as `byName` has it. */
export type MeetsBy = Readonly<Record<string, Meets>>
export const byName = (committee: string): string => `committee:${nameKey(committee)}`

/** The other months, from the one after this on, and this one last. */
const after = (month: Month): Month[] => {
  const from = MONTHS.indexOf(month) + 1
  return [...MONTHS.slice(from), ...MONTHS.slice(0, from)]
}

/** Of the months that something is in, those with no meeting for it, by the one that it waits for: two that wait for the same are one thing to say. */
export const waitingFor = (met: readonly Month[], months: readonly Month[]): { months: Month[]; until: Month }[] => {
  // What is in every month is at each meeting there is.
  if (met.length === 0 || months.length === MONTHS.length) return []
  const until = new Map<Month, Month[]>()
  for (const month of months) {
    if (met.includes(month)) continue
    const next = after(month).find((each) => met.includes(each))!
    until.set(next, [...(until.get(next) ?? []), month])
  }
  return [...until].map(([to, missed]) => ({ months: missed, until: to }))
}

/** The last month before this one with a meeting: when work that is done in it is sent to whoever does it. Nothing, where that is a year before, or nobody meets. */
export const meetingBefore = (met: readonly Month[], month: Month): Month | undefined =>
  after(month)
    .slice(0, -1)
    .findLast((each) => met.includes(each))

/*
 * What becomes of it.
 */

/** Whoever acts for them takes it in its month; or it comes up later, at the next meeting there is; or earlier, at the last before it. */
export const WAYS_OUT = ['taken', 'later', 'earlier'] as const
export type WayOut = (typeof WAYS_OUT)[number]

/** And of what somebody took for them, once they do meet in its month: they have it again, or it stays where it is. */
export const WAYS_BACK = ['back', 'kept'] as const
export type WayBack = (typeof WAYS_BACK)[number]

/** Something in some month that comes before a meeting, for what is asked of it. */
export interface Coming {
  often: string
  month: string | undefined
  /** What is done with it there. */
  done: string
  /** When whoever it comes before meets: not told, where that is in every month, or nobody says. */
  meets?: Meets
  /** What can be asked of it: anything, when left out. */
  ways?: readonly WayOut[]
  /** The bylaws set its month, which is not moved here: this one. */
  set?: Month
  /** The documents leave it to the members alone. */
  theirs?: boolean
  /** What others have of it now. */
  away?: readonly Away[]
}

/** A month without a meeting for something, or with one again, and what can become of it. */
export interface Unheld {
  /** "The members don't meet in January." */
  says: string
  /** The months that is said of. */
  months: Month[]
  /** Nothing, where there is nothing to pick: the bylaws set the month. */
  ways: { value: WayOut | WayBack; label: string; note?: string }[]
  /** They meet in those months again, and somebody else has it: it stays so until one is picked. */
  again?: true
}

/** And when it comes up instead, of what nobody takes in some months: at the next meeting there is, or at the last before. */
const instead = (met: readonly Month[], way: WayOut | undefined, some: readonly Month[]): Month[] => (way === 'earlier' ? inOrder(some.map((month) => meetingBefore(met, month)!)) : inOrder(waitingFor(met, some).map(({ until }) => until)))

/** Elections, and who is up for them, are the members' own. */
export const NEVER_TAKEN: readonly string[] = ['election', 'nominations'] satisfies AgendaKind[]

const months = (some: readonly Month[], word: 'and' | 'or' = 'and') => listInEnglish(inOrder(some).map(monthName), word)

/** The months in which others have it, and the members meet all the same. Those they don't meet in are nobody's to give back. */
const backIn = ({ away = [], meets }: Coming, all: readonly Month[]): { by: Away; months: Month[] }[] =>
  away.flatMap((by) => {
    const its = inOrder(by.months.filter((month) => all.includes(month) && meets?.months.includes(month)))
    return its.length > 0 ? [{ by, months: its }] : []
  })

/** Each of several with its months, as one goes on after another: "the board in February, and the executive committee in November". */
const each = (some: readonly { who: string; months: readonly Month[] }[]): string => listInEnglish(some.map(({ who, months: its }) => `${who} in ${months(its)}`), 'and')

/**
 * Where something is in a month without a meeting for it: that it is, and what
 * can become of it. Or where the members meet again in a month in which
 * another body has it for them. Nothing, where neither is so.
 */
export const unheldIn = (coming: Coming): Unheld | undefined => {
  const { often, month, done, meets, ways = WAYS_OUT, set, theirs = false } = coming
  if (!meets || !isApart(often) || !isMonth(month)) return undefined
  const all = monthsApart(often, month)
  const [waiting, back] = [waitingFor(meets.months, all), backIn(coming, all)]
  const { who, many, acting } = meets
  const again = back.length > 0 ? months(back.flatMap((one) => one.months)) : undefined
  if (waiting.length === 0) {
    if (!again) return undefined
    return {
      says: `${who} ${many ? 'meet' : 'meets'} in ${again} now.`,
      months: back.flatMap((one) => one.months),
      ways: [
        { value: 'back', label: `${who} ${many ? 'have' : 'has'} it again, in ${again}` },
        { value: 'kept', label: back.length === 1 ? `It stays with ${back[0].by.who}, in ${again}` : `It stays with ${each(back.map(({ by, months: its }) => ({ who: by.who, months: its })))}` },
      ],
      again: true,
    }
  }
  const missed = waiting.flatMap((some) => some.months)
  const dont = many ? 'don’t' : 'doesn’t'
  // The question above it says that the bylaws have it then.
  if (set === month) return { says: `${who} ${dont} meet in ${monthName(month)}. Meet then as well, or change what your bylaws say.`, months: missed, ways: [] }
  const { takers, nobody } = theirs || NEVER_TAKEN.includes(done) ? { takers: [], nobody: missed } : actingIn(acting, missed)
  const [another] = ways.filter((way) => way !== 'taken')
  // What none of them has a meeting for either comes up at another one of theirs.
  const canTake = takers.length > 0 && (nobody.length === 0 || another !== undefined)
  const taking = (): string => {
    const [{ by, months: its }, ...others] = takers
    const first = `${by.who} ${by.many ? 'take' : 'takes'} it`
    const all = others.length === 0 ? `${first}, in ${months(its)}` : `${first} in ${months(its)}, and ${each(others.map((one) => ({ who: lowerFirst(one.by.who), months: one.months })))}`
    return nobody.length === 0 ? all : `${all}. Nobody meets in ${months(nobody, 'or')}, so it comes up in ${months(instead(meets.months, another, nobody))}`
  }
  const label: Record<WayOut, () => string> = {
    taken: taking,
    later: () => `It waits, and comes up in ${months(instead(meets.months, 'later', missed))}`,
    earlier: () => `It comes up earlier, in ${months(instead(meets.months, 'earlier', missed))}`,
  }
  return {
    // One that is theirs again is so whichever is picked.
    says: `${who} ${dont} meet in ${months(missed, 'or')}.${again ? ` ${many ? 'They meet' : 'It meets'} in ${again} now, and ${many ? 'have' : 'has'} it then.` : ''}`,
    months: missed,
    ways: ways
      .filter((way) => way !== 'taken' || canTake)
      .map((value) => ({ value, label: label[value](), ...(value === 'taken' && done === 'motion' ? { note: takers.length > 1 ? 'They can only decide what your documents let them.' : 'It can only decide what your documents let it.' } : {}) })),
  }
}

/** That the bylaws have it in another month than the one picked, where they do: the question above it says in which. */
export const againstBylaws = ({ month, set }: Pick<Coming, 'month' | 'set'>): string | undefined =>
  set !== undefined && isMonth(month) && month !== set ? 'Your bylaws come first: pick the month that they have, or change what they say.' : undefined

/** Who has something in some of its months in place of those it is for. */
export interface Taken {
  body: Acting['body']
  months: Month[]
  /** Because they don't meet then. */
  because?: true
}

/** The months of something once that is settled, and those of them in which another body has it for the members. With nothing picked, it stays in the months it is in. */
export const settledIn = (coming: Coming, picked: string | undefined): { months: Month[]; taken?: Taken[] } | undefined => {
  const { often, month, meets, away = [] } = coming
  if (!isApart(often) || !isMonth(month)) return undefined
  const all = monthsApart(often, month)
  const unheld = unheldIn(coming)
  // Nobody says when they meet any more: whoever has it, has it.
  const back = meets ? backIn(coming, all) : away.map((by) => ({ by, months: inOrder(by.months.filter((one) => all.includes(one))) })).filter((one) => one.months.length > 0)
  if (!unheld || unheld.again) {
    if (back.length === 0 || picked === 'back') return { months: all }
    return { months: all, taken: back.map(({ by, months: its }) => ({ body: by.body, months: its, ...(by.because && picked !== 'kept' ? { because: true as const } : {}) })) }
  }
  if (!meets || unheld.ways.length === 0) return { months: all }
  // One that isn't there any more, as whoever would take it, is as the first of the others.
  const offered = unheld.ways.map(({ value }) => value)
  const way = offered.find((one) => one === picked) ?? (picked || offered.length === 1 ? offered[0] : undefined)
  if (way === undefined) return { months: all }
  const { takers, nobody } = way === 'taken' ? actingIn(meets.acting, unheld.months) : { takers: [], nobody: unheld.months }
  const other = way === 'taken' ? offered.find((one) => one !== 'taken') : way
  const held = all.filter((one) => !nobody.includes(one))
  return {
    months: inOrder([...held, ...instead(meets.months, other as WayOut, nobody)]),
    ...(takers.length > 0 ? { taken: takers.map(({ by, months: its }) => ({ body: by.body, months: its, because: true as const })) } : {}),
  }
}

/** What a question calls the body that a thing in a list is for. */
export const calledBy = (before: string | undefined, committee: string | undefined): string | undefined => (before === 'committee' ? (committee ? byName(committee) : undefined) : before)

/** A body's name, as a sentence about its meetings starts. */
const A_BODY = /\b(?:board|committee|council|team|force|group|body)\b/i
export const asSubject = (name: string, body: MeetingBody): Pick<Meets, 'who' | 'many'> => {
  const who = capitalize(name)
  return { who, many: body === 'membership' || (/s$/.test(who) && !A_BODY.test(who)) }
}
