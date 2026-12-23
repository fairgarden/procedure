import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { DRAFTING_VERSION, readDraftRequest, TooLargeError, type FormPart, type PolicyDraft, type PolicyDraftList } from '@fairgarden/policy/drafting'
import { failure, NO_STORE } from './api.ts'
import { db, type Executor } from './db.ts'
import { ask, UnknownPolicyError } from './decisions.ts'
import { inForce } from './documents.ts'
import { createDraft, draftHandbook, DraftError, editDraft, findDraft, sendForReview, UNDERWAY } from './drafts.ts'
import { isGroupRef, OFFICERS, type GroupRef } from './groups.ts'
import { digestOf, filesOf, pathOf } from './handbook/files.ts'
import { withAsks } from './handbook/asks.ts'
import { everyItemOf } from './handbook/checklist.ts'
import { givenFrom, isForm, withForm } from './handbook/form.ts'
import { holderOf } from './handbook/inherit.ts'
import { WRITING_THE_APPLICATION } from './handbook/library/apps.ts'
import { ANSWERS, Policy, type Handbook, type Id } from './handbook/model.ts'
import { usualAnswers } from './handbook/questions.ts'
import { isFixed } from './handbook/repository.ts'
import { APPLICATION, LOOKED_AFTER, standardNamed, standardsIn } from './handbook/standards.ts'
import { addStarter } from './handbook/starters.ts'
import { askingOf } from './parents.ts'
import { standingOf, worksOn, type Standing } from './people.ts'
import { appGrants, drafts, type Draft } from './schema.ts'
import { servicesOf } from './services.ts'
import type { Site } from './site.ts'

/**
 * The apps a group uses, each looked after by whoever its documents say: a
 * committee, or the secretary. What an app goes by is a policy, and so is
 * written, agreed to and kept here. Somebody who looks after one can let it
 * write drafts of that for them, so that they change what an application asks
 * where they see the application. It is for them alone to say, here, and theirs
 * to stop.
 *
 * An app can only ever write a draft: of the policies named below, for
 * somebody who let it and still looks after it, as theirs. What becomes of the
 * draft is for whoever would have to agree to it otherwise. The contract is
 * `@fairgarden/policy`'s: see its `drafting.ts`.
 */

/** What each app can write a draft of, by the standard: a form each, with the template that writes the first of one, and the app's page to change it on. */
const WRITES: Record<string, Record<string, { starter: Id; page: string }>> = { members: { [APPLICATION]: { starter: WRITING_THE_APPLICATION, page: '/application-form' } } }

export interface App {
  /** `members`, by which the documents and everything else here know it. */
  name: string
  url: string
  /** The standards whose policies it can write drafts of. */
  writes: string[]
}

/** The apps there are on a site, besides this one. */
export const appsOf = async (site: Site): Promise<App[]> =>
  (await servicesOf(site)).flatMap(({ name, url, follows }) => (follows ? [] : [{ name, url, writes: Object.keys(Object.hasOwn(WRITES, name) ? WRITES[name] : {}) }]))

/** Where in an app what it shows is changed. */
export const changedAt = ({ name, url }: Pick<App, 'name' | 'url'>, standard: string): string => `${url}${WRITES[name]?.[standard]?.page ?? ''}`

/** What the documents call each standard an app can write a draft of. */
export const titlesOf = (handbook: Handbook, standards: readonly string[]): string[] => {
  const filled = standardsIn(handbook)
  return standards.flatMap((name) => filled.get(name)?.title ?? standardNamed(name)?.title ?? [])
}

/** Where the policy that fills a standard is changed, when that is not here: in the repository, or by whoever's it is. */
export const keptElsewhere = (handbook: Handbook, standard: string): PolicyDraftList['status']['keptElsewhere'] => {
  const policy = standardsIn(handbook).get(standard)
  if (!policy) return undefined
  const thing = { kind: 'policies', id: policy.id } as const
  return holderOf(handbook, thing) ? 'organization' : isFixed(handbook, thing) ? 'repository' : undefined
}

