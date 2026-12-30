import { withLines } from './line-ends.ts'
import { readNumber } from '../forms/fields.ts'
import type { Apart, Away, Meets, MeetsBy } from './coming-up.ts'
import type { AgendaKind, Handbook, Id, Month, Said } from './model.ts'
import type { TagColor, TagGround } from './tag-colors.ts'

/**
 * A few questions in plain words, each with a sensible answer already picked:
 * what the basics, the examples and a first draft are all written from. What
 * was answered is kept with the documents, so whoever asks again starts from
 * what their group said, and not from what most groups say.
 */

export interface Option {
  value: string
  label: string
  /** What choosing it means, where the label does not say. */
  note?: string
  /** What Robert's Rules of Order Newly Revised has, or goes by where a group's bylaws do not say: the answer already picked, and marked as that. */
  standard?: true
  /** The color it is, shown beside what it is called. */
  tint?: TagGround
  /** Only offered where another body has something for the members, who meet again in its month: see `WAYS_BACK`. */
  again?: true
  /** It names a body that there is none of here: offered only where it was picked while there was, and to be answered again. */
  gone?: true
}

interface Asked {
  id: Id
  /** "How often do you meet?" */
  label: string
  note?: string
  /** Only asked when another, of those there are to pick from, is answered one of these ways. What it writes makes no use of it otherwise. */
  when?: { question: Id; is: readonly string[] }
  /** Nor when another, a choice that is itself asked, is answered one of these ways, which leaves nothing to ask. */
  unless?: { question: Id; is: readonly string[] }
  /** Answered well enough for most groups as it is, so it is out of the way until somebody wants it. */
  more?: true
  /** Asked since the group last answered the rest: it has the usual answer, which nobody here has given yet. */
  fresh?: true
  /** Of no use to most: one that answered the rest before it was asked is not told that it is new, unless it is a part of another organization. See `forThem`. */
  quiet?: true
}

/** One of the parts that each thing in a list has. */
export interface Column {
  id: Id
  label: string
  /** Picked from these: the first, where none was. */
  options?: readonly Option[]
  /** Its options name bodies, by their ids: only those the organization has are offered. */
  bodies?: true
  /** Offers whoever there is, or only the committees. */
  who?: true | 'committees'
  /** Only asked where another part of the same thing is answered one of these ways. What it writes makes no use of it otherwise. */
  when?: { column: Id; is: readonly string[] }
  /** Only asked, and by name, of something in a month without a meeting for it, by what is picked beside it: see `unheldIn`. What it writes makes no use of it otherwise. */
  unheld?: true
}

/**
 * A question, with the answer most groups would give as its `value`: or, for a
 * group that has said what it does and grows nothing, its `elsewhere`. A
 * garden shares out plots, and a workshop its lockers.
 */
