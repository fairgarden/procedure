import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import type { Reply } from './agent/reply.ts'
import type { Report } from './handbook/checks.ts'
import type { Tree } from './handbook/files.ts'
import type { AdHocKind, GroupRef } from './groups.ts'

/**
 * The procedure database. `pnpm db:generate` writes the next migration into
 * drizzle/ from this. Tables are prefixed `procedure_` so this can share a
 * database with the other services. Free of other imports but types:
 * drizzle-kit loads it on its own.
 *
 * Every row belongs to a tenant: the hostname of the site it was made on. It
 * leads every primary key and every index that finds a tenant's rows, so one
 * tenant's lookups never touch another's.
 *
 * What an organization writes is kept the way git keeps files. `objects` are
 * the files, by a digest of what is in them; a `commit` is every file at one
 * moment, by theirs, and the commit before it; `adoptions` are the main branch,
 * each the next version in force; and a `draft` is a branch off it.
 */

/** The tenant a row belongs to: its site's hostname, lowercase. */
const tenant = () => text('tenant').notNull()
const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()

/**
 * Someone who has signed in here, keyed by the `sub` the id service gives
 * them, which keeps who they are. Their name is kept so a page can say who
 * wrote or approved something.
 */
export const people = pgTable(
  'procedure_people',
  {
    tenant: tenant(),
    sub: text('sub').notNull(),
    /** As of their last sign-in, and only ever one they have verified. */
    email: text('email'),
    name: text('name'),
    /** A member in good standing, as the members service said at their last sign-in: one of the membership. */
    member: boolean('member').notNull().default(false),
    /**
     * The positions and groups another service says they have, as of their last
     * sign-in and in its words: "Secretary", `tool-committee`. What each means
     * here is the documents' to say: see `positions.ts`.
     */
    roles: jsonb('roles').$type<string[]>().notNull().default([]),
    createdAt: created(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.sub] }), index('procedure_people_email').on(table.tenant, table.email)]
)

/** Groups that are in no document: a task force until it is done, a working group for as long as something needs looking after. Who is in one is another service's to say. */
export const adHocGroups = pgTable(
  'procedure_groups',
  {
    tenant: tenant(),
    /** Made from its name, for the service that assigns people to know it by. */
    id: text('id').notNull(),
    kind: text('kind').$type<AdHocKind>().notNull(),
    name: text('name').notNull(),
    /** What it was asked to do. */
    purpose: text('purpose'),
    createdBy: text('created_by').notNull(),
    createdAt: created(),
    /** Its work is done: it changes nothing more, and is still named where it did. */
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] })]
)

/** One file, named by a digest of what is in it: written once, never changed. */
export const objects = pgTable(
  'procedure_objects',
  {
    tenant: tenant(),
    hash: text('hash').notNull(),
    content: jsonb('content').$type<unknown>().notNull(),
    createdAt: created(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.hash] })]
)

/** Every file at one moment, who saved it and why, named by a digest of all that. */
export const commits = pgTable(
  'procedure_commits',
  {
    tenant: tenant(),
    id: text('id').notNull(),
    /** Each file's digest, by its path. */
    tree: jsonb('tree').$type<Tree>().notNull(),
    /** The one before it; and for an adoption or a catching up, the one it brought in. */
    parents: jsonb('parents').$type<string[]>().notNull(),
    author: text('author').notNull(),
    /** Everyone who wrote some of it since the version before, whoever saved it. */
    contributors: jsonb('contributors').$type<string[]>().notNull().default([]),
    /** Which group it was saved for, when it was one. */
    group: text('group_ref').$type<GroupRef>(),
    message: text('message').notNull(),
    /** The policies in it, compiled; none when it has none to compile. */
    bundle: text('bundle'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] })]
)

/**
 * A compiled policy bundle, in storage under its digest: what is fetched is
 * checked against it before it is run.
 */
