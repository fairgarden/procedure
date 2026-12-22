import { and, eq, sql } from 'drizzle-orm'
import { trimSlash } from './config.ts'
import { db, type Executor } from './db.ts'
import { draftId, handbookAt, inForce, latestAdoption, writeCommit, writeFiles } from './documents.ts'
import { DraftError, keepCompiled } from './drafts.ts'
import { agreedDigest, toSign, type Side } from './handbook/agreed.ts'
import { boundIn, isBinding, policiesBoundBy, signatoriesOf, type BindingPolicy } from './handbook/bindings.ts'
import { check } from './handbook/checks.ts'
import { dayOf } from './handbook/dates.ts'
import { canonical, filesOf } from './handbook/files.ts'
import type { Handbook, Id, Position, Signature, Signing } from './handbook/model.ts'
import { OFFICERS } from './groups.ts'
import { bodiesOf, positionsHeld } from './handbook/positions.ts'
import { goesToRepository, onlyThere } from './handbook/repository.ts'
import { byAffiliate, everyoneAssigned, standingOf, type Standing } from './people.ts'
import { confirmedOf } from './meeting.ts'
import { isKnown, proofFor, prove, type Claims, type Sent } from './proofs.ts'
import { adoptions, drafts } from './schema.ts'
import type { Site } from './site.ts'

/**
 * Signing what a binding policy authorizes.
 *
 * Whether to bind somebody was decided when the policy was adopted, and signing
 * it is not deciding it again. Whoever signs for the organization does, by name
 * or with its seal; the other side's signature comes from its own site (see
 * `countersigning.ts`), or is written down by an officer who has it on paper.
 * What is signed here or there can be checked by anybody, for good: see
 * `proofs.ts`.
 * With both, it is in effect; and when it changes, what they sign is the change
 * (see `handbook/agreed.ts`). Each makes the next version all the same, under
 * the name of whoever did it, so that what was in effect on any day is in the
 * one history there is, and every service that goes by the policy is told as it
 * is of any other version.
 */

export type { Side } from './handbook/agreed.ts'
/** What somebody puts to it: the day is this service's to say. */
export type SignedAs = Pick<Signature, 'name' | 'as' | 'seal'>

/** Whether somebody signs for the organization: they hold a position that does, or are an officer, where none does. With the position. */
export const signsFor = (handbook: Pick<Handbook, 'positions'>, { officer, positions }: Pick<Standing, 'officer' | 'positions'>): { position?: Position } | undefined => {
  const signatories = signatoriesOf(handbook)
  const position = signatories.find(({ id }) => positions.some((held) => held.id === id))
  return position ? { position } : signatories.length === 0 && officer ? {} : undefined
}

/** Whether anybody who has signed in here is one that signs: somebody who holds a position that does, or an officer, where none does. */
export const anybodySigns = async (tenant: string, handbook: Handbook): Promise<boolean> =>
  (await everyoneAssigned(tenant)).some((person) => signsFor(handbook, { officer: bodiesOf(handbook, [], person).includes(OFFICERS), positions: positionsHeld(handbook, person.roles) }) !== undefined)

interface Change {
  side: Side
  /** To each of them, as it is in force. Undefined takes out one that was written down by mistake. */
  signature: ((binding: BindingPolicy, documents: Handbook) => Promise<Signature>) | undefined
  by: string
  /** Sees that it may, with a policy as it is in force. */
  unless?: (binding: BindingPolicy, documents: Handbook) => void
}

