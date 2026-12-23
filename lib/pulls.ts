import { and, eq, gte, inArray, isNull, isNotNull, lt, or, sql } from 'drizzle-orm'
import { builtDocuments, organizationOf, type KeptAt, type OrganizationDocuments } from './built.ts'
import { db, type Executor } from './db.ts'
import { capped } from './capped.ts'
import { findCommit, inForce, latestAdoption, readTree, writeFiles } from './documents.ts'
import { onWhatIsInForce, type Draft } from './drafts.ts'
import { gitHub, gitHubApp, GitHubError, type Change, type GitHub } from './github.ts'
import { changesBetween } from './handbook/changes.ts'
import { digestOf, filesOf } from './handbook/files.ts'
import { folderOf, handbookFromFolder, MANIFEST } from './handbook/folder.ts'
import { forRepository } from './handbook/for-repository.ts'
import { mergeHandbooks } from './handbook/merge.ts'
import type { Handbook } from './handbook/model.ts'
import { inOrderOf } from './handbook/order.ts'
import { goesToRepository, withoutRepository } from './handbook/repository.ts'
import { parentsOf } from './parents.ts'
import { BY_REPOSITORY, canPropose } from './propose.ts'
import { drafts, pulls, type Pull } from './schema.ts'
import type { Site } from './site.ts'

/**
 * Changing what the organization keeps in its repository, from here. A draft
 * that does is written, reviewed and agreed to as any other is, and what it
 * comes to is proposed to the repository as it goes:
 *
 * | A draft here        | In the repository                          |
 * | ------------------- | ------------------------------------------ |
 * | is being written    | a branch, and a pull request that is a draft |
 * | is sent for review  | the pull request is ready for review       |
 * | is put into force   | the pull request is merged                 |
 * | is given up         | the pull request is closed                 |
 *
 * It is in force once a site has been built with it, as anything else in the
 * repository is, and the draft is that version's (`repository.ts`).
 *
 * What is merged is the very commit of what was agreed to here, or nothing.
 * Who may merge there is the repository's to say: where it wants somebody's
 * review first, or its checks to pass, this waits, and tries again.
 *
 * Nobody waits for GitHub here. A page that finds something to do has it done
 * once it is drawn, one process at a time, and a failure is kept, to show and
 * to try again. All of it is done from what there is now, so it does not
 * matter how often, or what was missed.
 */

const prefix = 'procedure/'
/** One a parent's moment is moved by, beside the drafts'. */
const PARENT = 'parent/'
const BUSY_MS = 2 * 60_000
const MERGE_TRIES = 4
const MERGE_AGAIN_MS = process.env.NODE_ENV === 'test' ? 50 : 3_000

interface Kept {
  given: OrganizationDocuments
  kept: KeptAt
  hub: GitHub
  repository: string
}

const hubs = new Map<string, GitHub>()

/** The repository a site's documents are in, and as which commit it was built with them. Throws where it is set up and cannot work. */
const keptFor = async (site: Pick<Site, 'tenant'>): Promise<Kept | undefined> => {
  if (!canPropose()) return undefined
  const built = await builtDocuments()
  const given = built && organizationOf(built, site.tenant)
  if (!given) return undefined
  const app = gitHubApp(given.url)
  if (!app) return undefined
  if (!given.kept) throw new Error('This site does not know which commit it was built from, so nothing can be proposed to its repository')
  const name = `${app.api} ${app.repository} ${app.branch ?? ''}`
  const hub = hubs.get(name) ?? gitHub(app)
  hubs.set(name, hub)
  return { given, kept: given.kept, hub, repository: app.repository }
}

/*
 * One at a time.
 */

const where = (tenant: string, draft: string) => and(eq(pulls.tenant, tenant), eq(pulls.draft, draft))

const keep = async (tenant: string, draft: string, what: Partial<Pull>) => {
  await (await db())
    .update(pulls)
    .set({ ...what, updatedAt: sql`now()` })
    .where(where(tenant, draft))
}

export const pullOf = async (tenant: string, draft: string): Promise<Pull | undefined> => {
  const [pull] = await (await db()).select().from(pulls).where(where(tenant, draft))
  return pull
}