export const bundles = pgTable(
  'procedure_bundles',
  {
    tenant: tenant(),
    /** SHA-256 of the archive, in hex. */
    digest: text('digest').notNull(),
    /** The policy's own revision, as its manifest has it. */
    revision: text('revision').notNull(),
    /** Where it is in storage. */
    key: text('key').notNull(),
    size: integer('size').notNull(),
    createdAt: created(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.digest] })]
)

export const DRAFT_STATES = ['open', 'review', 'adopted', 'closed'] as const
export type DraftState = (typeof DRAFT_STATES)[number]

/**
 * What the app started a draft for: `updates`, to take in what has been
 * improved; `checklist`, from an item of the checklist, named for what it
 * settles of it until somebody names it themselves.
 */
export type DraftKind = 'updates' | 'checklist'

/** A proposed change: a branch off the version in force. */
export const drafts = pgTable(
  'procedure_drafts',
  {
    tenant: tenant(),
    id: text('id').notNull(),
    title: text('title').notNull(),
    /** Why, for whoever reviews it. */
    summary: text('summary'),
    author: text('author').notNull(),
    /** Who else works on it: everyone in these, as they are now. */
    groups: jsonb('groups').$type<GroupRef[]>().notNull().default([]),
    state: text('state').$type<DraftState>().notNull().default('open'),
    /** Its last saved version; the version in force it started from until there is one. Null off a blank slate. */
    head: text('head'),
    /** The version in force it started from, or last caught up with. Null off a blank slate. */
    base: text('base'),
    /** What has been edited since `head` and not saved as a version yet. */
    working: jsonb('working').$type<Tree>(),
    /** Who has edited it since `head`. */
    editors: jsonb('editors').$type<string[]>().notNull().default([]),
    /** When it was last put in front of reviewers. */
    reviewAt: timestamp('review_at', { withTimezone: true }),
    /** The version last put in front of the members, and since when they have had notice of it. */
    announcedCommit: text('announced_commit'),
    announcedAt: timestamp('announced_at', { withTimezone: true }),
    /** The one announced before it, if it has been changed since. */
    priorCommit: text('prior_commit'),
    priorAt: timestamp('prior_at', { withTimezone: true }),
    /** The officer who said the change since goes no further than what was announced, so that its notice still counts. */
    scopeBy: text('scope_by'),
    /** The day it takes effect, if it says one: it is put into force no sooner. */
    effectiveOn: date('effective_on', { mode: 'string' }),
    /** What it was started for, where the app started it for something: `updates`, to take in what has been improved in the questions and examples. */
    kind: text('kind').$type<DraftKind>(),
    createdAt: created(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('procedure_drafts_state').on(table.tenant, table.state, table.updatedAt.desc()),
  ]
)

export type Draft = typeof drafts.$inferSelect

/**
 * What somebody's AI agent gave back for a draft, until they have looked it
 * over and put it in, or thrown it away: theirs alone, and one at a time. Once
 * it is in the draft it is a change like any other.
 */
export const agentReplies = pgTable(
  'procedure_agent_replies',
  {
    tenant: tenant(),
    draft: text('draft').notNull(),
    person: text('person').notNull(),
    reply: jsonb('reply').$type<Reply>().notNull(),
    createdAt: created(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.draft, table.person] })]
)

/**
 * What has been improved in a basic of the bylaws or an example, that a group
 * chose not to have: so that it is not offered again, until there is something
 * newer still. A note about what to show, and no change to any rule, so it is
 * the site's and kept here rather than in the documents. See `updates.ts`.
 */
export const keptUpdates = pgTable(
  'procedure_kept_updates',
  {
    tenant: tenant(),
    /** What was offered, by `keyOf`: where it is and what it would have been, or which question. */
    key: text('key').notNull(),
    keptBy: text('kept_by').notNull(),
    createdAt: created(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.key] })]
)