export type Question =
  | (Asked & {
      kind: 'choice'
      options: readonly Option[]
      value: string
      elsewhere?: string
      /** It is the month in which something comes before a meeting: whose, how often it does, what is done with it there, and when they meet, where that is not in every month. `set` is the month of an election that the bylaws have, and `theirs` a budget that is the members' alone to adopt. */
      comesUp?: { /** What an agenda calls it. */ title: string; before: 'membership' | 'acting'; often: Apart; done: AgendaKind; is?: 'budget' | 'election' | 'money' | 'dues' | 'insurance'; meets?: Meets; set?: Month; theirs?: true; /** What others have of it now. */ away?: readonly Away[] }
      /** What becomes of something in a month without a meeting for it: only asked where the one it is `of`, just before it, picks such a month, and by its name. See `unheldIn`. */
      unheld?: { of: Id }
    })
  | (Asked & {
      kind: 'several'
      options: readonly Option[]
      value: readonly string[]
      /** What this group has of its own besides, which none of these says, and which stays however it is answered: each in a few words. */
      besides?: readonly string[]
    })
  | (Asked & {
      kind: 'number'
      unit?: string
      /** An amount, in the organization's currency. */
      money?: true
      /** Can be answered with a part of one, as an hour and a half. An amount always can. */
      parts?: true
      /** It is one part of an amount: of how many there are, or of as many as there are options from one answer to another, round past the last; and of what the `whole` is, where the documents say, or the answer to `year` beside it does. What they come to is said beside it. */
      comesTo?: { parts: number | { from: Id; to: Id }; whole?: number; year?: Id }
      /** How many days before something is due it is said again, where it is due in as many as another of these says: at least one day after there is anything to say, whatever is answered. See `daysBefore`. */
      remindsOf?: Id
      min: number
      max: number
      value: number
      elsewhere?: number
      /** Where a group counts it its own way, as weeks or months: the units to pick between, and the usual one. In place of `unit`. Kept as `unitKey` says. */
      units?: { options: readonly Option[]; value: string }
    })
  /** One that is `needed` has no usual answer: there is nothing to write without it. */
  | (Asked & {
      kind: 'text'
      lines?: number
      optional?: boolean
      needed?: true
      /** Of this group: its documents answer it in words that cannot be read, so it is empty, and asked for, rather than given the usual answer. */
      unread?: true
      /** It is the group's own name that is asked for. */
      named?: true
      /** Somebody who does something here: whoever there is already is offered. See `who.ts`. */
      who?: true
      /** Only some of those who belong: everybody is not offered, since an app cannot leave it to all of them. */
      some?: true
      /** Whoever has this color, which is shown beside the question. */
      tint?: TagColor
      /** Those of who there is here to tick, and a box for anybody else: each posted under its name, and the answer is what they come to. None is ticked but what is answered already. */
      offers?: readonly string[]
      /** The standard of the policy that says it already, where the documents have one: whoever that names is the answer already picked. */
      saidBy?: string
      /** The positions it most often is, by title and likeliest first: where the group has positions, the first of these it has is the answer already picked, and an officer where it has none. */
      held?: readonly string[]
      /** The committees whose work it most often is, by name and likeliest first: the first the group has is the answer already picked. */
      suits?: readonly string[]
      /** It is that of the organization this one is a part of, or supports: said once, it is there for each question that asks for it. */
      theirs?: true
      /** How long an answer can be, where it goes in something shorter than most. Of one with `offers`, what is typed: whoever is ticked besides is written whole. */
      most?: number
      example?: string
      value: string
      elsewhere?: string
    })
  /** A time of day, on a 24-hour clock: "18:30". */
  | (Asked & { kind: 'time'; value: string })
  /** A short list of things with the same few parts: officers, each with a title and what they do. */
  | (Asked & {
      kind: 'rows'
      columns: readonly Column[]
      value: readonly Readonly<Record<string, string>>[]
      elsewhere?: readonly Readonly<Record<string, string>>[]
      most: number
      /** Whose meetings are not in every month, for a list of what comes before one. */
      meets?: MeetsBy
      /** What others have for the members now, of each, by what it is. */
      away?: Readonly<Record<string, readonly Away[]>>
    })

/** An answer to each question, by its id, checked against it: see `readAnswers`. */
export interface Answers {
  choice(id: Id): string
  several(id: Id): string[]
  number(id: Id): number
  /** The unit a number was answered in, of those it offers: its usual one where it was not said. */
  unit(id: Id): string
  text(id: Id): string
  /** On a 24-hour clock: "18:30". */
  time(id: Id): string
  rows(id: Id): Record<string, string>[]
  /** Whether it is as it was before, where only one of them is answered again: what was written from it stays as it is. Not there where all of them are. */
  isUntouched?(id: Id): boolean
}

/** Something in a list that there is no going on without: which question's, which of its things, and which part of that. */
export interface Lacking {
  question: Id
  row: number
  column: Id
  /** A committee that nobody named, or a body that is gone. */
  why: 'committee' | 'gone'
}

type NumberQuestion = Extract<Question, { kind: 'number' }>

/** As a time field sends one. Apart from `model.ts`, which no form in a browser loads. */
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/

/** Where the unit a number was answered in is sent, and kept, beside it. */
export const unitKey = (id: Id): Id => `${id}-unit`

/** What was sent for a number, read as somebody types one; undefined where it is no number of the kind it asks. An amount can have cents. */
const numberIn = (question: NumberQuestion, sent: unknown): number | undefined =>
  typeof sent === 'string' ? readNumber(sent.slice(0, 40), { whole: wholeOnly(question) }) : undefined

/** Whether a number is answered only in whole ones: all but an amount, and one that says it takes parts. */
export const wholeOnly = ({ money, parts }: Pick<NumberQuestion, 'money' | 'parts'>): boolean => !money && !parts

/** How many days before something is due somebody is reminded of it, where it is due in so many: never on the day there is first anything to do, so what is due in a day has no reminder. */
export const daysBefore = (asked: number, due: number): number => Math.max(0, Math.min(asked, due - 1))

