import { bindingsIn } from '../handbook/bindings.ts'
import { headingTitles } from '../handbook/headings.ts'
import { asServiceUrl, idFrom, isServiceUrl, type Affiliate, type Affiliation, type Handbook, type Id } from '../handbook/model.ts'
import { isFixed } from '../handbook/repository.ts'
import { list, number, optional, row, rows, text, type Fields, type FieldValue, type Intent } from './fields.ts'
import { removePolicy } from './outline.ts'

/** The form for the organizations affiliated with this one, and what makes them so. */

/** What was typed is no address of a service: nothing is changed, rather than an affiliate told nowhere. */
export class AddressError extends Error {}

/** As somebody types one: `maple.example/procedure/`. */
const addressIn = (value: FieldValue | undefined): string | undefined => {
  const typed = optional(value)
  if (!typed) return undefined
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`
  if (!isServiceUrl(url)) throw new AddressError(typed)
  return asServiceUrl(url)
}

/** Changes `handbook`: what an organization can be to this one, those that are, and how long they have to go by a change. */
export const readAffiliates = (handbook: Handbook, fields: Fields, { verb, path }: Intent): void => {
  // Those the repository has are not on the form, and stay as they are.
  const changeable = (kind: 'affiliations' | 'affiliates') => Object.keys(handbook[kind]).filter((id) => !isFixed(handbook, { kind, id }))
  const headings = headingTitles(handbook)
  const kinds = new Set(changeable('affiliations'))
  for (const said of rows(fields.affiliations)) {
    const id = text(said.id)
    if (!kinds.has(id)) continue
    const setIn = optional(said.setIn)
    const { setIn: _was, ...rest } = handbook.affiliations[id]
    handbook.affiliations[id] = { ...rest, name: text(said.name), ...(setIn && headings.has(setIn) ? { setIn: setIn as Affiliation['setIn'] } : {}) }
  }
  const ours = new Set(changeable('affiliates'))
  for (const said of rows(fields.affiliates)) {
    const id = text(said.id)
    if (!ours.has(id)) continue
    const url = addressIn(said.url)
    const { url: _was, ...rest } = handbook.affiliates[id]
    handbook.affiliates[id] = { ...rest, name: text(said.name), affiliations: list(said.affiliations).filter((one) => Object.hasOwn(handbook.affiliations, one)), ...(url ? { url } : {}) }
  }

  // Not on the form where nobody is affiliated yet, or it is not to be changed here: as it was.
  if (Object.hasOwn(row(fields.changes), 'affiliatesWithin')) {
    const { affiliatesWithin: _before, ...changes } = handbook.pnp.changes
    const within = number(row(fields.changes).affiliatesWithin)
    handbook.pnp.changes = within === undefined ? changes : { ...changes, affiliatesWithin: Math.min(730, Math.max(1, Math.round(within))) }
  }

  const [kind, index] = [path[0], Number(path[1])]
  if (verb === 'remove' && (kind === 'affiliations' || kind === 'affiliates')) {
    const gone: Id | undefined = changeable(kind)[index]
    if (!gone) return
    delete handbook[kind][gone]
    // Nor is anybody bound who is not there.
    const who = `${kind === 'affiliations' ? 'affiliation' : 'affiliate'}:${gone}`
    for (const { id, binds } of bindingsIn(handbook)) if (binds.who === who && !isFixed(handbook, { kind: 'policies', id })) removePolicy(handbook, id)
    // Nobody is any longer what there is no longer to be.
    if (kind === 'affiliations') for (const id of ours) handbook.affiliates[id].affiliations = handbook.affiliates[id].affiliations.filter((one) => one !== gone)
  }
  if (verb !== 'add') return
  const wanted = row(fields.wanted)
  const [affiliation, affiliate] = [text(wanted.affiliation), text(wanted.affiliate)]
  if (kind === 'affiliations' && affiliation) {
    const first = Object.keys(handbook.affiliations).length === 0
    const id = idFrom(affiliation, Object.keys(handbook.affiliations), 'affiliation')
    handbook.affiliations[id] = { id, name: affiliation }
    // The only thing there is to be is what each of them is, until somebody says another.
    if (first) for (const one of ours) handbook.affiliates[one].affiliations = [id]
  }
  if (kind === 'affiliates' && affiliate) {
    const id = idFrom(affiliate, Object.keys(handbook.affiliates), 'affiliate')
    // Where there is one thing to be, it is that.
    const all = Object.keys(handbook.affiliations)
    handbook.affiliates[id] = { id, name: affiliate, affiliations: all.length === 1 ? all : [] } satisfies Affiliate
  }
}