export interface LooksAfter {
  /** In the documents' words. */
  who: string
  /** The role that is, where it is one: `committee:membership`. */
  authority?: string
}

/** Who looks after an app, as the documents in force say. Undefined where they do not: then it is the officers'. */
export const whoLooksAfter = async (tenant: string, app: string): Promise<LooksAfter | undefined> => {
  try {
    const { answer } = await ask(tenant, { policy: LOOKED_AFTER, facts: { 'which-app': app } })
    if (answer.kind !== 'choice' || !answer.label) return undefined
    return { who: answer.label, ...(answer.authority ? { authority: answer.authority } : {}) }
  } catch (error) {
    if (error instanceof UnknownPolicyError) return undefined
    throw error
  }
}

/** Whether something left to `authority` is theirs, and any officer's: as policies/administering.rego has it for the app itself. */
export const isTheirs = ({ officer, groups, positions }: Pick<Standing, 'officer' | 'groups' | 'positions'>, authority: string | undefined): boolean =>
  officer || (authority !== undefined && authority !== 'membership' && (groups.some((group) => group === authority) || positions.some(({ id }) => authority === `position:${id}`)))

/** Everybody a draft of theirs is for as well: the committee that looks after the app, or whichever theirs sits on. */
const groupsFor = (handbook: Handbook, authority: string | undefined): GroupRef[] => {
  if (authority === undefined || authority === OFFICERS) return []
  if (isGroupRef(authority)) return authority === 'membership' ? [] : [authority]
  const position = authority.startsWith('position:') ? authority.slice('position:'.length) : ''
  return Object.hasOwn(handbook.positions, position) ? handbook.positions[position].on.filter((on) => on.startsWith('committee:')).slice(0, 1) : []
}

/*
 * What somebody lets an app do.
 */

export type Grant = typeof appGrants.$inferSelect

const theirGrant = (tenant: string, sub: string, app: string) => and(eq(appGrants.tenant, tenant), eq(appGrants.sub, sub), eq(appGrants.app, app))

export const grantsOf = async (tenant: string, sub: string): Promise<Map<string, Grant>> =>
  new Map((await (await db()).select().from(appGrants).where(and(eq(appGrants.tenant, tenant), eq(appGrants.sub, sub))).orderBy(asc(appGrants.app))).map((grant) => [grant.app, grant]))

/** Let an app write drafts for them, of what they were shown. Answers whether they may: only of an app that they look after. */
export const letWrite = async (site: Site, by: Standing, name: string, shown: readonly string[]): Promise<boolean> => {
  const app = (await appsOf(site)).find((one) => one.name === name)
  const standards = app?.writes.filter((standard) => shown.includes(standard)) ?? []
  if (standards.length === 0 || !isTheirs(by, (await whoLooksAfter(site.tenant, name))?.authority)) return false
  const now = { standards, grantedAt: new Date() }
  await (await db())
    .insert(appGrants)
    .values({ tenant: site.tenant, sub: by.sub, app: name, ...now })
    .onConflictDoUpdate({ target: [appGrants.tenant, appGrants.sub, appGrants.app], set: now })
  return true
}

/** From now on it writes nothing for them. What it wrote is a draft of theirs, and stays. */
export const stopWriting = async (tenant: string, sub: string, app: string): Promise<void> => {
  await (await db()).delete(appGrants).where(theirGrant(tenant, sub, app))
}

/** A page of the app's to go back to, where that is what it is: never anybody else's address. */
export const backTo = ({ url }: Pick<App, 'url'>, path: string | undefined): string => {
  if (!path?.startsWith('/')) return url
  const target = URL.canParse(`${url}${path}`) ? new URL(`${url}${path}`).href : ''
  return target.startsWith(`${url}/`) ? target : url
}