/** A name where it is all of what the words say, or one of those they list: "the treasurer", of "the treasurer or the secretary". */
const listed = (name: string) => new RegExp(`(?<=^|,\\s*|\\b(?:and|or)\\s+)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|\\s*,|\\s+(?:and|or)\\s)`, 'i')

const list = (names: readonly string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(names)

/**
 * Those that were ticked, and whoever else was typed after them, as one
 * answer. What was typed is left as it is, since "and" can be a part of a
 * committee's name: where it lists some already, it ends the list.
 */
export const together = (sent: readonly unknown[]): string => {
  const some = sent.flatMap((each) => (typeof each === 'string' && each.trim() ? [each.trim()] : []))
  const typed = typeof sent.at(-1) === 'string' && String(sent.at(-1)).trim() ? some.pop()! : ''
  const ticked = [...new Set(some)].filter((name) => !listed(name).test(typed))
  return ticked.length > 0 && /,|\s(?:and|or)\s/i.test(typed) ? `${ticked.join(', ')}, ${typed}` : list([...ticked, ...(typed ? [typed] : [])])
}

/** The same the other way round: which of those there are to tick the words name, and whoever else. */
export const apart = (offers: readonly string[], words: string): { ticked: string[]; others: string } => {
  let rest = words
  // The longest first, since "the Committee for Plants" starts "the Committee for Plants and the Pond".
  const ticked = [...offers]
    .sort((one, other) => other.length - one.length)
    .filter((name) => {
      const without = rest.replace(listed(name), '\n')
      const there = without !== rest
      rest = without
      return there
    })
  if (ticked.length === 0) return { ticked, others: words }
  const others = rest.split('\n').map((each) => each.replace(/^(?:\s*,|\s*\b(?:and|or)\b)+\s*|\s*(?:,\s*|\b(?:and|or)\s*)+$/gi, '').trim())
  return { ticked, others: list(others.filter(Boolean)) }
}

/** The most that the words of any answer can have. */
const MOST_WORDS = 4000

/** Whether a part of a thing in a list is asked, by how its others are answered. */
export const isColumnAsked = (columns: readonly Column[], { when }: Pick<Column, 'when'>, answered: (id: Id) => string | undefined): boolean => {
  if (!when) return true
  const other = columns.find(({ id }) => id === when.column)
  return other !== undefined && when.is.includes(answered(other.id) ?? '') && isColumnAsked(columns, other, answered)
}

/** What each question was answered, whatever was sent: one that does not fit is the one that was already picked. `changed` is the only one that is answered otherwise than before, where that is so. */
export const readAnswers = (questions: readonly Question[], given: (id: Id) => unknown, changed?: { only: Id | undefined }): Answers => {
  const of = <K extends Question['kind']>(id: Id, kind: K) => {
    const question = questions.find((candidate): candidate is Extract<Question, { kind: K }> => candidate.id === id && candidate.kind === kind)
    if (!question) throw new Error(`There is no ${kind} question ${id}`)
    return question
  }
  const line = (value: unknown, most: number) => (typeof value === 'string' ? withLines(value).trim().slice(0, most) : '')
  return {
    ...(changed ? { isUntouched: (id: Id) => id !== changed.only } : {}),
    choice(id) {
      const { options, value } = of(id, 'choice')
      return options.find((option) => option.value === given(id))?.value ?? value
    },
    several(id) {
      const { options } = of(id, 'several')
      const picked = [given(id)].flat()
      return options.filter((option) => picked.includes(option.value)).map((option) => option.value)
    },
    unit(id) {
      const { units } = of(id, 'number')
      const sent = given(unitKey(id))
      return units?.options.some(({ value }) => value === sent) ? (sent as string) : (units?.value ?? '')
    },
    number(id) {
      const question = of(id, 'number')
      // A form that sent one it cannot use is refused first, by `unreadable`: what is kept may be from before.
      return Math.min(question.max, Math.max(question.min, numberIn(question, given(id)) ?? question.value))
    },
    text(id) {
      const { optional, value, lines, offers, most = lines ? MOST_WORDS : 200 } = of(id, 'text')
      const sent = given(id)
      // Those that were ticked are never cut short, which would make somebody else of the last. A form that sent more than there is room for is refused first, by `tooLong`.
      return (offers ? line(Array.isArray(sent) ? together(sent) : sent, MOST_WORDS) : line(sent, most)) || (optional ? '' : value)
    },
    time(id) {
      const { value } = of(id, 'time')
      const sent = given(id)
      return typeof sent === 'string' && TIME.test(sent.trim()) ? sent.trim() : value
    },
    rows(id) {
      const { columns, most } = of(id, 'rows')
      const rows = given(id)
      return (Array.isArray(rows) ? rows : [])
        .slice(0, most)
        .map((sent: unknown) => {
          const row = Object.fromEntries(
            columns.map(({ id, options }) => {
              const value = line((sent as Record<string, unknown> | null)?.[id], 400)
              return [id, options ? (options.find((option) => option.value === value) ?? options[0]).value : value]
            })
          )
          // What was not asked of it is not answered, whatever was sent.
          return Object.fromEntries(columns.map((column) => [column.id, isColumnAsked(columns, column, (id) => row[id]) ? row[column.id] : (column.options?.[0].value ?? '')]))
        })
        // One with no first column is a blank line.
        .filter((row) => row[columns[0].id])
    },
  }
}

/**
 * The numbers that were sent and cannot be used as they are: no number, a part
 * of one where it takes whole ones, or past what it takes. Anything sent is
 * either used or refused, and never quietly made into something else. One
 * that was not sent at all, as one that hangs on another's answer, is answered
 * the usual way.
 */
export const unreadable = (questions: readonly Question[], given: (id: Id) => unknown): NumberQuestion[] =>
  questions.flatMap((question) => {
    if (question.kind !== 'number') return []
    const sent = given(question.id)
    if (sent === undefined) return []
    const number = numberIn(question, sent)
    return number !== undefined && number >= question.min && number <= question.max ? [] : [question]
  })

/** An answer that names more than there is room for: how much there is, for what was `typed` or for all of it. */
export interface TooLong {
  label: string
  most: number
  typed: boolean
}

/** Those that whoever was ticked and typed is too long for. */
export const tooLong = (questions: readonly Question[], given: (id: Id) => unknown): TooLong[] =>
  questions.flatMap((question): TooLong[] => {
    if (question.kind !== 'text' || !question.offers) return []
    const { label, most = MOST_WORDS } = question
    const sent = [given(question.id)].flat()
    const typed = sent.at(-1)
    if (typeof typed === 'string' && typed.trim().length > most) return [{ label, most, typed: true }]
    return together(sent).length > MOST_WORDS ? [{ label, most: MOST_WORDS, typed: false }] : []
  })

/** Whether a question is asked, of somebody who has answered the others so: one that hangs on another's answer is only where that one is asked as well. */
export const isAsked = (questions: readonly Question[], { when, unless }: Pick<Question, 'when' | 'unless'>, answered: (question: Question) => unknown): boolean => {
  const answers = ({ question, is }: NonNullable<Question['when']>): boolean => {
    const other = questions.find(({ id }) => id === question)
    if (!other) return false
    const said = answered(other)
    return [said].flat().some((one) => typeof one === 'string' && is.includes(one)) && isAsked(questions, other, answered)
  }
  return (!when || answers(when)) && !(unless && answers(unless))
}

/** The ones there is nothing to write without, or nothing to go by, and that were asked and left empty. */
export const unanswered = (questions: readonly Question[], answers: Answers): Id[] =>
  questions.flatMap((question) =>
    question.kind === 'text' && (question.needed || question.unread) && !answers.text(question.id) && isAsked(questions, question, (other) => (other.kind === 'choice' || other.kind === 'several' ? answers[other.kind](other.id) : undefined)) ? [question.id] : []
  )

/** How many parts an amount is one of, for how the questions it hangs on are answered: from April to October is seven, and from November to February four. */
export const partsOf = (questions: readonly Question[], { parts }: { parts: number | { from: Id; to: Id } }, answered: (id: Id) => string | undefined): number => {
  if (typeof parts === 'number') return parts
  const at = (id: Id): number => {
    const question = questions.find((candidate) => candidate.id === id)
    return question?.kind === 'choice' ? question.options.findIndex(({ value }) => value === (answered(id) ?? question.value)) : -1
  }
  const from = questions.find(({ id }) => id === parts.from)
  const [first, last, all] = [at(parts.from), at(parts.to), from?.kind === 'choice' ? from.options.length : 0]
  return first < 0 || last < 0 ? 0 : ((last - first + all) % all) + 1
}

/** Every question as it is already answered. */
export const usualAnswers = (questions: readonly Question[]): Answers =>
  readAnswers(questions, (id) => {
    const question = questions.find((candidate) => candidate.id === id)
    return question?.kind === 'number' ? String(question.value) : question?.value
  })

/*
 * Remembering what was answered.
 */

const sent = ({ id, kind }: Question, answers: Answers): Said[string] => {
  switch (kind) {
    case 'number':
      return String(answers.number(id))
    case 'rows':
      return answers.rows(id)
    default:
      return answers[kind](id)
  }
}

/** Keep what was answered for `id`, an item of the checklist or an example. */
export const remember = (handbook: Handbook, id: Id, questions: readonly Question[], answers: Answers): void => {
  // Numbers as text, the way a form has them; and the unit each was answered in, where it could be another.
  handbook.answers = {
    ...handbook.answers,
    [id]: Object.fromEntries(questions.flatMap((question) => [[question.id, sent(question, answers)], ...(question.kind === 'number' && question.units ? [[unitKey(question.id), answers.unit(question.id)]] : [])])),
  }
}

/** What was answered for it before, where it was. */
export const saidFor = ({ answers }: Pick<Handbook, 'answers'>, id: Id): Said | undefined => (answers && Object.hasOwn(answers, id) ? answers[id] : undefined)

/**
 * The same, by the name the documents have now, where what was written from it
 * was given another by hand. A longer one that the organization is registered
 * by is said there still, whatever it is called for short.
 */
export const saidNow = (handbook: Pick<Handbook, 'answers' | 'organization' | 'policies'>, id: Id, questions: readonly Question[]): Said | undefined => {
  const said = saidFor(handbook, id)
  const { name } = handbook.organization
  const named = questions.find((question) => question.kind === 'text' && question.named)
  const was = said && named && Object.hasOwn(said, named.id) ? said[named.id] : undefined
  if (!said || !named || typeof was !== 'string' || !was || !Object.hasOwn(handbook.policies, id)) return said
  const rule = handbook.policies[id]
  const term = rule.terms?.find((each) => each.id === named.id)
  // As the rule has it, which ends no name with a full stop; or, where it was written without a term for it, the longer of the two that it has.
  const words = JSON.stringify(rule)
  const [longest = name] = [was, name].filter((each) => each && words.includes(JSON.stringify(each).slice(1, -1))).sort((one, other) => other.length - one.length)
  const says = term?.type === 'text' && words.includes(`{${named.id}}`) ? term.value : longest
  return says && says !== was.replace(/\.$/, '') ? { ...said, [named.id]: says } : said
}

/** The questions, with those about another organization brought up like any other where the group has one: a parent. */
export const forThem = ({ origins }: Pick<Handbook, 'origins'>, questions: readonly Question[]): readonly Question[] =>
  Object.keys(origins).length === 0 ? questions : questions.map((question) => (question.quiet ? { ...question, quiet: undefined } : question))

/** Whether an answer is kept for it. An empty one, to what is picked and not typed, is of words that could not be read. */
const isSaid = ({ id, kind }: Question, said: Said): boolean => Object.hasOwn(said, id) && !(said[id] === '' && (kind === 'choice' || kind === 'time'))

/**
 * Those asked since the group last answered: none of theirs is kept, and it is
 * asked with what they did answer, rather than hanging on an answer they did
 * not give.
 */
export const freshIn = (questions: readonly Question[], said: Said | undefined): Question[] =>
  said
    ? questions.filter((question) => !question.quiet && !isSaid(question, said) && isAsked(questions, question, (other) => (isSaid(other, said) ? said[other.id] : other.value)))
    : []

/** The questions, answered already as `said` has them: the rest, and any answer there no longer is, the usual way, and marked as new. */
export const answeredAs = (questions: readonly Question[], said: Said | undefined): Question[] => {
  if (!said) return [...questions]
  const usual = usualAnswers(questions)
  const given = readAnswers(questions, (id) => said[id])
  const fresh = new Set(freshIn(questions, said).map(({ id }) => id))
  return questions.map((question): Question => {
    const answers = Object.hasOwn(said, question.id) ? given : usual
    const marked = fresh.has(question.id) ? { fresh: true as const } : {}
    switch (question.kind) {
      case 'choice':
        return { ...question, ...marked, value: answers.choice(question.id) }
      case 'several':
        return { ...question, ...marked, value: answers.several(question.id) }
      case 'number':
        return { ...question, ...marked, value: answers.number(question.id), ...(question.units ? { units: { ...question.units, value: answers.unit(question.id) } } : {}) }
      case 'text':
        return { ...question, ...marked, value: answers.text(question.id) }
      case 'time':
        return { ...question, ...marked, value: answers.time(question.id) }
      case 'rows':
        return { ...question, ...marked, value: answers.rows(question.id) }
    }
  })
}