/** Do `work` on one, unless another process is at it. What goes wrong is kept with it. */
const holding = async (first: Pick<Pull, 'tenant' | 'draft' | 'repository' | 'branch' | 'base' | 'digest'>, work: (pull: Pull) => Promise<void>): Promise<boolean> => {
  const { tenant, draft } = first
  const database = await db()
  await database.insert(pulls).values(first).onConflictDoNothing()
  const [pull] = await database
    .update(pulls)
    .set({ busyUntil: new Date(Date.now() + BUSY_MS) })
    .where(and(where(tenant, draft), or(isNull(pulls.busyUntil), lt(pulls.busyUntil, new Date()))))
    .returning()
  if (!pull) return false
  try {
    await work(pull)
  } catch (error) {
    const said = error instanceof Error ? error.message : String(error)
    console.error(`[procedure] ${draft} could not be proposed to ${pull.repository} for ${tenant}`, error)
    await keep(tenant, draft, { problem: said })
  } finally {
    await keep(tenant, draft, { busyUntil: null })
  }
  return true
}

/*
 * What is written there.
 */

const inFolder = ({ folder }: KeptAt, file: string) => (folder ? `${folder}/${file}` : file)

/** A few at a time: GitHub minds many at once. */
const eachOf = async <T, R>(all: readonly T[], work: (one: T) => Promise<R>): Promise<R[]> => {
  const results: R[] = []
  for (let from = 0; from < all.length; from += 8) results.push(...(await Promise.all(all.slice(from, from + 8).map(work))))
  return results
}

/**
 * The files that say these documents instead of the ones a site was built
 * with, at a commit that has those: only the ones that are different, with
 * the line breaks somebody chose for words that stay.
 */
const changesTo = async ({ given, kept, hub }: Kept, changed: Handbook, at: string): Promise<Change[]> => {
  const next = inOrderOf(given.handbook, changed)
  const [before, after] = [folderOf(given.handbook), folderOf(next)]
  const differ = [...new Set([...before.keys(), ...after.keys()])].filter((file) => before.get(file) !== after.get(file)).sort()
  const placeOf = (file: string) => (file === MANIFEST ? kept.manifest : inFolder(kept, file))
  const there = new Map((await eachOf(differ, async (file) => [file, await hub.file(placeOf(file), at)] as const)).flatMap(([file, text]) => (text === undefined ? [] : [[file, text] as const])))
  const written = folderOf(next, { existing: there, manifest: there.get(MANIFEST) })
  return differ.flatMap((file) => {
    const content = written.get(file) ?? null
    if (content === (there.get(file) ?? null)) return []
    if (!before.has(file) && there.has(file)) throw new Error(`${placeOf(file)} is in the repository already, and is not one of the documents' files`)
    return [{ path: placeOf(file), content }]
  })
}

