import {
  bindingSentence,
  bindingTitle,
  boundIn,
  boundTitles,
  factOfTerm,
  factsBound,
  policiesAt,
  termOfFact,
  withTermLines,
  type BindingPolicy,
} from '../handbook/bindings.ts'
import { placedIn } from '../handbook/english.ts'
import { Binds, idFrom, type BoundTo, type Chapter, type Fact, type Handbook, type Id, type Term } from '../handbook/model.ts'
import { GOVERNING } from '../handbook/placement.ts'
import { newPolicy, readFactValue } from './policy.ts'
import { optional, row, rows, text, type Fields, type Intent } from './fields.ts'

/** The form for a binding policy: whom it binds, to what, whether it takes signatures, and on what terms. */

/** Whom one can bind, and what to, as somebody picked it; undefined where the documents have no such thing. */
const whoIn = (handbook: Handbook, value: string): Binds['who'] | undefined => {
  const read = Binds.shape.who.safeParse(value)
  return read.success && boundIn(handbook, read.data) ? read.data : undefined
}
const toIn = (handbook: Handbook, value: string): BoundTo | undefined => {
  const read = Binds.shape.to.element.safeParse(value)
  if (!read.success) return undefined
  return read.data.startsWith('policies/') ? policiesAt(handbook, read.data) && read.data : boundTitles(handbook).has(read.data) ? read.data : undefined
}

/** Another binding policy, as somebody started it, in `chapter`. Undefined where whom it is for, or what it is to, is not said. */
export const startBinding = (handbook: Handbook, fields: Fields, chapter: () => Chapter): BindingPolicy | undefined => {
  const [who, to] = [whoIn(handbook, text(fields.who)), toIn(handbook, text(fields.to))]
  if (!who || !to) return undefined
  // Each licensee signs for itself: one that binds them all is in effect once it is adopted.
  const binds: Binds = { who, to: [to], ...(text(fields.signed) === 'yes' && who.startsWith('affiliate:') ? { signings: [] } : {}) }
  const title = bindingTitle(handbook, binds)
  const taken = [...Object.keys(handbook.policies), ...(handbook.repository ? Object.keys(handbook.repository.holds).flatMap((key) => (key.startsWith('policies/') ? [key.slice('policies/'.length)] : [])) : [])]
  // About what it binds them to, where that is something that is done: how the group governs itself is for its bylaws.
  const topic = (policiesAt(handbook, to) ?? []).map((id) => handbook.policies[id].topic).find((one) => !GOVERNING.has(one)) ?? 'other'
  const policy: BindingPolicy = { ...(newPolicy(idFrom(title, taken, 'binding'), title, 'statement', topic) as BindingPolicy), text: bindingSentence(handbook, binds), binds }
  handbook.policies[policy.id] = policy
  chapter().policies.push(policy.id)
  return policy
}

/**
 * The binding policy the form describes. What it settles is asked by what the
 * policies it binds somebody to have to know: each that is answered is a term,
 * with a line of its words, and one left empty, or cleared, is asked whenever they are.
 * Its title and its first sentence follow who is bound, and to what, for as
 * long as they are as this wrote them.
 */
export const readBinding = (handbook: Handbook, before: BindingPolicy, fields: Fields, { verb, path }: Intent): BindingPolicy => {
  const who = whoIn(handbook, text(fields.who)) ?? before.binds.who
  let to = [...new Set(rows(fields.to).flatMap((each) => toIn(handbook, text(each.at)) ?? []))]
  // What is gone from the documents stays until somebody takes it out: the checks say so.
  if (rows(fields.to).length === 0) to = before.binds.to
  if (verb === 'remove' && path[0] === 'to') to = to.filter((_, index) => index !== Number(path[1]))
  const wanted = verb === 'add' && path[0] === 'to' ? (toIn(handbook, text(row(fields.wanted)[path[1] === 'policy' ? 'policy' : 'document'])) ?? undefined) : undefined
  if (wanted && !to.includes(wanted)) to.push(wanted)

  // Who has signed it is not on this form: see `signedAsIn`.
  const binds: Binds = { who, to, ...(text(fields.signed) === 'yes' && who.startsWith('affiliate:') ? { signings: before.binds.signings ?? [] } : {}) }
  const after: BindingPolicy = { ...before, binds }

  const asked = (binding: BindingPolicy): Map<Id, Fact> => new Map(factsBound(handbook, binding).flatMap(({ facts }) => facts.map((fact) => [fact.id, fact] as const)))
  const [onForm, now] = [asked(before), asked(after)]
  // What is taken out is asked again: a yes or no has no other way to be left unanswered.
  const answers = { ...row(fields.terms), ...(verb === 'clear' && path[0] ? { [path[0]]: '' } : {}) }
  const [title, typed] = [text(fields.title), text(fields.text)]
  const written = bindingSentence(handbook, before.binds)
  const words = typed.startsWith(written) ? bindingSentence(handbook, binds) + typed.slice(written.length) : typed

  const settled = new Map<Id, Term>()
  for (const term of before.terms ?? []) {
    // What no policy asks for any more is only words, and stays for as long as they say it.
    if (!onForm.has(term.id) || (!now.has(term.id) && placedIn(words).has(term.id))) settled.set(term.id, term)
  }
  for (const [id, fact] of now) {
    const value = onForm.has(id) ? readFactValue(fact, answers[id]) : undefined
    const was = before.terms?.find((term) => term.id === id)
    // One settled as it was keeps the words it has.
    const term = value === undefined ? undefined : was && factOfTerm(was) === value && was.type === fact.type ? was : termOfFact(fact, value)
    if (term) settled.set(id, term)
  }
  const order = [...(before.terms ?? []).map(({ id }) => id), ...now.keys()]
  let terms = [...new Set(order)].flatMap((id) => settled.get(id) ?? [])
  const lines = withTermLines(words, before.terms ?? [], terms)
  // Taken out of the form, and still in a sentence somebody wrote: it is settled until that is taken out too.
  const still = (before.terms ?? []).filter(({ id }) => !settled.has(id) && placedIn(lines).has(id))
  terms = [...terms, ...still]
  const { terms: _terms, ...rest } = after
  return {
    ...rest,
    title: title === bindingTitle(handbook, before.binds) ? bindingTitle(handbook, binds) : title,
    text: lines,
    ...(terms.length > 0 ? { terms } : {}),
    ...(Object.hasOwn(fields, 'notes') ? { notes: optional(fields.notes) } : {}),
    ...(Object.hasOwn(fields, 'purpose') ? { purpose: optional(fields.purpose) } : {}),
  }
}
