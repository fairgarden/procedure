import type { AgendaLine, Id, Month, Schedule, Term } from '../model.ts'
import { SHARES, type ShareName } from '../basics/write.ts'

/**
 * What a policy settles, in the few shapes the templates use. Every one goes
 * in the policy's words under its own name, as `{notice}`, so there is one
 * place to change it: see `Term` in `model.ts`.
 */

export const days = (id: Id, label: string, value: number): Term => ({ id, label, type: 'number', value, unit: 'days' })
export const numberOf = (id: Id, label: string, value: number, unit?: string): Term => ({ id, label, type: 'number', value, ...(unit ? { unit } : {}) })
export const sum = (id: Id, label: string, value: number): Term => ({ id, label, type: 'money', value })
/** A time of day, on a 24-hour clock: "18:30", which reads "6:30 p.m.". */
export const timeOf = (id: Id, label: string, value: string): Term => ({ id, label, type: 'time', value })
/** The months something is in, all of them: "from March to October". */
export const monthsOf = (id: Id, label: string, value: Month[]): Term => ({ id, label, type: 'months', value })
export const words = (id: Id, label: string, value: string): Term => ({ id, label, type: 'text', value })
/** A yes or no, and what the policy says either way: nothing, where there is nothing to say. */
export const either = (id: Id, label: string, value: boolean, yes: string, no = ''): Term => ({ id, label, type: 'yes-no', value, yes, no })
/** One of several, each with the words for it. */
export const oneOf = <K extends string>(id: Id, label: string, value: K, choices: Record<K, string>): Term => ({
  id,
  label,
  type: 'choice',
  value,
  choices: Object.entries<string>(choices).map(([choice, said]) => ({ id: choice, label: said })),
})
/** How often something is done, and who sees that it is: a routine, see `routines.ts`; with what it brings before a meeting, where it does. */
export const routine = (id: Id, label: string, value: Schedule, by?: string, agenda?: AgendaLine[]): Term => ({ id, label, type: 'schedule', value, ...(by ? { by } : {}), ...(agenda?.length ? { agenda } : {}) })
export const listOf = (id: Id, label: string, value: { id: Id; label: string }[]): Term => ({ id, label, type: 'list', value })
/** "more than 50%", "at least two-thirds". */
export const shareOf = (id: Id, label: string, name: ShareName): Term => {
  const { numerator, denominator, compare } = SHARES[name]
  return { id, label, type: 'share', value: { numerator, denominator, atLeast: compare === 'at-least' } }
}