/** Words of somebody's, where `@name` would call on a stranger, and `#12` would close something. */
const plain = (words: string) => words.replace(/[@#](?=[\w-])/g, '$&\u200B').replace(/\s+/g, ' ').trim()

const CHANGE = { added: 'New', changed: 'Changed', removed: 'Taken out' } as const
const PARTS: Record<string, string> = {
  'organization.json': 'The organization',
  'bylaws/title.json': 'The title of the bylaws',
  'bylaws/changes.json': 'How the bylaws change',
  'pnp/chapters.json': 'The chapters of the policies and procedures',
  'pnp/changes.json': 'How the policies and procedures change',
  'checklist.json': 'The checklist',
  'inconsistencies.json': 'Inconsistencies noted',
}

/** What a change is of, as a list for people says it. */
const titleOf = (path: string, before: Handbook, after: Handbook): string => {
  if (PARTS[path]) return PARTS[path]
  const [, kind, id] = /^([a-z]+)\/(.+)\.json$/.exec(path) ?? []
  for (const documents of [after, before]) {
    const things = (documents as unknown as Record<string, Record<string, { title?: string; name?: string }>>)[kind ?? '']
    const found = things && Object.hasOwn(things, id) ? things[id] : undefined
    if (found?.title || found?.name) return (found.title || found.name)!
    const article = kind === 'bylaws' ? documents.bylaws.articles.find((one) => path.includes(`/${one.id}`)) : undefined
    if (article) return `Bylaws: ${article.title}`
  }
  return path.replace(/\.json$/, '')
}

const describe = (site: Site, draft: Draft, given: Handbook, next: Handbook): { title: string; body: string } => {
  const changes = changesBetween(given, next)
  const listed = changes.slice(0, 40).map(({ path, change }) => `- ${CHANGE[change]}: ${plain(titleOf(path, given, next))}`)
  const parts = [
    draft.summary ? plain(draft.summary) : undefined,
    [...listed, ...(changes.length > 40 ? [`- and ${changes.length - 40} more`] : [])].join('\n'),
    `Drafted at ${site.url}/drafts/${draft.id}, where it is agreed to. It is merged once it is.`,
  ]
  return { title: plain(draft.title).slice(0, 200), body: parts.filter(Boolean).join('\n\n') }
}

/*
 * A draft's.
 */

/** What somebody changed on the branch itself comes into the draft, to go on from: it is not agreed to until it is agreed to here. */
const takeIn = async (site: Site, { given, kept, hub }: Kept, pull: Pull, draft: Draft, now: { current: Handbook; merged: Handbook }, remote: string): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const sent = forRepository({ base: now.current, mine: await readTree(database, tenant, pull.documents!), given: given.handbook }).handbook
  const folder = new Map(folderOf(sent))
  const start = inFolder(kept, '')
  const files = (await hub.changedFrom(pull.head!, remote)).filter((file) => file.startsWith(start))
  for (const [file, text] of await eachOf(files, async (file) => [file.slice(start.length), await hub.file(file, remote)] as const)) {
    if (text === undefined) folder.delete(file)
    else folder.set(file, text)
  }
  const theirs = handbookFromFolder(folder)
  const { handbook, conflicts } = mergeHandbooks(withoutRepository(sent), withoutRepository(now.merged), theirs)
  const tree = await writeFiles(database, tenant, filesOf({ ...handbook, repository: now.merged.repository }))
  const latest = await latestAdoption(database, tenant)
  await database.transaction(async (tx) => {
    const [same] = await tx.select().from(drafts).where(and(eq(drafts.tenant, tenant), eq(drafts.id, draft.id))).for('update')
    // Somebody typed something meanwhile, or it is over: another time, from what there is then.
    if (!same || digestOf(same.working) !== digestOf(draft.working) || same.head !== draft.head || same.state !== draft.state) return
    await tx
      .update(drafts)
      .set({ working: tree, base: latest?.commit ?? null, head: draft.head === draft.base ? (latest?.commit ?? null) : draft.head, editors: [...new Set([...draft.editors, BY_REPOSITORY])], state: 'open', reviewAt: null, approvedBy: null, updatedAt: sql`now()`, ...(draft.kind === 'signatures' ? { kind: null } : {}) })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, draft.id)))
    // Their commit stays, with what comes next after it. What both changed is as it is here, and goes there again.
    await tx.update(pulls).set({ saved: remote, head: remote, documents: tree, madeOf: null, problem: null }).where(where(tenant, draft.id))
    if (conflicts.length > 0) console.warn(`[procedure] ${conflicts.length} things were changed both in ${draft.id} and on its branch: the draft's are kept`)
  })
}

const NOT_SAVED = 'Not saved as a version yet'

