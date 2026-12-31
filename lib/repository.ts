import { createHash } from 'node:crypto'
import { and, eq, isNull, lt, max, or, sql } from 'drizzle-orm'
import { builtBundle, builtDocuments, organizationOf, type BuiltDocuments, type OrganizationDocuments } from './built.ts'
import { keepBundle } from './bundles.ts'
import { db, type Executor } from './db.ts'
import { asReadHere, draftId, findCommit, handbookAt, latestAdoption, writeCommit, writeFiles, type Adoption } from './documents.ts'
import { check, type Report } from './handbook/checks.ts'
import { canonical, filesOf, handbookOf, REPOSITORY } from './handbook/files.ts'
import type { Handbook, Repository } from './handbook/model.ts'
import { canCompile } from './handbook/opa.ts'
import { asRepository, hasOwnAdditions, withoutRepository, withRepository } from './handbook/repository.ts'
import { problemsIn, type Problem } from './handbook/structure.ts'
import { BY_REPOSITORY, speaksForSite } from './propose.ts'
import { arrived, builtInto } from './pulls.ts'
import { adoptions, drafts, objects } from './schema.ts'
import { tellSigners } from './telling.ts'

/**
 * Putting the documents a deployment brings in force on its site: what an
 * organization keeps in its repository, beside whatever it has adopted here.
 *
 * Each deployment that brings other documents than the last makes the next
 * version, as an adoption does: so there is one history, with a number for
 * each version, whichever way it came. It is made the first time anybody opens
 * the site, once; and by the later of two deployments, so one that is on its
 * way out, or is brought back, never undoes what a later one brought.
 *
 * What was adopted here stays, checked and compiled together with what came.
 * Where the two no longer fit, as when a rule here goes by one that is gone
 * from the repository, the repository's are in force by themselves, and what
 * was adopted here is put in a draft for somebody to fit to them again.
 */

export { BY_REPOSITORY }
const CHANGED = 'Changed in the repository'
const SET_ASIDE = 'Adopted here, to fit to what changed in the repository'
const SET_ASIDE_WHY =
  'These were in force, and the documents in the repository have changed so that they no longer work together. Put right what the checks say, or take it out, and adopt the rest again.'

/** What the version in force has of the repository's: which deployment's, without reading the rest of it. */
const recordedIn = async (executor: Executor, tenant: string, latest: Adoption | undefined): Promise<Repository | undefined> => {
  const hash = (await findCommit(executor, tenant, latest?.commit ?? null))?.tree[REPOSITORY]
  if (hash === undefined) return undefined
  const [kept] = await executor.select().from(objects).where(and(eq(objects.tenant, tenant), eq(objects.hash, hash)))
  return kept?.content as Repository | undefined
}

/** Whether what is in force is what this deployment brings, or a later one brought; and whether this is the last that did. */
const isUpToDate = async (tenant: string, latest: Adoption | undefined, built: BuiltDocuments, given: OrganizationDocuments | undefined): Promise<boolean> => {
  const database = await db()
  const recorded = await recordedIn(database, tenant, latest)
  const [seen] = await database.select({ builtAt: max(adoptions.builtAt) }).from(adoptions).where(eq(adoptions.tenant, tenant))
  const at = new Date(built.builtAt)
  const last = Math.max(seen?.builtAt?.getTime() ?? 0, recorded ? Date.parse(recorded.builtAt) : 0)
  if (recorded?.digest !== given?.digest) return last >= at.getTime()
  // The same documents, from a later deployment: one from before it does not bring back its own.
  if (latest && last < at.getTime())
    await database
      .update(adoptions)
      .set({ builtAt: at })
      .where(and(eq(adoptions.tenant, tenant), eq(adoptions.number, latest.number), or(isNull(adoptions.builtAt), lt(adoptions.builtAt, at))))
  return true
}

interface Prepared {
  handbook: Handbook
  bundle: string | null
  /** What was adopted here and does not fit any more, with the rest. */
  apart?: Handbook
}

/** Compile what will be in force, and check that it holds. Undefined where there is nothing here to compile with. */
const prepare = async (tenant: string, current: Handbook, built: BuiltDocuments, given: OrganizationDocuments | undefined, latest: Adoption | undefined): Promise<Prepared | undefined> => {
  // The same documents as before, and now the site's own.
  if (!given) return { handbook: withoutRepository(current), bundle: latest?.bundle ?? null }
  const from = { handbook: given.handbook, digest: given.digest, builtAt: built.builtAt, ...(given.url ? { url: given.url } : {}) }
  const merged = handbookOf(filesOf(withRepository(current, from)))

  const alone = async (): Promise<Prepared> => {
    const { bundle } = given
    const archive = bundle && builtBundle(bundle.digest)
    if (bundle && (!archive || createHash('sha256').update(archive).digest('hex') !== bundle.digest)) throw new Error(`The compiled policy ${bundle.digest.slice(0, 12)} this site was built with is missing`)
    return { handbook: handbookOf(filesOf(asRepository(from))), bundle: bundle && archive ? await keepBundle(tenant, { archive, ...bundle }) : null }
  }
  // Compiled and tested as the site was built, with nothing here to add to it.
  if (!hasOwnAdditions(merged)) return { ...(await alone()), handbook: merged }

  if (!(await canCompile())) return undefined
  const { report, compiled } = await check(merged)
  if (report.holds && !(await brokenBy(report, given.handbook))) return { handbook: merged, bundle: compiled ? await keepBundle(tenant, compiled) : null }
  return { ...(await alone()), apart: merged }
}