/*
 * What an app asks, and sends.
 */

const words = (most: number) => z.string().max(most)
const Named = z.string().max(100).regex(/^[a-z][a-z0-9-]*$/)

export const SentDraft = z.object({
  apiVersion: z.literal(DRAFTING_VERSION),
  kind: z.literal('PolicyDraft'),
  metadata: z.object({ name: words(100).optional(), resourceVersion: words(100).optional() }).default({}),
  spec: z.strictObject({
    standard: words(200),
    form: z
      .array(
        z.union([
          z.strictObject({ heading: words(200) }),
          z.strictObject({ words: words(5000) }),
          z.strictObject({
            question: z.strictObject({
              id: Named.optional(),
              asks: words(600),
              answer: z.enum(ANSWERS),
              required: z.boolean(),
              help: words(2000).optional(),
              options: z.array(z.strictObject({ id: Named.optional(), label: words(300) })).max(60).optional(),
              when: z.strictObject({ question: Named, is: z.array(Named).max(60) }).optional(),
            }),
          }),
        ])
      )
      .max(200),
    message: words(2000).optional(),
  }),
}) satisfies z.ZodType<PolicyDraft, unknown>

/** The policy an app's draft is of, in some documents: the form, and which version of it this is. */
const formIn = (handbook: Handbook, standard: string): { id: Id; form: FormPart[]; resourceVersion: string } | undefined => {
  const policy = standardsIn(handbook).get(standard)
  if (policy?.kind !== 'statement') return undefined
  const { currency } = handbook.organization
  // One of words alone is asked nothing: they are what it starts from.
  const form = isForm(policy) ? givenFrom(policy, { currency }) : policy.text.trim() ? [{ words: policy.text.trim() }] : []
  return { id: policy.id, form, resourceVersion: digestOf(filesOf(handbook)[pathOf('policies', policy.id)]) }
}

/** The drafts that an app has underway of one policy, whoever they are for: theirs first. */
const underway = async (tenant: string, app: string, standard: string, sub: string, executor?: Executor): Promise<Draft[]> => {
  const found = await (executor ?? (await db()))
    .select()
    .from(drafts)
    .where(and(eq(drafts.tenant, tenant), inArray(drafts.state, UNDERWAY), sql`${drafts.via} = ${JSON.stringify({ app, standard })}::jsonb`))
    .orderBy(desc(drafts.updatedAt), drafts.id)
  return [...found.filter(({ author }) => author === sub), ...found.filter(({ author }) => author !== sub)]
}

const draftObject = async (site: Site, draft: Draft, standard: string): Promise<PolicyDraft> => {
  const { form, resourceVersion } = formIn(await draftHandbook(draft), standard) ?? { form: [], resourceVersion: '' }
  return {
    apiVersion: DRAFTING_VERSION,
    kind: 'PolicyDraft',
    metadata: { name: draft.id, resourceVersion },
    spec: { standard, form },
    status: { state: draft.state as 'open' | 'review' | 'approved', title: draft.title, url: `${site.url}/drafts/${draft.id}` },
  }
}

/** Who a request is for, once it is known to be from an app that can write drafts of what it asks about. */
const asking = async (site: Site, request: Request) => {
  const apps = await appsOf(site)
  const asked = await readDraftRequest(request, { audience: site.url, among: apps.map(({ url }) => url) })
  const app = asked && apps.find(({ url }) => url === asked.service)
  return asked && app?.writes.includes(asked.standard) ? { app, ...asked } : undefined
}

const NOBODY = () => failure(401, 'Unauthorized', 'Only an app of this site asks here, for somebody, about a policy that it can write a draft of; in a request signed for just that.')

