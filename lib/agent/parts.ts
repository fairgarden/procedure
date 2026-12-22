import { z } from 'zod'
import { isBinding } from '../handbook/bindings.ts'
import type { Handbook, Id } from '../handbook/model.ts'
import { Affiliate, Affiliation, Article, BylawsChanges, Chapter, Checklist, Committee, Id as IdSchema, Inconsistency, MAX_ID, Organization, Policy, Position, Procedure, ProceduresChanges } from '../handbook/model.ts'

/**
 * The documents as somebody's AI agent is given them, and gives them back: the
 * files they are kept as (`files.ts`), with each article and each chapter in
 * one of its own. An agent gives back whole files, so the smaller they are the
 * less of what nobody asked about goes through it.
 *
 * Not among them: where the documents came from, and what was answered to write
 * them. Neither is an agent's to change.
 */

export type Parts = Record<string, unknown>

/** What there can be many of, each in a file named for its id. */
export const MANY = {
  articles: { at: 'bylaws/articles', schema: Article },
  chapters: { at: 'pnp/chapters', schema: Chapter },
  policies: { at: 'policies', schema: Policy },
  procedures: { at: 'procedures', schema: Procedure },
  positions: { at: 'positions', schema: Position },
  committees: { at: 'committees', schema: Committee },
  affiliations: { at: 'affiliations', schema: Affiliation },
  affiliates: { at: 'affiliates', schema: Affiliate },
} as const
export type Many = keyof typeof MANY

const Order = z.array(IdSchema).max(60)

/** And what there is one of. */
export const ONE = {
  'organization.json': Organization,
  'bylaws/order.json': Order,
  'bylaws/changes.json': BylawsChanges,
  'pnp/order.json': Order,
  'pnp/changes.json': ProceduresChanges,
  'checklist.json': Checklist,
  'inconsistencies.json': z.array(Inconsistency).max(60),
} as const
export type One = keyof typeof ONE

export const partPath = (kind: Many, id: Id): string => `${MANY[kind].at}/${id}.json`

const each = (kind: Many, things: readonly { id: Id }[]): Parts => Object.fromEntries(things.map((thing) => [partPath(kind, thing.id), thing]))
const ids = (things: readonly { id: Id }[]): Id[] => things.map(({ id }) => id)

/** What shows who signed is long, and nothing anybody reads, or can write: the names and days stay. */
const withoutProofs = (policy: Policy): Policy =>
  isBinding(policy) && policy.binds.signings?.length
    ? {
        ...policy,
        binds: {
          ...policy.binds,
          signings: policy.binds.signings.map(({ us, them, ...signing }) => ({ ...signing, ...(us ? { us: { ...us, proof: undefined } } : {}), ...(them ? { them: { ...them, proof: undefined } } : {}) })),
        },
      }
    : policy

export const partsOf = ({ organization, bylaws, pnp, policies, procedures, positions, committees, affiliations, affiliates, checklist, inconsistencies }: Handbook): Parts => ({
  'organization.json': organization,
  'bylaws/order.json': ids(bylaws.articles),
  ...each('articles', bylaws.articles),
  'bylaws/changes.json': bylaws.changes,
  'pnp/order.json': ids(pnp.chapters),
  ...each('chapters', pnp.chapters),
  'pnp/changes.json': pnp.changes,
  ...each('procedures', Object.values(procedures)),
  ...each('policies', Object.values(policies).map(withoutProofs)),
  ...each('positions', Object.values(positions)),
  ...each('committees', Object.values(committees)),
  ...each('affiliations', Object.values(affiliations)),
  ...each('affiliates', Object.values(affiliates)),
  ...(checklist ? { 'checklist.json': checklist } : {}),
  ...(inconsistencies ? { 'inconsistencies.json': inconsistencies } : {}),
})

export type PartName = { one: One } | { many: Many; id: Id }

/** What a path is of. Undefined for one that is none of them. */
export const partAt = (path: string): PartName | undefined => {
  if (Object.hasOwn(ONE, path)) return { one: path as One }
  for (const many of Object.keys(MANY) as Many[]) {
    const at = `${MANY[many].at}/`
    if (!path.startsWith(at) || !path.endsWith('.json') || path.length > at.length + MAX_ID + '.json'.length) continue
    const id = path.slice(at.length, -'.json'.length)
    return IdSchema.safeParse(id).success ? { many, id } : undefined
  }
  return undefined
}

/** One of those there can be many of, as the documents have it. */
export const thingAt = (handbook: Handbook, { many, id }: { many: Many; id: Id }): { id: Id } | undefined => {
  if (many === 'articles') return handbook.bylaws.articles.find((article) => article.id === id)
  if (many === 'chapters') return handbook.pnp.chapters.find((chapter) => chapter.id === id)
  return Object.hasOwn(handbook[many], id) ? handbook[many][id] : undefined
}