/** Whether these checks stop at anything that the repository's documents, by themselves, do not stop at too. */
const brokenBy = async ({ passed, problems }: Report, theirs: Handbook): Promise<boolean> => {
  if (passed) return false
  const said = (problem: Problem) => canonical(problem)
  const known = new Set(problemsIn(theirs).map(said))
  return problems.some((problem) => problem.level === 'error' && !known.has(said(problem)))
}

const bring = async (tenant: string, built: BuiltDocuments, given: OrganizationDocuments | undefined): Promise<'done' | 'moved' | 'elsewhere'> => {
  const database = await db()
  const latest = await latestAdoption(database, tenant)
  if (await isUpToDate(tenant, latest, built, given)) return 'done'
  const before = await handbookAt(database, tenant, latest?.commit ?? null)
  // Outside the transaction: compiling takes a moment, and holds nothing up.
  const prepared = await prepare(tenant, before, built, given, latest)
  if (!prepared) return 'elsewhere'
  // What a meeting decided can have waited for this, and has a draft from now on: that takes compiling too. Loaded once it is asked for, since it works with what is in force itself.
  const { begin, dueIn, oneAtATime, settle } = await import('./in-turn.ts')
  const after = await asReadHere(tenant, structuredClone(prepared.handbook))
  if ((await dueIn(database, tenant, after)).length > 0 && !(await canCompile())) return 'elsewhere'
  // Drafted here and merged there: the version is that draft's, if this is what it came to.
  const [draft, ...others] = given ? await builtInto(tenant) : []

  let begun = 0
  const came = await database.transaction(async (tx) => {
    // The lock an adoption takes: whichever comes second finds that what is in force has moved.
    await oneAtATime(tx, tenant)
    const now = await latestAdoption(tx, tenant)
    if (now?.commit !== latest?.commit) return 'moved' as const
    await settle(tx, tenant)
    const said = { author: draft?.approvedBy ?? BY_REPOSITORY, message: draft?.title ?? CHANGED }
    const commit = await writeCommit(tx, tenant, {
      ...said,
      tree: await writeFiles(tx, tenant, filesOf(prepared.handbook)),
      parents: [latest?.commit, draft?.head].filter((parent): parent is string => Boolean(parent)),
      bundle: prepared.bundle,
    })
    await arrived(tx, tenant, [draft, ...others].flatMap((one) => one?.id ?? []))
    // Every version has the draft it came from, which this one never was: only its name, for a list of them.
    const from = draft ?? { tenant, id: draftId(), title: CHANGED, author: BY_REPOSITORY, kind: 'repository' as const, state: 'adopted' as const }
    if (!draft) await tx.insert(drafts).values({ ...from, head: commit.id, base: latest?.commit ?? null })
    await tx.insert(adoptions).values({ tenant, number: (latest?.number ?? 0) + 1, commit: commit.id, draft: from.id, bundle: prepared.bundle, adoptedBy: said.author, builtAt: new Date(built.builtAt) })
    await tellSigners(tx, tenant, await handbookAt(tx, tenant, latest?.commit ?? null), prepared.handbook)
    if (prepared.apart) {
      const apart = await writeCommit(tx, tenant, {
        ...said,
        author: BY_REPOSITORY,
        message: SET_ASIDE,
        tree: await writeFiles(tx, tenant, filesOf(prepared.apart)),
        parents: [commit.id],
        bundle: null,
      })
      await tx.insert(drafts).values({ tenant, id: draftId(), title: SET_ASIDE, summary: SET_ASIDE_WHY, author: BY_REPOSITORY, groups: ['officers', 'board', 'executive'], head: apart.id, base: commit.id })
    }
    begun = await begin(tx, tenant, after)
    return 'done' as const
  })
  if (came === 'done' && begun > 0) await (await import('./meeting-decisions.ts')).carryBegun(tenant)
  return came
}

/** Told once in a process: nothing but another deployment changes the answer, and that is another process. */
const upToDate = new Map<string, string>()
/** One that failed is tried again, but not by every request meanwhile. */
const failed = new Map<string, number>()
const TRY_AGAIN_MS = 30_000
const under = new Map<string, Promise<boolean>>()

/**
 * Have the documents this deployment brings in force on a site, if they are
 * not. False where that takes compiling, and there is nothing here to do it
 * with: a page asks another part of the service (`deliveries.ts`). It never
 * keeps anybody from reading what is in force already.
 */
export const bringRepository = async (tenant: string): Promise<boolean> => {
  if (!speaksForSite()) return true
  if (Date.now() - (failed.get(tenant) ?? 0) < TRY_AGAIN_MS) return true
  const running = under.get(tenant)
  if (running) return running
  const work = (async () => {
    const built = await builtDocuments()
    if (!built || upToDate.get(tenant) === built.builtAt) return true
    const given = organizationOf(built, tenant)
    for (let tries = 0; tries < 5; tries += 1) {
      const came = await bring(tenant, built, given)
      if (came === 'elsewhere') return false
      if (came === 'done') {
        upToDate.set(tenant, built.builtAt)
        return true
      }
    }
    throw new Error('what is in force kept changing')
  })()
    .catch((error: unknown) => {
      failed.set(tenant, Date.now())
      console.error(`[procedure] the documents this site was built with could not be put in force on ${tenant}`, error)
      return true
    })
    .finally(() => under.delete(tenant))
  under.set(tenant, work)
  return work
}