/** The policy with one side's signature of what there is to sign now: all of it the first time, and then what changed. */
const withSignature = async (documents: Handbook, binding: BindingPolicy, { side, signature: put }: Change, asOf: Date): Promise<Signing[]> => {
  const { signings = [], to } = binding.binds
  if (!put) {
    // Only of the last time: what came after an earlier one goes by it.
    const last = signings.at(-1)
    // What somebody signed here, or on their own site, is not for an officer to take out.
    if (!last?.[side]?.paper) throw new DraftError('not_allowed')
    const rest: Signing = { ...last }
    delete rest[side]
    return [...signings.slice(0, -1), ...(rest.us || rest.them ? [rest] : [])]
  }
  const left = toSign(documents, binding)
  if (!left) throw new DraftError('nothing_changed')
  // One that is there already was put by somebody, and is not written over.
  if (left.signed[side]) throw new DraftError('changed_meanwhile')
  const signature = await put(binding, documents)
  const last = signings.at(-1)
  if (last && last !== left.since && last.digest === left.digest) return [...signings.slice(0, -1), { ...last, [side]: signature }]
  // One that only one side signed before it changed again comes to nothing.
  const whole = signings.filter((signing) => signing.us && signing.them)
  return [...whole, { asOf: asOf.toISOString(), digest: left.digest, to, policies: policiesBoundBy(documents, binding), ...(binding.terms?.length ? { terms: binding.terms } : {}), [side]: signature }]
}

/** Every one of them at once, as one version. */
const change = async (tenant: string, ids: readonly Id[], given: (documents: Handbook) => Change): Promise<{ inForce: boolean }> => {
  const database = await db()
  const latest = await latestAdoption(database, tenant)
  if (!latest || ids.length === 0) throw new DraftError('not_found')
  const documents = await handbookAt(database, tenant, latest.commit)
  const asked = given(documents)
  const before = new Map<Id, BindingPolicy>()
  for (const id of new Set(ids)) {
    const policy = Object.hasOwn(documents.policies, id) ? documents.policies[id] : undefined
    if (!policy || !isBinding(policy) || !policy.binds.signings) throw new DraftError('not_found')
    asked.unless?.(policy, documents)
    if (onlyThere(documents, { kind: 'policies', id })) throw new DraftError('in_repository')
    before.set(id, policy)
  }
  const signed = await Promise.all([...before].map(async ([id, policy]) => [id, { ...policy, binds: { ...policy.binds, signings: await withSignature(documents, policy, asked, latest.adoptedAt) } }] as const))
  documents.policies = { ...documents.policies, ...Object.fromEntries(signed) }
  const there = goesToRepository(documents)
  /** The other side's may be on its way there still: this one would be without it. */
  const noneUnderway = async (executor: Executor) => {
    const underway = await executor
      .select({ head: drafts.head })
      .from(drafts)
      .where(and(eq(drafts.tenant, tenant), eq(drafts.kind, 'signatures'), eq(drafts.state, 'approved')))
    for (const { head } of underway) {
      const { policies } = await handbookAt(executor, tenant, head)
      if ([...before].some(([id, policy]) => canonical(policies[id]) !== canonical(policy))) throw new DraftError('on_its_way')
    }
  }
  if (there) await noneUnderway(database)

  // Outside the transaction: compiling takes a moment, and holds nothing up.
  const checked = await check(documents)
  if (!checked.report.holds) throw new DraftError('checks_failed', checked.report)
  const bundle = await keepCompiled(tenant, checked)

  const { by, side, signature } = asked
  const [first] = before.values()
  const who = side === 'us' ? documents.organization.name : (boundIn(documents, first.binds.who)?.name ?? first.binds.who)
  // Most are titled by whom they bind: "Maple Street Garden: License Agreement".
  const what = before.size > 1 ? `${before.size} agreements` : first.title.replace(`${who}: `, '')
  const title = `${signature ? `Signed for ${who}` : `The signature for ${who} taken out`}: ${what}`.slice(0, 200)
  await database.transaction(async (tx) => {
    // The lock an adoption takes: whichever comes second finds that what is in force has moved.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`procedure:adopt:${tenant}`}, 0))`)
    if ((await latestAdoption(tx, tenant))?.commit !== latest.commit) throw new DraftError('changed_meanwhile')
    // Or somebody signed for the other side while this was compiled, sitting at the same table.
    if (there) await noneUnderway(tx)
    const commit = await writeCommit(tx, tenant, { tree: await writeFiles(tx, tenant, filesOf(documents)), parents: [latest.commit], author: by, message: title, bundle })
    const draft = draftId()
    await tx.insert(drafts).values({ tenant, id: draft, title, author: by, kind: 'signatures', head: commit.id, base: latest.commit, state: there ? 'approved' : 'adopted', ...(there ? { approvedBy: by } : {}) })
    if (!there) await tx.insert(adoptions).values({ tenant, number: latest.number + 1, commit: commit.id, draft, bundle, adoptedBy: by })
  })
  return { inForce: !there }
}

