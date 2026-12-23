import { digestOf } from './files.ts'
import type { Handbook, Id, Policy, Readers } from './model.ts'
import { standardsIn } from './standards.ts'

/** The founding members, each by name: what it is asked by, and what it is usually called. */
const FOUNDERS = { standard: 'membership.fairgarden.org/policies/founding-members', usual: 'founding-members' }

/**
 * Who can read a policy once it is adopted. Everything here is for the people
 * of the organization, and two parts of it are for whoever comes by as well:
 * how somebody becomes a member and what they then may and must do, which
 * whoever is thinking of joining reads as the terms of membership, where
 * people join; and what is done with what is known about somebody, which they
 * read as the privacy policy, where they have their account. The rest, as how
 * money is spent, or who is let in when, may be nobody else's to know.
 *
 * Which part a policy is follows from the standard it fills, and somebody can
 * say otherwise (`readers`). What was agreed with one other organization, or
 * says who signed, is never for everybody. Where the documents are kept in a
 * public repository, all of them are read there besides, whatever this says.
 */

/** The service that shows each, by its package, and the standards it is about, as the service asks for them itself. */
const SHOWN = {
  terms: { service: 'fairgarden.members', about: (standard: string) => standard.startsWith('membership.fairgarden.org/policies/') },
  privacy: { service: 'fairgarden.id', about: (standard: string) => standard.startsWith('accounts.fairgarden.org/policies/') || standard === 'documents.fairgarden.org/policies/personal-information' || standard === 'documents.fairgarden.org/policies/membership-list' },
} as const

/** The service that shows what these readers read to whoever comes by. */
export const shownBy = (readers: Exclude<Readers, 'members'>): string => SHOWN[readers].service

/** Whether it says who the group started with. */
export const namesFounders = ({ id, standard }: Pick<Policy, 'id' | 'standard'>): boolean => (standard === undefined ? id === FOUNDERS.usual : standard === FOUNDERS.standard)

/**
 * Whether it is about one other organization, or says who signed it, or who
 * the group started with: what names somebody is not for everybody to read.
 */
export const namesSomebody = (policy: Policy): boolean =>
  policy.kind === 'statement' &&
  (namesFounders(policy) ||
    policy.agrees !== undefined ||
    (policy.binds !== undefined && (policy.binds.who.startsWith('affiliate:') || policy.binds.signings !== undefined)))

/** Who reads what fills this standard, where nobody has said otherwise. */
export const readersOfStandard = (standard: string | undefined): Readers =>
  standard === undefined || standard === FOUNDERS.standard ? 'members' : SHOWN.terms.about(standard) ? 'terms' : SHOWN.privacy.about(standard) ? 'privacy' : 'members'

const readersOf = (policy: Policy, standard: string | undefined): Readers => (namesSomebody(policy) ? 'members' : (policy.readers ?? readersOfStandard(standard)))

const standardsOf = (handbook: Pick<Handbook, 'policies'>): Map<Id, string> => new Map([...standardsIn(handbook)].map(([standard, { id }]) => [id, standard]))

/** Who can read each policy, once it is adopted. */
export const readersIn = (handbook: Pick<Handbook, 'policies'>): Map<Id, Readers> => {
  const standards = standardsOf(handbook)
  return new Map(Object.values(handbook.policies).map((policy) => [policy.id, readersOf(policy, standards.get(policy.id))]))
}

/** Changes `handbook`: who can read a policy, kept only where it is not who would anyway. */
export const setReaders = (handbook: Handbook, id: Id, readers: Readers): void => {
  const { readers: _before, ...policy } = handbook.policies[id]
  const usual = readersOfStandard(standardsOf(handbook).get(id))
  handbook.policies[id] = { ...policy, ...(readers === usual ? {} : { readers }) } as Policy
}

export interface ReadersChanged {
  /** What it adds or changes that anyone will be able to read. */
  open: { id: Id; readers: Exclude<Readers, 'members'> }[]
  /** What anyone can read now, and could not any more. */
  closed: Id[]
}

/** What adopting `after` in place of `before` does to who reads what. */
export const readersBetween = (before: Pick<Handbook, 'policies'>, after: Pick<Handbook, 'policies'>): ReadersChanged => {
  const [was, is] = [readersIn(before), readersIn(after)]
  const changed: ReadersChanged = { open: [], closed: [] }
  for (const [id, readers] of is) {
    const [old, now] = [Object.hasOwn(before.policies, id) ? before.policies[id] : undefined, after.policies[id]]
    if (readers === 'members') {
      if (old && was.get(id) !== 'members') changed.closed.push(id)
    } else if (!old || was.get(id) !== readers || digestOf(old) !== digestOf(now)) changed.open.push({ id, readers })
  }
  return changed
}
