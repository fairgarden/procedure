import { phrase } from '../basics/write.ts'
import type { ChoicePolicy, Id } from '../model.ts'
import type { Question } from '../questions.ts'
import { DUES_KEPT } from '../standards.ts'
import { answer } from './helpers.ts'

/**
 * Whose the record of who has paid their dues is, which Members goes by. It is
 * asked where a group says whether there are dues, and where it says how they
 * are collected, and written once: whichever came first.
 */

export const DUES_KEPT_BY: Id = 'who-keeps-the-record-of-dues'

export const WHO_KEEPS_IT: Extract<Question, { kind: 'text' }> = {
  id: 'kept-by',
  kind: 'text',
  who: true,
  some: true,
  saidBy: DUES_KEPT,
  held: ['Treasurer'],
  label: 'Who keeps the record of who has paid?',
  note: 'They see what everybody has paid, and each member sees their own. An officer always can as well.',
  value: 'the treasurer',
}

export const recordOfDues = (who: string): ChoicePolicy => ({
  id: DUES_KEPT_BY,
  title: 'Who keeps the record of dues',
  topic: 'records',
  kind: 'choice',
  purpose: 'What somebody has paid, or could not, is between them and whoever keeps the record.',
  notes: 'They see what everybody has paid, and each member sees their own. An officer can do it as well.',
  lead: 'The record of who has paid their dues is kept by',
  facts: [],
  outcomes: [{ id: 'whoever', label: phrase(who) }],
  cases: [],
  otherwise: 'whoever',
  examples: [answer('a-check-in-the-mail', 'A member’s check for the year comes in the mail', 'whoever', {})],
})
