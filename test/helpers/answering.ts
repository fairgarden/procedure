import { expect } from 'vitest'
import { check } from '../../lib/handbook/checks.ts'
import { decides, Handbook as HandbookSchema, type Handbook } from '../../lib/handbook/model.ts'
import { votesOutsideMeeting } from '../../lib/handbook/placement.ts'
import { readAnswers, type Answers, type Question } from '../../lib/handbook/questions.ts'

/** Answering questions the way a form does, and looking over what comes of it. */

export type Given = Record<string, unknown>

/** The usual answers, with some changed. Numbers are given as a form gives them: as text. */
export const answering = (questions: readonly Question[], changed: Given = {}): Answers =>
  readAnswers(questions, (id) => {
    if (Object.hasOwn(changed, id)) return changed[id]
    // A unit a number is answered in is not a question of its own: left out, it is the usual one.
    const question = questions.find((candidate) => candidate.id === id)
    return question?.kind === 'number' ? String(question.value) : question?.value
  })

/** What a group still has to say for itself: which committee looks after each chapter, and its time zone. */
export const ALLOWED_ADVICE = new Set(['chapter-unowned', 'organization-without-time-zone'])

/** It could be adopted as it is: nothing is missing, nothing is advised against, and every example gives the answer it expects. */
export const adoptable = async (handbook: Handbook, what: string, allowed: ReadonlySet<string> = ALLOWED_ADVICE): Promise<void> => {
  const parsed = HandbookSchema.safeParse(handbook)
  expect(parsed.success ? [] : parsed.error.issues, `${what} is a valid handbook`).toEqual([])
  // Kept, it says the same: words are kept without a space at either end.
  expect(parsed.data?.policies, `${what} as it is kept`).toEqual(handbook.policies)
  expect(parsed.data?.bylaws, `${what} as it is kept`).toEqual(handbook.bylaws)
  const { report } = await check(handbook)
  expect(report.problems.filter((problem) => problem.level === 'error' || !allowed.has(problem.code)), what).toEqual([])
  expect(report.compiler, what).toBeNull()
  expect(report.examples.filter(({ passed }) => !passed), what).toEqual([])
  expect(report.examples.length, what).toBe(Object.values(handbook.policies).filter(decides).reduce((sum, policy) => sum + policy.examples.length, 0))
  expect(report.passed, what).toBe(true)
  for (const policy of Object.values(handbook.policies)) {
    // Whether anybody may is what this one is for, and it is in the bylaws.
    if (!['meeting-from-elsewhere', 'voting-before-a-meeting'].includes(policy.id)) expect(votesOutsideMeeting(policy), `${what}: ${policy.id}`).toBe(false)
  }
}

/** Each way a question can be answered that matters: every option, the ends of every number, and so on. */
export const variations = (question: Question): unknown[] => {
  switch (question.kind) {
    case 'choice':
      return question.options.map(({ value }) => value)
    case 'several':
      return [[], ...question.options.map(({ value }) => [value]), question.options.map(({ value }) => value)]
    case 'number':
      return [String(question.min), String(question.max)]
    case 'time':
      return ['00:00', '12:00', '23:45', 'half past six']
    case 'text':
      return ['', 'Something else, in their own words: quotes ", colons: and all.']
    case 'rows':
      return [
        [],
        [Object.fromEntries(question.columns.map(({ id }, index) => [id, index === 0 ? 'Coordinator' : '']))],
        Array.from({ length: question.most }, (_, row) => Object.fromEntries(question.columns.map(({ id }) => [id, `Looks after ${id} ${row + 1}.`]))),
      ]
  }
}
