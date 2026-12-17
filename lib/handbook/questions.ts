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
}

/** A question, with the answer most groups would give as its `value`. */
export type Question =
  | (Asked & { kind: 'choice'; options: readonly Option[]; value: string })
  | (Asked & { kind: 'several'; options: readonly Option[]; value: readonly string[] })
  | (Asked & { kind: 'number'; unit?: string; /** An amount, in the organization's currency. */ money?: true; min: number; max: number; value: number })
  /** One that is `needed` has no usual answer: there is nothing to write without it. */
  | (Asked & { kind: 'text'; lines?: number; optional?: boolean; needed?: true; example?: string; value: string })
  /** A short list of things with the same few parts: officers, each with a title and what they do. */
  | (Asked & { kind: 'rows'; columns: readonly { id: Id; label: string }[]; value: readonly Readonly<Record<string, string>>[]; most: number })

/** An answer to each question, by its id, checked against it: see `readAnswers`. */
export interface Answers {
  choice(id: Id): string
  several(id: Id): string[]
  number(id: Id): number
  text(id: Id): string
  rows(id: Id): Record<string, string>[]
}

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
    number(id) {
      const { min, max, value } = of(id, 'number')
      const typed = line(given(id), 12)
      const number = /^\d+$/.test(typed) ? Number(typed) : value
      return Math.min(max, Math.max(min, number))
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
          Object.fromEntries(columns.map((column) => [column.id, line((row as Record<string, unknown> | null)?.[column.id], 400)]))
        )
        // One with no first column is a blank line.
        .filter((row) => row[columns[0].id])
    },
  }
}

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
  // Numbers as text, the way a form has them.
  handbook.answers = { ...handbook.answers, [id]: Object.fromEntries(questions.map((question) => [question.id, sent(question, answers)])) }
}

/** What was answered for it before, where it was. */
export const saidFor = ({ answers }: Pick<Handbook, 'answers'>, id: Id): Said | undefined => (answers && Object.hasOwn(answers, id) ? answers[id] : undefined)

/** The questions, answered already as `said` has them: the rest, and any answer there no longer is, the usual way. */
export const answeredAs = (questions: readonly Question[], said: Said | undefined): Question[] => {
  if (!said) return [...questions]
  const usual = usualAnswers(questions)
  const given = readAnswers(questions, (id) => said[id])
  return questions.map((question): Question => {
    const answers = Object.hasOwn(said, question.id) ? given : usual
    switch (question.kind) {
      case 'choice':
        return { ...question, value: answers.choice(question.id) }
      case 'several':
        return { ...question, value: answers.several(question.id) }
      case 'number':
        return { ...question, value: answers.number(question.id) }
      case 'text':
        return { ...question, value: answers.text(question.id) }
      case 'rows':
        return { ...question, value: answers.rows(question.id) }
    }
  })
}