/** `GET /api/v1alpha1/policydrafts`: what there is for somebody to go on with, in an app. */
export const draftsFor = async (site: Site, request: Request): Promise<Response> => {
  const asked = await asking(site, request).catch(() => undefined)
  if (!asked) return NOBODY()
  const { app, user, standard } = asked
  const [{ handbook, adoption }, grants, standing] = await Promise.all([inForce(site.tenant), grantsOf(site.tenant, user), standingOf(site.tenant, user)])
  const granted = grants.get(app.name)?.standards.includes(standard) === true
  const now = adoption ? formIn(handbook, standard) : undefined
  const elsewhere = adoption ? keptElsewhere(handbook, standard) : undefined
  const suggested = now ? undefined : suggestedFor(withAsks(handbook, await askingOf(site)), app.name, standard)
  // Of drafts, what whoever let it can read for themselves, and works on.
  const items = granted ? (await underway(site.tenant, app.name, standard, user)).filter((draft) => worksOn(standing, draft)) : []
  return Response.json(
    {
      apiVersion: DRAFTING_VERSION,
      kind: 'PolicyDraftList',
      metadata: {},
      items: await Promise.all(items.map((draft) => draftObject(site, draft, standard))),
      status: {
        granted,
        grantUrl: `${site.url}/apps/${app.name}`,
        ...(now ? { inForce: { form: now.form, resourceVersion: now.resourceVersion, url: `${site.url}/policies/${now.id}` } } : {}),
        ...(suggested ? { suggested } : {}),
        ...(elsewhere ? { keptElsewhere: elsewhere } : {}),
      },
    } satisfies PolicyDraftList,
    { headers: NO_STORE }
  )
}

/** The policy with what was sent put into it: a new one, where there is none, is written as the template has it, and in its place. */
const write = (handbook: Handbook, app: string, standard: string, form: readonly FormPart[]) => {
  if (!standardsIn(handbook).has(standard)) addStarter(handbook, WRITES[app][standard].starter)
  const policy = standardsIn(handbook).get(standard)
  if (policy?.kind !== 'statement') throw new DraftError('not_found')
  handbook.policies[policy.id] = withForm(policy, form, { currency: handbook.organization.currency })
}

/** What a group with no such policy starts from: as the template has it, or whoever they follow would. */
const suggestedFor = (handbook: Handbook, app: string, standard: string): { form: FormPart[] } | undefined => {
  const tried = structuredClone(handbook)
  const { starter } = WRITES[app][standard]
  const item = everyItemOf(handbook).find(({ starters }) => starters.some(({ id }) => id === starter))
  if (item?.form) item.form.build(tried, usualAnswers(item.form.questions))
  else addStarter(tried, starter)
  const written = formIn(tried, standard)
  return written && { form: written.form }
}

const REFUSED: Partial<Record<DraftError['code'], [number, string, string]>> = {
  not_allowed: [403, 'NotTheirs', 'They cannot work on that draft.'],
  not_found: [409, 'Conflict', 'That draft is gone.'],
  finished: [409, 'Conflict', 'That draft is finished. Read what is in force now.'],
  on_its_way: [409, 'Conflict', 'That draft has been agreed to, and is on its way. Wait until it is in force.'],
  changed_meanwhile: [409, 'Conflict', 'It has changed since. Read it again.'],
  nothing_changed: [422, 'NothingChanged', 'That is what it says already.'],
  in_repository: [409, 'KeptElsewhere', 'It is kept in the organization’s repository, and is changed there.'],
}