/** Have the branch say what the draft does. Returns the pull as it is then; undefined where there is nothing to do with it now. */
const push = async (site: Site, at: Kept, pull: Pull, draft: Draft): Promise<Pull | undefined> => {
  const { given, kept, hub } = at
  const { tenant } = site
  const now = await onWhatIsInForce(draft)
  // What both changed is settled here first, by whoever works on it; and what a new site was built with comes into force first.
  if (now.conflicts.length > 0 || now.merged.repository?.digest !== given.digest) return undefined

  const typed = draft.state === 'open' && draft.working !== null
  const madeOf = digestOf([draft.head, typed ? draft.working : null, given.digest, now.latest?.commit ?? null, draft.title, draft.summary])
  if (pull.madeOf === madeOf && pull.head) return pull

  const remote = await hub.headOf(pull.branch)
  if (pull.head && remote && remote !== pull.head) {
    await takeIn(site, at, pull, draft, now, remote)
    return undefined
  }

  // Anybody may be able to read what is there, and what was adopted here is not sent along with it unless somebody has said so.
  const { handbook: next, needs } = forRepository({ base: now.current, mine: now.merged, given: given.handbook })
  const unsaid = needs.filter(({ key }) => !pull.also?.includes(key))
  if (unsaid.length > 0 || pull.needs) await keep(tenant, draft.id, { needs: unsaid.length > 0 ? unsaid : null })
  if (unsaid.length > 0) return undefined
  // The branch goes on from the commit it started from, until the repository's documents are others.
  const moved = pull.digest !== given.digest
  const on = pull.head && !moved ? pull.base : kept.commit
  const changes = await changesTo(at, next, on)
  if (changes.length === 0) return undefined
  const message = typed ? `${plain(draft.title)}\n\n${NOT_SAVED}.` : plain((await findCommit(await db(), tenant, draft.head))?.message ?? draft.title)
  const parents = pull.saved ? [pull.saved, ...(moved ? [kept.commit] : [])] : [on]
  // What was not saved gives way to what comes after it: only versions stay.
  const head = await hub.commit({ on, parents, message, changes })
  await hub.moveBranch(pull.branch, head, remote === undefined)
  const documents = await writeFiles(await db(), tenant, filesOf(now.merged))
  const sent = { base: on, digest: given.digest, head, documents, ...(typed ? {} : { saved: head }) }
  await keep(tenant, draft.id, sent)

  const { title, body } = describe(site, draft, given.handbook, next)
  const request = await (async () => {
    if (pull.number && !pull.closedAt) return hub.editPull(pull.number, { title, body })
    const open = draft.state === 'open'
    try {
      return await hub.openPull({ branch: pull.branch, title, body, draft: open })
    } catch (error) {
      if (!(error instanceof GitHubError && error.status === 422)) throw error
      const found = await hub.pullFrom(pull.branch)
      if (found) return found
      // A plan with no draft pull requests: the branch is there, and it is opened once it is ready.
      if (open && /draft/i.test(error.message)) return undefined
      throw error
    }
  })()
  const known = request ? { number: request.number, url: request.url, node: request.node, draftThere: request.draft, closedAt: null } : {}
  await keep(tenant, draft.id, { ...known, title, madeOf, problem: null })
  return pullOf(tenant, draft.id)
}

/** Close it there, and take its branch away. */
const giveUp = async ({ hub }: Kept, pull: Pull): Promise<void> => {
  if (pull.number && !pull.closedAt) await hub.editPull(pull.number, { state: 'closed' })
  if (pull.head) await hub.dropBranch(pull.branch)
  await keep(pull.tenant, pull.draft, { closedAt: new Date(), madeOf: null, head: null, saved: null, problem: null, needs: null })
}

/**
 * Asked with the draft held, so that it is either taken back or merged: whoever
 * takes it back meanwhile waits for the answer, and is told. False where it has
 * been already.
 */
const mergeIfAgreed = async ({ hub }: Kept, pull: Pull): Promise<boolean> =>
  (await db()).transaction(async (tx) => {
    if (!pull.draft.startsWith(PARENT)) {
      const [draft] = await tx
        .select({ state: drafts.state })
        .from(drafts)
        .where(and(eq(drafts.tenant, pull.tenant), eq(drafts.id, pull.draft)))
        .for('update')
      if (draft?.state !== 'approved') return false
    }
    const mergeCommit = await hub.merge(pull.number!, pull.head!, pull.title ?? '')
    await tx
      .update(pulls)
      .set({ mergedAt: new Date(), mergeCommit, problem: null, updatedAt: sql`now()` })
      .where(where(pull.tenant, pull.draft))
    return true
  })

