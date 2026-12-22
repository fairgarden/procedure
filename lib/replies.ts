import { and, eq } from 'drizzle-orm'
import { findingsIn, onlyText, onlyTextIn, type OnlyText } from './agent/findings.ts'
import { overwritten, ReplyError, withReply, type Reply } from './agent/reply.ts'
import { db } from './db.ts'
import { readTree } from './documents.ts'
import { DraftError, draftHandbook, editDraft, findDraft, finishedAs, isFinished, type Draft } from './drafts.ts'
import { writeFiles } from './documents.ts'
import { check, type Report } from './handbook/checks.ts'
import { changedFiles, digestOf, filesOf, treeOf, type Tree } from './handbook/files.ts'
import type { Handbook } from './handbook/model.ts'
import { standingOf, worksOn } from './people.ts'
import { agentReplies, objects } from './schema.ts'

/**
 * What an AI agent gives back for a draft. An agent never writes here: it
 * gives whoever asked it some JSON, which they paste, look over as a change
 * to the draft, and put in themselves. Every rule for changing a draft, and
 * for what a draft then takes, is as if they had typed it.
 */

/** Which state some documents are in, for telling one from another. */
export const stateOf = (handbook: Handbook): string => digestOf(treeOf(filesOf(handbook)))

/**
 * Keep the draft as an agent is about to see it, and answer what it is to say
 * it was written from. By that, what comes back can be told from what others
 * have changed meanwhile. Only a list of files that are kept already, under a
 * digest of itself, so the same state is kept once.
 */
export const keepSeen = async (tenant: string, handbook: Handbook): Promise<string> => {
  const database = await db()
  const tree = await writeFiles(database, tenant, filesOf(handbook))
  const base = digestOf(tree)
  await database.insert(objects).values({ tenant, hash: base, content: tree }).onConflictDoNothing()
  return base
}

const isTree = (content: unknown): content is Tree =>
  content !== null && typeof content === 'object' && Object.hasOwn(content, 'organization.json') && Object.values(content).every((hash) => typeof hash === 'string')

/** The draft as an agent saw it, by what it says it was written from. Undefined when it does not say, or says something else. */
const seenAs = async (tenant: string, base: string | undefined): Promise<Handbook | undefined> => {
  if (!base) return undefined
  const database = await db()
  const [kept] = await database.select().from(objects).where(and(eq(objects.tenant, tenant), eq(objects.hash, base)))
  return kept && isTree(kept.content) ? readTree(database, tenant, kept.content) : undefined
}

const mine = (tenant: string, draft: string, person: string) => and(eq(agentReplies.tenant, tenant), eq(agentReplies.draft, draft), eq(agentReplies.person, person))

/** Keep a reply for whoever pasted it to look over, in place of any before it. Throws `ReplyError` for one that cannot be put in this draft. */
export const keepReply = async (tenant: string, id: string, by: string, reply: Reply): Promise<void> => {
  const draft = await findDraft(tenant, id)
  if (!draft) throw new DraftError('not_found')
  if (isFinished(draft)) throw finishedAs(draft)
  if (!worksOn(await standingOf(tenant, by), draft)) throw new DraftError('not_allowed')
  const handbook = await draftHandbook(draft)
  if (changedFiles(treeOf(filesOf(handbook)), treeOf(filesOf(withReply(handbook, reply)))).length === 0) throw new DraftError('nothing_changed')
  await (await db())
    .insert(agentReplies)
    .values({ tenant, draft: id, person: by, reply })
    .onConflictDoUpdate({ target: [agentReplies.tenant, agentReplies.draft, agentReplies.person], set: { reply, createdAt: new Date() } })
}

export interface Weighed {
  reply: Reply
  /** The draft as it is, and with the reply in it. */
  before: Handbook
  after: Handbook
  /** The state that `before` is in: what somebody looking at this has seen. */
  state: string
  /** What the checks say of it, tried out. */
  report: Report
  /** What it wrote that no program can go by. */
  bare: OnlyText[]
  /** Everything that has to be put right, for the agent. */
  findings: string[]
  /** What somebody has changed since the agent saw it, and this would write over. Undefined when it cannot be told. */
  over: { path: string; title: string }[] | undefined
}

export const hasReply = async ({ tenant, id }: Draft, person: string): Promise<boolean> => {
  const found = await (await db()).select({ draft: agentReplies.draft }).from(agentReplies).where(mine(tenant, id, person))
  return found.length > 0
}

/** With a reply in it; or undefined, where the draft has come to be one that it cannot go in, such as by following a parent whose rule it changes. */
const stillWith = (handbook: Handbook, reply: Reply): Handbook | undefined => {
  try {
    return withReply(handbook, reply)
  } catch (error) {
    if (error instanceof ReplyError) return undefined
    throw error
  }
}

/** What somebody has to look over, and what it would do to the draft as it is now. Undefined when there is nothing. */
export const replyFor = async (draft: Draft, person: string): Promise<Weighed | undefined> => {
  const { tenant } = draft
  const [kept] = await (await db()).select().from(agentReplies).where(mine(tenant, draft.id, person))
  if (!kept) return undefined
  const { reply } = kept
  const before = await draftHandbook(draft)
  const after = stillWith(before, reply)
  if (!after) {
    await dropReply(tenant, draft.id, person)
    return undefined
  }
  const [{ report }, seen] = await Promise.all([check(after), seenAs(tenant, reply.base)])
  return { reply, before, after, state: stateOf(before), report, bare: onlyText(after, before), findings: [...findingsIn(report, after), ...onlyTextIn(after, before)], over: seen && overwritten(seen, before, after) }
}

export const dropReply = async (tenant: string, id: string, by: string): Promise<void> => {
  await (await db()).delete(agentReplies).where(mine(tenant, id, by))
}

/** Put it in the draft, if the draft is still as they saw it beside it. */
export const putIn = async (tenant: string, id: string, by: string, state: string): Promise<void> => {
  const [kept] = await (await db()).select().from(agentReplies).where(mine(tenant, id, by))
  if (!kept) throw new DraftError('not_found')
  await editDraft(tenant, id, by, (handbook) => {
    if (stateOf(handbook) !== state) throw new DraftError('changed_meanwhile')
    const after = withReply(handbook, kept.reply)
    if (!after.checklist) delete handbook.checklist
    Object.assign(handbook, after)
  })
  await dropReply(tenant, id, by)
}
