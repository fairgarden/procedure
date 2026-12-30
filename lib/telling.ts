import { and, eq } from 'drizzle-orm'
import type { Executor } from './db.ts'
import { writeTo } from './emails.ts'
import { agreedDigest, waitsFor } from './handbook/agreed.ts'
import type { Need } from './handbook/approval.ts'
import { bindingsIn, bindingsOnUs, isAgreeing, type BindingPolicy } from './handbook/bindings.ts'
import { canonical } from './handbook/files.ts'
import type { Handbook } from './handbook/model.ts'
import { onlyThere } from './handbook/repository.ts'
import { officersOf, whoSigns } from './people.ts'
import { drafts, type Draft } from './schema.ts'

/**
 * Who is sent an email as something comes to wait for them: what waits, and
 * for whom, is worked out where it comes about, and written down in the same
 * transaction. Nobody is told of what they did themselves.
 */

/** What somebody said of a version: a comment is no word for or against. */
interface Word {
  person: string
  commit: string
  verdict: 'approve' | 'changes' | 'comment'
}

const without = (whom: Iterable<string>, by: string | undefined) => [...whom].filter((sub) => sub !== by)

/** Whose approval of a draft counts, and who has not given it. */
const approversIn = (needs: readonly Need[]): Set<string> => new Set(needs.flatMap((need) => (need.kind === 'approvals' ? need.by.filter((sub) => !need.given.includes(sub)) : [])))

/**
 * Everybody whose approval a draft needs, as it goes in review. As it is
 * changed there, only those who had said something of the version `before`,
 * which counts no more, and those whose approval that one had not needed: the
 * others have the email about it already.
 */
export const tellApprovers = async (tx: Executor, { tenant, id }: Pick<Draft, 'tenant' | 'id'>, by: string, { needs, words, before }: { needs: readonly Need[]; words: readonly Word[]; before?: { commit: string; needs: readonly Need[] } }): Promise<void> => {
  const said = words.filter(({ verdict }) => verdict !== 'comment')
  const [spoke, asked] = [new Set(said.filter(({ commit }) => !before || commit === before.commit).map(({ person }) => person)), approversIn(before?.needs ?? [])]
  const whom = without(approversIn(needs), by).filter((sub) => !before || spoke.has(sub) || !asked.has(sub))
  await writeTo(tx, tenant, whom.filter((sub) => !spoke.has(sub)), { what: 'approval', draft: id })
  await writeTo(tx, tenant, whom.filter((sub) => spoke.has(sub)), { what: 'approval', draft: id, again: true })
}

/** Whoever wrote a draft, and its last version, that somebody asks for changes to it. */
export const tellWriters = (tx: Executor, { tenant, id, author }: Pick<Draft, 'tenant' | 'id' | 'author'>, by: string, version: { id: string; author: string }): Promise<void> =>
  writeTo(tx, tenant, without([author, version.author], by), { what: 'changes', draft: id, commit: version.id, by })

/** The officers, once a draft has everything it needs: once for each version, unless it came to lack something since. */
export const tellOfficers = async (tx: Executor, { tenant, id, head, readyTold }: Pick<Draft, 'tenant' | 'id' | 'head' | 'readyTold'>, { ready, current }: { ready: boolean; /** What is in force, which says who they are. */ current: Handbook }, by?: string): Promise<void> => {
  const isTold = readyTold !== null && readyTold === head
  if (!head || ready === isTold) return
  if (ready) await writeTo(tx, tenant, without((await officersOf(tenant, current, tx)).map(({ sub }) => sub), by), { what: 'ready', draft: id, commit: head })
  await tx.update(drafts).set({ readyTold: ready ? head : null }).where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
}

/** Those that wait for a side to sign them now, and did not, as they are, before. */
const newlyWaiting = (bindings: (handbook: Handbook) => BindingPolicy[], side: 'us' | 'them', before: Handbook, after: Handbook): BindingPolicy[] => {
  const waited = new Set(bindings(before).flatMap((binding) => (waitsFor(before, binding, side) ? [`${binding.id} ${agreedDigest(before, binding)}`] : [])))
  return bindings(after).filter((binding) => waitsFor(after, binding, side) && !waited.has(`${binding.id} ${agreedDigest(after, binding)}`))
}

/** Whoever signs for the organization, once what is adopted has something for them to sign: a policy of its own that binds somebody, or its members' word that it agrees to one of another's. */
export const tellSigners = async (tx: Executor, tenant: string, before: Handbook, after: Handbook, by?: string): Promise<void> => {
  const ours = newlyWaiting(bindingsIn, 'us', before, after).flatMap(({ id }) => (onlyThere(after, { kind: 'policies', id }) ? [] : [id]))
  const agreed = Object.values(after.policies).flatMap((policy) => {
    const was = Object.hasOwn(before.policies, policy.id) ? before.policies[policy.id] : undefined
    return isAgreeing(policy) && !(was && isAgreeing(was) && canonical(was.agrees) === canonical(policy.agrees)) ? [policy.id] : []
  })
  if (ours.length + agreed.length === 0) return
  await writeTo(tx, tenant, without((await whoSigns(tenant, after, tx)).map(({ sub }) => sub), by), { what: 'sign', ours, agreed })
}

/** The same people, once an organization that this one follows has adopted something that binds this one: its members are to agree to that first. */
export const tellBound = async (tx: Executor, tenant: string, parent: string, before: Handbook | undefined, after: Handbook, own: Handbook): Promise<void> => {
  const waiting = before ? newlyWaiting(bindingsOnUs, 'them', before, after) : bindingsOnUs(after).filter((binding) => waitsFor(after, binding, 'them'))
  if (waiting.length === 0) return
  await writeTo(tx, tenant, (await whoSigns(tenant, own, tx)).map(({ sub }) => sub), { what: 'bound', parent, policies: waiting.map(({ id }) => id) })
}