/** Merge what was agreed to, and nothing that came after it. Kept waiting where the repository says not yet. */
const merge = async (at: Kept, pull: Pull): Promise<void> => {
  // GitHub takes a moment after a push to work out whether it can be.
  for (let tries = 1; ; tries += 1) {
    try {
      if (!(await mergeIfAgreed(at, pull))) return
      break
    } catch (error) {
      if (!(error instanceof GitHubError && [403, 405, 409, 422].includes(error.status))) throw error
      if (error.status !== 405 || tries === MERGE_TRIES) return keep(pull.tenant, pull.draft, { problem: error.message })
      await new Promise((resolve) => setTimeout(resolve, MERGE_AGAIN_MS))
    }
  }
  await at.hub.dropBranch(pull.branch).catch((error: unknown) => console.warn(`[procedure] ${pull.branch} could not be taken away`, error))
}

/** How it is there: merged by somebody, or turned down, where there is nothing more to do; or with somebody else's commit on its branch. */
const look = async ({ hub }: Kept, pull: Pull): Promise<'over' | 'moved' | 'same'> => {
  if (pull.mergedAt) return 'over'
  if (!pull.number || pull.closedAt) return 'same'
  const { state, head, mergedAt, mergeCommit } = await hub.pull(pull.number)
  if (mergedAt) {
    await keep(pull.tenant, pull.draft, { mergedAt, mergeCommit: mergeCommit ?? null, problem: null })
    return 'over'
  }
  if (state === 'closed') {
    await keep(pull.tenant, pull.draft, { closedAt: new Date(), head: null, saved: null, problem: null })
    // Turned down there: it is the group's to work on again.
    await (await db())
      .update(drafts)
      .set({ state: 'open', reviewAt: null, approvedBy: null, updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, pull.tenant), eq(drafts.id, pull.draft), inArray(drafts.state, ['review', 'approved'])))
    return 'over'
  }
  return head === pull.head ? 'same' : 'moved'
}

/** Signatures on their way to what has changed before they got there come to nothing, and it is there to be signed as it is now: one still under way would be waited for. */
const lapse = async ({ tenant, id, kind }: Draft): Promise<void> => {
  if (kind !== 'signatures') return
  await (await db())
    .update(drafts)
    .set({ state: 'closed', updatedAt: sql`now()` })
    .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id), eq(drafts.state, 'approved')))
}

/** Whether anything was done about it, or looked at: not where there is nothing to do, or another process is at it. */
const tendDraft = async (site: Site, at: Kept, draft: Draft): Promise<boolean> => {
  const { given, kept, repository } = at
  const known = await pullOf(site.tenant, draft.id)
  const over = draft.state === 'closed' || draft.state === 'adopted'
  if (!known) {
    if (over) return false
    if (!goesToRepository((await onWhatIsInForce(draft)).merged)) {
      await lapse(draft)
      return false
    }
  } else if (over && (known.closedAt || known.mergedAt)) return false

  return holding({ tenant: site.tenant, draft: draft.id, repository, branch: `${prefix}${draft.id}`, base: kept.commit, digest: given.digest }, async (pull) => {
    const there = await look(at, pull)
    if (there === 'over') return
    if (over) return draft.state === 'closed' ? giveUp(at, pull) : undefined
    // Turned down, and nobody has changed it since: it is not asked again by itself.
    if (pull.closedAt && draft.state === 'open' && draft.updatedAt <= pull.updatedAt) return
    if (!goesToRepository((await onWhatIsInForce(draft)).merged)) {
      await giveUp(at, pull)
      return lapse(draft)
    }

    const sent = await push(site, at, there === 'moved' ? { ...pull, madeOf: null } : pull, draft)
    if (!sent?.number) return
    const open = draft.state === 'open'
    if (sent.draftThere !== open) {
      // One that was opened as ready, where there are no drafts, stays so.
      await at.hub.markPull(sent.node!, open).catch((error: unknown) => {
        if (!open) throw error
      })
      await keep(site.tenant, draft.id, { draftThere: open })
    }
    if (draft.state === 'approved') await merge(at, sent)
  })
}

/*
 * A parent's moment.
 */

/** The same `parents.json`, going by a parent as of another moment. */
const withMoment = (text: string | undefined, name: string, url: string, asOf: string): string => {
  const said = (text ? JSON.parse(text) : {}) as Record<string, Record<string, unknown>>
  return `${JSON.stringify({ ...said, [name]: { ...said[name], url: said[name]?.url ?? url, asOf } }, null, 2)}\n`
}