const today = ({ organization }: Handbook) => dayOf(organization, new Date())
const signed = ({ name, as, seal }: SignedAs, on: string): Signature => ({ on, ...(name ? { name } : {}), ...(as ? { as } : {}), ...(seal ? { seal } : {}) })
/** Where whoever a policy binds has a site. */
const siteOf = ({ affiliates }: Handbook, { binds: { who } }: BindingPolicy) => {
  const url = Object.values(affiliates).find(({ id }) => who === `affiliate:${id}`)?.url
  return url && trimSlash(url)
}
/** What somebody was shown is what is signed, and nothing that has been adopted since. */
const asShown = (digest: string) => (binding: BindingPolicy, documents: Handbook) => {
  if (agreedDigest(documents, binding) !== digest) throw new DraftError('changed_meanwhile')
}

/**
 * Sign for this organization, today, as whoever does that: each of these, by
 * its id, as it was `shown`. False in `inForce` where the repository has them,
 * which has the signatures once a pull request is merged.
 */
export const sign = async (site: Pick<Site, 'tenant' | 'url'>, shown: Readonly<Record<Id, string>>, by: string, as: SignedAs): Promise<{ inForce: boolean }> => {
  const [{ handbook }, standing] = await Promise.all([inForce(site.tenant), standingOf(site.tenant, by)])
  if (!signsFor(handbook, standing)) throw new DraftError('not_allowed')
  return change(site.tenant, Object.keys(shown), (documents) => ({
    side: 'us',
    by,
    unless: (binding, now) => asShown(shown[binding.id])(binding, now),
    signature: async (binding) => {
      const sent = await prove(site, { ...as, organization: documents.organization.name, policy: binding.id, digest: shown[binding.id], to: siteOf(documents, binding) })
      return { ...signed(as, today(documents)), proof: await proofFor(sent, documents, binding, 'us') }
    },
  }))
}

/**
 * Write down what either side signed on paper, or take that out again: an
 * officer has seen it, as they have how a vote went. Not for an affiliate that
 * has a site: it signs there, and nobody here says for it that it has.
 */
export const writeDown = async (tenant: string, id: Id, by: string, side: Side, signature: Omit<Signature, 'paper'> | undefined): Promise<{ inForce: boolean }> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  return change(tenant, [id], (documents) => ({
    side,
    signature: signature && (async () => ({ ...signed(signature, signature.on), paper: true })),
    by,
    unless: (binding) => {
      if (signature && side === 'them' && siteOf(documents, binding)) throw new DraftError('signs_there')
    },
  }))
}

/** An affiliate's own signature, as its site sent it: to what the policy, and all it binds it to, says now. */
export const countersign = (tenant: string, affiliate: Id, { sub, digest, ...as }: Pick<Claims, 'sub' | 'digest'> & SignedAs, sent: Sent): Promise<{ inForce: boolean }> =>
  change(tenant, [sub], (documents) => ({
    side: 'them',
    by: byAffiliate(affiliate),
    unless: (binding, now) => {
      if (binding.binds.who !== `affiliate:${affiliate}`) throw new DraftError('not_found')
      asShown(digest)(binding, now)
    },
    signature: async (binding) => {
      const confirmed = await confirmedOf(tenant, siteOf(documents, binding))
      if (!(await isKnown(sent, documents, binding, 'them', confirmed))) throw new DraftError('unknown_key')
      return { ...signed(as, today(documents)), proof: await proofFor(sent, documents, binding, 'them', confirmed) }
    },
  }))