/** `POST /api/v1alpha1/policydrafts`: what somebody put together in an app, as a draft of theirs, in front of whoever has to agree to it. */
export const takeDraft = async (site: Site, request: Request): Promise<Response> => {
  let asked: Awaited<ReturnType<typeof asking>>
  try {
    asked = await asking(site, request)
  } catch (error) {
    if (error instanceof TooLargeError) return failure(413, 'RequestEntityTooLarge', 'That is more than a form.')
    throw error
  }
  if (!asked) return NOBODY()
  const { app, user, standard } = asked
  const sent = SentDraft.safeParse(asked.body)
  if (!sent.success) return failure(422, 'Invalid', z.prettifyError(sent.error))
  const { metadata, spec } = sent.data
  if (spec.standard !== standard) return failure(422, 'Invalid', 'The draft is of another policy than the request was signed for.')

  const { tenant } = site
  const [standing, grants, looksAfter, { handbook }] = await Promise.all([standingOf(tenant, user), grantsOf(tenant, user), whoLooksAfter(tenant, app.name), inForce(tenant)])
  if (!grants.get(app.name)?.standards.includes(standard)) return failure(403, 'NotGranted', 'They have not let this app write drafts of that for them.')
  // As it is now: whoever has left the committee since writes nothing more for it.
  if (!standing.drafts || !isTheirs(standing, looksAfter?.authority)) return failure(403, 'NotTheirs', `An officer does this${looksAfter ? `, or ${looksAfter.who}` : ''}.`)

  const elsewhere = keptElsewhere(handbook, standard)
  if (elsewhere === 'organization') return failure(409, 'KeptElsewhere', 'It is another organization’s, and is changed there.')
  if (elsewhere === 'repository') return failure(...REFUSED.in_repository!)

  const open = (await underway(tenant, app.name, standard, user)).filter((draft) => worksOn(standing, draft))
  const known = metadata.name === undefined ? undefined : open.find(({ id }) => id === metadata.name)
  // Another is underway that they have not seen, or the one they went on with is not any more.
  if (metadata.name === undefined ? open.length > 0 : !known) return failure(...REFUSED.changed_meanwhile!)

  // Tried first on what it will be put into: a draft is only started for something that can be one.
  const before = known ? await draftHandbook(known) : handbook
  const now = formIn(before, standard)
  if (now?.resourceVersion !== metadata.resourceVersion) return failure(...REFUSED.changed_meanwhile!)
  const tried = structuredClone(before)
  write(tried, app.name, standard, spec.form)
  const policy = standardsIn(tried).get(standard)!
  if (!isForm(policy)) return failure(422, 'Invalid', 'Ask at least one thing.')
  const fits = Policy.safeParse(policy)
  if (!fits.success) return failure(422, 'Invalid', z.prettifyError(fits.error))
  if (formIn(tried, standard)?.resourceVersion === now?.resourceVersion) return failure(...REFUSED.nothing_changed!)

  try {
    const message = spec.message?.trim()
    // Both or neither: a draft with nothing in it would be the one that is underway from then on.
    const draft = await (await db()).transaction(async (tx) => {
      if (!known) {
        // Sent twice at once, it is one draft.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`procedure:app-draft:${tenant}:${app.name}:${standard}`}, 0))`)
        if ((await underway(tenant, app.name, standard, user, tx)).some((other) => worksOn(standing, other))) throw new DraftError('changed_meanwhile')
      }
      const into = known ?? (await createDraft(tenant, user, { title: policy.title, summary: message || null, groups: groupsFor(handbook, looksAfter?.authority), via: { app: app.name, standard } }, tx))
      await editDraft(
        tenant,
        into.id,
        user,
        (documents) => {
          if (formIn(documents, standard)?.resourceVersion !== now?.resourceVersion) throw new DraftError('changed_meanwhile')
          write(documents, app.name, standard, spec.form)
        },
        undefined,
        tx
      )
      return into
    })
    // What a check says of it is on its page, where it is put right: it stays a draft until then.
    await sendForReview(tenant, draft.id, user, message || policy.title).catch((error: unknown) => {
      if (!(error instanceof DraftError && error.code === 'checks_failed')) throw error
    })
    return Response.json(await draftObject(site, (await findDraft(tenant, draft.id))!, standard), { status: known ? 200 : 201, headers: NO_STORE })
  } catch (error) {
    const refused = error instanceof DraftError ? REFUSED[error.code] : undefined
    if (!refused) throw error
    return failure(...refused)
  }
}