const tendMoment = async (site: Site, at: Kept, pull: Pull): Promise<void> => {
  const { kept, hub } = at
  const { tenant, draft: key, asOf } = pull
  const name = key.slice(PARENT.length)
  const parent = (await parentsOf(site)).find((one) => one.name === name)
  if (!parent) return
  const { url, copy } = parent
  await holding(pull, async (held) => {
    if ((await look(at, held)) === 'over' || !asOf) return
    let sent = held
    if (!held.head) {
      const file = inFolder(kept, 'parents.json')
      const title = `Go by ${name} as of ${asOf.toISOString().slice(0, 10)}`
      const head = await hub.commit({ on: kept.commit, parents: [kept.commit], message: title, changes: [{ path: file, content: withMoment(await hub.file(file, kept.commit), name, url, asOf.toISOString()) }] })
      await hub.moveBranch(pull.branch, head, (await hub.headOf(pull.branch)) === undefined)
      const body = `What ${name} had in force at ${asOf.toISOString()}, looked over at ${site.url}.${copy ? `\n\nIts files are here too, in ${copy.name}'s own submodule. These are gone by instead of those until that is brought up to date.` : ''}`
      const open = await hub.pullFrom(pull.branch)
      const request = open ? await hub.editPull(open.number, { title, body }) : await hub.openPull({ branch: pull.branch, title, body, draft: false })
      await keep(tenant, key, { base: kept.commit, head, title, number: request.number, url: request.url, node: request.node, closedAt: null, problem: null })
      sent = (await pullOf(tenant, key))!
    }
    await merge(at, sent)
  })
}

/** Have the repository go by a parent's documents as of another moment: somebody has looked them over. It is proposed the next time `tendPulls` is asked. False where it cannot be. */
export const proposeMoment = async (site: Site, name: string, asOf: Date): Promise<boolean> => {
  const at = await keptFor(site)
  if (!at) return false
  const { tenant } = site
  const key = `${PARENT}${name}`
  const branch = `${prefix}${tenant.replace(/[^a-z0-9.-]/g, '-')}/${key.replace('/', '-')}`
  const first = { tenant, draft: key, repository: at.repository, branch, base: at.kept.commit, digest: at.given.digest, asOf }
  const again = { ...first, number: null, url: null, node: null, head: null, saved: null, mergedAt: null, mergeCommit: null, closedAt: null, problem: null }
  await (await db()).insert(pulls).values(first).onConflictDoUpdate({ target: [pulls.tenant, pulls.draft], set: again })
  return true
}

/** The moment on its way through the repository for a parent, where one is. */
export const momentOnItsWay = async (tenant: string, name: string): Promise<Pull | undefined> => {
  const pull = canPropose() ? await pullOf(tenant, `${PARENT}${name}`) : undefined
  return pull?.closedAt ? undefined : pull
}

/*
 * All of them.
 */

/** What was found of each draft the last time, by its id, so that one that nobody has touched is not read again. */
const seen = new Map<string, string>()

/**
 * Have the repository know of every draft that changes what it has, as each is
 * now. Asked after a page is drawn, now and then; and at once for what somebody
 * has just written or sent on, as whatever changed `since` they did. It never
 * throws: a repository that cannot be reached is another time's.
 */
export const tendPulls = async (site: Site, since?: Date): Promise<void> => {
  try {
    const at = await keptFor(site)
    if (!at) return
    if (since) await tendSince(site, at, since)
    else await tendAll(site, at)
  } catch (error) {
    console.error(`[procedure] what is drafted for ${site.tenant} could not be proposed to its repository`, error)
  }
}

/** The database's clock is not this one's. */
const SKEW_MS = 5_000

/** What somebody writes while this is at it is taken next, by whoever is at it: they are let go of only once there is nothing newer. */
const tendSince = async (site: Site, at: Kept, since: Date): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const touched = await database
    .select()
    .from(drafts)
    .where(and(eq(drafts.tenant, tenant), gte(drafts.updatedAt, new Date(since.getTime() - SKEW_MS))))
  for (let draft of touched) {
    for (let times = 0; times < 5; times += 1) {
      if (!(await tendDraft(site, at, draft))) break
      const [now] = await database
        .select()
        .from(drafts)
        .where(and(eq(drafts.tenant, tenant), eq(drafts.id, draft.id)))
      if (!now || now.updatedAt.getTime() === draft.updatedAt.getTime()) break
      draft = now
    }
  }
}

