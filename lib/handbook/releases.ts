import type { Basic } from './basics.ts'
import { digestOf } from './files.ts'
import { emptyHandbook, type Id } from './model.ts'
import { readAnswers, type Answers, type Question } from './questions.ts'
import type { Starter } from './starters.ts'

/**
 * Which release of a basic, or of an example, wrote something: a digest of
 * what it writes for each way of answering it, one answer at a time, in
 * documents with nothing else in them. What it writes for a group changes
 * with the group's answers and documents; this changes only with the basic or
 * example itself. So an improvement is told apart from a change of the
 * group's own, such as a board that was renamed, or another item answered
 * again that an example reads.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

type Given = Record<Id, unknown>

/** As a form sends it: numbers as text, and something written where nothing can be written without it. */
const usualOf = (question: Question): unknown => {
  if (question.kind === 'number') return String(question.value)
  if (question.kind === 'text' && question.needed) return question.example ?? 'Example'
  return question.value
}

/** Every other answer worth trying, besides the usual one. Words are only words, and are left as they are. */
const othersOf = (question: Question): unknown[] => {
  switch (question.kind) {
    case 'choice':
      return question.options.filter(({ value }) => value !== question.value).map(({ value }) => value)
    case 'several':
      return question.options.map(({ value }) => (question.value.includes(value) ? question.value.filter((each) => each !== value) : [...question.value, value]))
    case 'number':
      return [String(question.min), String(question.max)]
    case 'rows':
      return question.value.length > 0 ? [[]] : []
    case 'time':
      return ['09:00']
    default:
      return []
  }
}

/** The usual answers, with each question one is asked only after answered so that it is. */
const askingFor = (questions: readonly Question[], question: Question, usual: Given): Given => {
  const given = { ...usual }
  const seen = new Set<Id>()
  for (let at: Question | undefined = question; at?.when && !seen.has(at.id); ) {
    seen.add(at.id)
    const { question: before, is }: { question: Id; is: readonly string[] } = at.when
    if (!is.includes(String(given[before]))) given[before] = is[0]
    at = questions.find(({ id }) => id === before)
  }
  return given
}

/** What it writes for each way of answering, in one digest. Something it cannot write for an answer is part of what it is too. */
const over = (questions: readonly Question[], write: (answers: Answers) => unknown): string => {
  const usual: Given = Object.fromEntries(questions.map((question) => [question.id, usualOf(question)]))
  const ways = [usual, ...questions.flatMap((question) => othersOf(question).map((other) => ({ ...askingFor(questions, question, usual), [question.id]: other })))]
  return digestOf(
    ways.map((given) => {
      try {
        return write(readAnswers(questions, (id) => given[id])) ?? null
      } catch {
        return 'cannot'
      }
    })
  )
}

const known = new WeakMap<object, string>()
const remembered = (template: object, release: () => string): string => {
  const there = known.get(template)
  if (there !== undefined) return there
  const made = release()
  known.set(template, made)
  return made
}

export const releaseOfBasic = (basic: Basic): string => remembered(basic, () => over(basic.questions, (answers) => (basic.kinds ? basic.kinds.map((kind) => basic.build(answers, kind)) : basic.build(answers))))

export const releaseOfStarter = (starter: Starter): string =>
  remembered(starter, () => {
    const { questions = [], procedures, policies, bylaws } = starter
    return starter.fill ? over(questions, (answers) => starter.fill?.(answers, emptyHandbook('Example'))) : digestOf({ procedures, policies, bylaws: bylaws ?? null })
  })