/** The versions in force, one after another: the last is the one now. */
export const adoptions = pgTable(
  'procedure_adoptions',
  {
    tenant: tenant(),
    /** 1, 2, 3: two adoptions at once cannot both be the next. */
    number: integer('number').notNull(),
    commit: text('commit').notNull(),
    draft: text('draft').notNull(),
    bundle: text('bundle'),
    adoptedBy: text('adopted_by').notNull(),
    adoptedAt: timestamp('adopted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.number] }),
    uniqueIndex('procedure_adoptions_commit').on(table.tenant, table.commit),
  ]
)

/** One run of the checks: a draft's saved version, as it would be on top of a version in force. */
export const checkRuns = pgTable(
  'procedure_check_runs',
  {
    tenant: tenant(),
    id: text('id').notNull(),
    draft: text('draft').notNull(),
    head: text('head').notNull(),
    /** The version in force it was checked against; empty for a blank slate. */
    base: text('base').notNull(),
    passed: boolean('passed').notNull(),
    report: jsonb('report').$type<Report>().notNull(),
    createdAt: created(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('procedure_check_runs_draft').on(table.tenant, table.draft, table.createdAt.desc()),
  ]
)

export const VERDICTS = ['approve', 'changes', 'comment'] as const
export type Verdict = (typeof VERDICTS)[number]

/** What someone said about a draft, as it was at one saved version: a later one has to be approved again. */
export const reviews = pgTable(
  'procedure_reviews',
  {
    tenant: tenant(),
    id: text('id').notNull(),
    draft: text('draft').notNull(),
    commit: text('commit').notNull(),
    person: text('person').notNull(),
    verdict: text('verdict').$type<Verdict>().notNull(),
    body: text('body'),
    createdAt: created(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('procedure_reviews_draft').on(table.tenant, table.draft, table.createdAt),
  ]
)

/** A vote of the members on one saved version of a draft, as it was counted and by whom it was written down. */
export const votes = pgTable(
  'procedure_votes',
  {
    tenant: tenant(),
    draft: text('draft').notNull(),
    commit: text('commit').notNull(),
    heldOn: date('held_on', { mode: 'string' }).notNull(),
    inFavor: integer('in_favor').notNull(),
    against: integer('against').notNull(),
    abstained: integer('abstained').notNull(),
    /** How many could have voted. */
    entitled: integer('entitled').notNull(),
    /** Where the minutes are. */
    minutes: text('minutes'),
    recordedBy: text('recorded_by').notNull(),
    createdAt: created(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.draft, table.commit] })]
)

/**
 * The keys this service signs in to a site's id service with: one set for each
 * site, so it is somebody else on every one. Each is encrypted with a key made
 * from `FG_PROCEDURE_SECRET`; the half of it anyone may have is published at
 * /auth/jwks. See `client-keys.ts`.
 */
export const clientKeys = pgTable(
  'procedure_client_keys',
  {
    tenant: tenant(),
    kid: text('kid').notNull(),
    /** A compact JWE: the private JWK. */
    sealed: text('sealed').notNull(),
    /** Which `FG_PROCEDURE_SECRET` it is sealed with, as `secretId` names them. */
    sealedWith: text('sealed_with').notNull(),
    /** Asked to be replaced before its time: `pnpm keys rotate`. The next one is made when it is next looked at. */
    due: boolean('due').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.kid] }),
    // For sealing again what a secret on its way out sealed, whichever tenant it belongs to.
    index('procedure_client_keys_sealed_with').on(table.sealedWith),
  ]
)

/**
 * What whoever runs this deployment had it do, each with an
 * `FG_OPERATOR_TOKEN` that works once. Of the deployment rather than a tenant.
 */
export const operations = pgTable('procedure_operations', {
  /** SHA-256 of the token, which is how it is known to be used up. */
  token: text('token').primaryKey(),
  /** What was done, in words. */
  operation: text('operation').notNull(),
  performedAt: timestamp('performed_at', { withTimezone: true }).notNull().defaultNow(),
})

