import { addCommittee } from '../../lib/forms/outline.ts'
import { buildBasic } from '../../lib/handbook/basics.ts'
import { BASICS } from '../../lib/handbook/basics/index.ts'
import { formFor, questionsIn } from '../../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../../lib/handbook/first.ts'
import { emptyHandbook, MONTHS, type Handbook, type Id, type Month, type StatementPolicy, type Term } from '../../lib/handbook/model.ts'
import type { Question } from '../../lib/handbook/questions.ts'
import { standardsIn } from '../../lib/handbook/standards.ts'
import { STARTERS } from '../../lib/handbook/starters.ts'
import { answering, type Given } from './answering.ts'
import { dice } from './years.ts'

/** Organizations with a year of their own, and what can be changed around it once it is written. */

export const YEAR = 'what-the-year-brings'
export const ROUND = 'what-comes-round'

const starter = (id: Id) => STARTERS.find((each) => each.id === id)!

/** What an example asks of these documents, as its page does. */
export const asks = (handbook: Handbook, id: Id = YEAR): Question[] => questionsIn(handbook, formFor(starter(id))!)
/** And answers it: the rest as it stands. */
export const answer = (handbook: Handbook, given: Given = {}, id: Id = YEAR): Handbook => {
  formFor(starter(id))!.build(handbook, answering(asks(handbook, id), given))
  return handbook
}
/** The same of a part of the bylaws. */
export const basic = (handbook: Handbook, id: Id, given: Given = {}): Handbook => {
  const part = BASICS.find((each) => each.id === id)!
  buildBasic(handbook, part, answering(part.questions, given))
  return handbook
}

/** A group with a Repairs Committee, that meets from March to October. */
export const group = (given: Given = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Street Tenants', purpose: 'To look after our building', year: 'some', 'first-month': 'march', 'last-month': 'october', ...given }))
  addCommittee(handbook, 'Repairs Committee')
  return handbook
}

/** What a policy settles, by the standard it fills: one that says so is written where there is none. */
export const settle = (handbook: Handbook, standard: string, terms: readonly Term[]): Handbook => {
  const policy = standardsIn(handbook).get(standard)
  if (policy) policy.terms = [...(policy.terms ?? []).filter(({ id }) => !terms.some((term) => term.id === id)), ...terms]
  else {
    const id = standard.split('/').at(-1)!
    handbook.policies[id] = { id, title: 'Our own rule', topic: 'money', kind: 'statement', purpose: 'So everybody knows.', text: terms.map((term) => `{${term.id}}`).join(' '), standard, terms: [...terms] } satisfies StatementPolicy
    handbook.pnp.chapters.push({ id: `of-${id}`, title: 'Of its own', procedures: [], policies: [id], adoptedBy: 'membership' })
  }
  return handbook
}

const FISCAL = 'finances.fairgarden.org/policies/fiscal-year'
const MONTHLY = 'meetings.fairgarden.org/policies/officer-elections'
const month = (id: Id, value: Month): Term => ({ id, label: 'The month', type: 'choice', value, choices: MONTHS.map((each) => ({ id: each, label: each })) })

/** The month that the bylaws have the election in, as somebody changes them by hand. */
export const electIn = (handbook: Handbook, value: Month): Handbook => settle(handbook, MONTHLY, [{ ...standardsIn(handbook).get(MONTHLY)!.terms!.find(({ id }) => id === 'month')!, value } as Term])
/** When its books begin. */
export const booksFrom = (handbook: Handbook, value: Month): Handbook => settle(handbook, FISCAL, [month('starts-in', value), { id: 'starts-on', label: 'The day', type: 'number', value: 1 }])

/** What is made up, by how it is thrown. */
export interface MadeUp {
  handbook: Handbook
  /** One of these, as the dice have it. */
  one: <T>(of: readonly T[]) => T
}

/**
 * One at random: who votes and who leads, when each of them meets, when the
 * election is, and a year with something in any month. Each question of the
 * year is answered with anything that it offers.
 */
export const madeUp = (seed: number): MadeUp => {
  const throws = dice(seed)
  const one = <T>(of: readonly T[]): T => of[Math.floor(throws() * of.length)]
  const season = (): Given => (throws() < 0.25 ? { year: 'all' } : { year: 'some', 'first-month': one(MONTHS), 'last-month': one(MONTHS) })
  const votes = one(['members', 'members', 'elect', 'board'])
  const handbook = group({ votes, month: one(MONTHS), ...season() })
  if (votes === 'members' && throws() < 0.4) basic(handbook, 'leading', { leads: 'both' })
  if (throws() < 0.5) meetInSome(handbook, one)
  if (throws() < 0.5) handbook.committees['repairs-committee'].meets = { often: 'monthly', week: 'first', day: 'friday', months: MONTHS.filter(() => throws() < 0.5) }
  if (handbook.committees['repairs-committee'].meets?.months?.length === 0) delete handbook.committees['repairs-committee'].meets
  answerAnyhow(handbook, one)
  return { handbook, one }
}

/** The board, or the executive committee, meets in some months only: as its own rule has it. */
export const meetInSome = ({ policies }: Handbook, one: MadeUp['one']): void => {
  for (const policy of Object.values(policies)) {
    if (!policy.standard || !/\/(when-the-board-meets|board-meetings|executive-meetings)$/.test(policy.standard)) continue
    const from = MONTHS.indexOf(one(MONTHS))
    const months = MONTHS.filter((_, index) => (index - from + 12) % 12 < one([3, 6, 9]))
    policy.terms = [...(policy.terms ?? []).filter(({ id }) => id !== 'months'), { id: 'months', label: 'The months', type: 'months', value: months } as Term]
  }
}

/** Each question of its year, with anything that it offers: a row of its own as well. */
export const answerAnyhow = (handbook: Handbook, one: MadeUp['one']): Handbook => {
  const picked: Given = {}
  for (const question of asks(handbook)) {
    if (question.kind === 'choice' && question.options.length > 0) picked[question.id] = one(question.options).value
    if (question.kind === 'rows') {
      const before = question.columns.find(({ id }) => id === 'before')!.options!
      const value = one(before).value
      picked[question.id] = [{ what: 'The state of the roof', often: one(['quarter', 'half-year', 'year']), month: one(MONTHS), before: value, committee: value === 'committee' ? 'Repairs Committee' : '', done: one(['report', 'discussion', 'motion']), then: one(['', 'taken', 'later', 'earlier']) }]
    }
  }
  return answer(handbook, picked)
}
