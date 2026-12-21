import { readNumber } from '../forms/fields.ts'
import type { Handbook, Id, Said } from './model.ts'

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
}

interface Asked {
  id: Id
  /** "How often do you meet?" */
  label: string
  note?: string
  /** Only asked when another, a choice, is answered one of these ways. What it writes makes no use of it otherwise. */
  when?: { question: Id; is: readonly string[] }
  /** Answered well enough for most groups as it is, so it is out of the way until somebody wants it. */
  more?: true
  /** Asked since the group last answered the rest: it has the usual answer, which nobody here has given yet. */
  fresh?: true
}

/**
 * A question, with the answer most groups would give as its `value`: or, for a
 * group that has said what it does and grows nothing, its `elsewhere`. A
 * garden shares out plots, and a club its lockers.
 */
export type Question =
  | (Asked & { kind: 'choice'; options: readonly Option[]; value: string; elsewhere?: string })
  | (Asked & { kind: 'several'; options: readonly Option[]; value: readonly string[] })
  | (Asked & {
      kind: 'number'
      unit?: string
      /** An amount, in the organization's currency. */
      money?: true
      /** Can be answered with a part of one, as an hour and a half. An amount always can. */
      parts?: true
      min: number
      max: number
      value: number
      elsewhere?: number
      /** Where a group counts it its own way, as weeks or months: the units to pick between, and the usual one. In place of `unit`. Kept as `unitKey` says. */
      units?: { options: readonly Option[]; value: string }
    })
  /** One that is `needed` has no usual answer: there is nothing to write without it. */
  | (Asked & { kind: 'text'; lines?: number; optional?: boolean; needed?: true; /** It is the group's own name that is asked for. */ named?: true; example?: string; value: string; elsewhere?: string })
  /** A short list of things with the same few parts: officers, each with a title and what they do. */
  | (Asked & {
      kind: 'rows'
      /** One with `options` is picked from: the first, where none was. */
      columns: readonly { id: Id; label: string; options?: readonly Option[] }[]
      value: readonly Readonly<Record<string, string>>[]
      elsewhere?: readonly Readonly<Record<string, string>>[]
      most: number
    })

/** An answer to each question, by its id, checked against it: see `readAnswers`. */
export interface Answers {
  choice(id: Id): string
  several(id: Id): string[]
  number(id: Id): number
  /** The unit a number was answered in, of those it offers: its usual one where it was not said. */
  unit(id: Id): string
  text(id: Id): string
  rows(id: Id): Record<string, string>[]
}

type NumberQuestion = Extract<Question, { kind: 'number' }>

/** Where the unit a number was answered in is sent, and kept, beside it. */
export const unitKey = (id: Id): Id => `${id}-unit`

/** What was sent for a number, read as somebody types one; undefined where it is no number of the kind it asks. An amount can have cents. */
const numberIn = (question: NumberQuestion, sent: unknown): number | undefined =>
  typeof sent === 'string' ? readNumber(sent.slice(0, 40), { whole: wholeOnly(question) }) : undefined

/** Whether a number is answered only in whole ones: all but an amount, and one that says it takes parts. */
export const wholeOnly = ({ money, parts }: Pick<NumberQuestion, 'money' | 'parts'>): boolean => !money && !parts

/** What each question was answered, whatever was sent: one that does not fit is the one that was already picked. */
export const readAnswers = (questions: readonly Question[], given: (id: Id) => unknown): Answers => {
  const of = <K extends Question['kind']>(id: Id, kind: K) => {
    const question = questions.find((candidate): candidate is Extract<Question, { kind: K }> => candidate.id === id && candidate.kind === kind)
    if (!question) throw new Error(`There is no ${kind} question ${id}`)
    return question
  }
  const line = (value: unknown, most: number) => (typeof value === 'string' ? value.trim().slice(0, most) : '')
  return {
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
      const { optional, value, lines } = of(id, 'text')
      return line(given(id), lines ? 4000 : 200) || (optional ? '' : value)
    },
    rows(id) {
      const { columns, most } = of(id, 'rows')
      const rows = given(id)
      return (Array.isArray(rows) ? rows : [])
        .slice(0, most)
        .map((row: unknown) =>
          Object.fromEntries(
            columns.map(({ id, options }) => {
              const value = line((row as Record<string, unknown> | null)?.[id], 400)
              return [id, options ? (options.find((option) => option.value === value) ?? options[0]).value : value]
            })
          )
        )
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

/** The ones there is nothing to write without, and that were left empty. */
export const unanswered = (questions: readonly Question[], answers: Answers): Id[] =>
  questions.flatMap((question) => (question.kind === 'text' && question.needed && !answers.text(question.id) ? [question.id] : []))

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
 * Those asked since the group last answered: none of theirs is kept, and it is
 * asked with what they did answer, rather than hanging on an answer they did
 * not give.
 */
export const freshIn = (questions: readonly Question[], said: Said | undefined): Question[] =>
  said
    ? questions.filter(({ id, when }) => {
        if (Object.hasOwn(said, id)) return false
        if (!when) return true
        const answered = Object.hasOwn(said, when.question) ? said[when.question] : questions.find((question) => question.id === when.question)?.value
        return typeof answered === 'string' && when.is.includes(answered)
      })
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
      case 'rows':
        return { ...question, ...marked, value: answers.rows(question.id) }
    }
  })
}