const tendAll = async (site: Site, at: Kept): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const underway = await database
    .select()
    .from(pulls)
    .where(and(eq(pulls.tenant, tenant), isNull(pulls.mergedAt), isNull(pulls.closedAt)))
  const proposed = new Map(underway.map((pull) => [pull.draft, pull]))
  const open = await database
    .select()
    .from(drafts)
    .where(and(eq(drafts.tenant, tenant), or(inArray(drafts.state, ['open', 'review', 'approved']), inArray(drafts.id, ['', ...proposed.keys()]))))
  for (const draft of open) {
    const name = `${tenant} ${draft.id}`
    const as = `${draft.updatedAt.toISOString()} ${at.given.digest}`
    if (!proposed.has(draft.id) && seen.get(name) === as) continue
    await tendDraft(site, at, draft)
    seen.set(name, as)
    capped(seen, 10_000)
  }
  for (const pull of underway) if (pull.draft.startsWith(PARENT)) await tendMoment(site, at, pull)
  // One whose version came before anybody could say that it was this draft's.
  const { handbook } = await inForce(tenant)
  if (handbook.repository?.digest === at.given.digest) await arrived(database, tenant, (await builtInto(tenant)).map(({ id }) => id))
}

/** Long enough for GitHub to answer, and not for anybody to wait for it. */
const PATIENCE_MS = 6_000

/**
 * The drafts that this site was built with, the latest first: merged, here or
 * by somebody there, in the commit it was built from. GitHub is asked only of
 * those that were on their way, and what it cannot say now is found out later.
 */
export const builtInto = async (tenant: string): Promise<Draft[]> => {
  if (!canPropose()) return []
  const database = await db()
  const waiting = await database
    .select({ pull: pulls, draft: drafts })
    .from(pulls)
    .innerJoin(drafts, and(eq(drafts.tenant, pulls.tenant), eq(drafts.id, pulls.draft)))
    .where(and(eq(pulls.tenant, tenant), isNull(pulls.closedAt), isNotNull(pulls.number), inArray(drafts.state, ['open', 'review', 'approved'])))
  if (waiting.length === 0) return []
  const find = async (): Promise<Draft[]> => {
    const at = await keptFor({ tenant })
    if (!at) return []
    const found = await eachOf(waiting, async ({ pull, draft }) => {
      await look(at, pull)
      const now = await pullOf(tenant, pull.draft)
      // Built from the branch itself, where somebody had a host serve that; or from what it was merged into.
      if (!now?.mergedAt || !now.mergeCommit || !(at.kept.commit === now.head || (await at.hub.includes(at.kept.commit, now.mergeCommit)))) return []
      // Merged there while somebody went on writing here: what they wrote since is a change of its own, to what is in force now.
      if (draft.state === 'open' && draft.updatedAt > now.mergedAt) {
        await database.delete(pulls).where(where(tenant, draft.id))
        return []
      }
      return [{ draft, mergedAt: now.mergedAt }]
    })
    return found
      .flat()
      .sort((a, b) => b.mergedAt.getTime() - a.mergedAt.getTime())
      .map(({ draft }) => draft)
  }
  try {
    return await Promise.race([find(), new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('GitHub took too long')), PATIENCE_MS).unref())])
  } catch (error) {
    console.warn(`[procedure] what became of ${waiting.length} pull requests could not be found out for ${tenant}`, error)
    return []
  }
}

/** They are in force now, with the version a deployment made. */
export const arrived = async (executor: Executor, tenant: string, ids: readonly string[]): Promise<void> => {
  if (ids.length === 0) return
  await executor
    .update(drafts)
    .set({ state: 'adopted', working: null, editors: [], updatedAt: sql`now()` })
    .where(and(eq(drafts.tenant, tenant), inArray(drafts.id, [...ids])))
}
