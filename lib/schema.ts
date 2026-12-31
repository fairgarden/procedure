import { sql } from 'drizzle-orm'
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import type { Reply } from './agent/reply.ts'
import type { BuiltBundle } from './built.ts'
import type { Approved, DecisionSpec, Meeting } from './decision-spec.ts'
import type { About } from './emails.ts'
import type { Report } from './handbook/checks.ts'
import type { Tree } from './handbook/files.ts'
import type { Needed } from './handbook/for-repository.ts'
import type { Handbook } from './handbook/model.ts'
import type { AdHocKind, GroupRef } from './groups.ts'
import type { Lines } from './lines.ts'
import type { RevocationKind } from './revocations.ts'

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

/** What this service keeps of what the id service says of somebody. */
export type KeptClaim = 'name' | 'email' | 'membership'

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
    /** Only ever one they have verified. */
    email: text('email'),
    /** The last they shared: it stays where they share none any more, since what they wrote is still somebody's. */
    name: text('name'),
    /** A member in good standing, as the members service said at their last sign-in: one of the membership. */
    member: boolean('member').notNull().default(false),
    /** Somebody from outside who helps the group: they read what a member does and write drafts, and are on nothing. */
    advisor: boolean('advisor').notNull().default(false),
    /**
     * The positions and groups another service says they have, as of their last
     * sign-in and in its words: "Secretary", `tool-committee`. What each means
     * here is the documents' to say: see `positions.ts`.
     */
    roles: jsonb('roles').$type<string[]>().notNull().default([]),
    /** When the id service last told of each of these, by its own clock, in milliseconds: an older word on one is not taken. */
    told: jsonb('told').$type<Partial<Record<KeptClaim, number>>>().notNull().default({}),
    /** When somebody goes who never came in: they are here only for what an event said of them, for a session of theirs to go by. */
    forgetAt: timestamp('forget_at', { withTimezone: true }),
    createdAt: created(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.sub] }),
    index('procedure_people_email').on(table.tenant, table.email),
    index('procedure_people_assigned').on(table.tenant).where(sql`${table.roles} <> '[]'::jsonb`),
    index('procedure_people_forget').on(table.tenant, table.forgetAt).where(sql`${table.forgetAt} is not null`),
  ]
)

/**
 * What is over before its time. A session is a cookie, which nobody can take
 * back, so what ends one is here for as long as it could still be shown. What
 * each kind is, and who says so, is in `revocations.ts`.
 */
export const revocations = pgTable(
  'procedure_revocations',
  {
    tenant: tenant(),
    kind: text('kind').$type<RevocationKind>().notNull(),
    /** Which session, which sign-in, or whose. */
    id: text('id').notNull(),
    /** For what is somebody's: only what is from before then. */
    before: timestamp('before', { withTimezone: true }),
    /** From then on it covers nothing that could still be shown, and goes. */
    until: timestamp('until', { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.kind, table.id] }), index('procedure_revocations_until').on(table.tenant, table.until)]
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

/**
 * `approved` is one that everybody it takes has agreed to and that changes
 * what the repository has: it is in force once the site has been built with
 * it, and nobody works on it meanwhile. See `pulls.ts`.
 */
export const DRAFT_STATES = ['open', 'review', 'approved', 'adopted', 'closed'] as const
export type DraftState = (typeof DRAFT_STATES)[number]

/**
 * What the app started a draft for: `updates`, to take in what has been
 * improved; `checklist`, from an item of the checklist, named for what it
 * settles of it until somebody names it themselves; `repository`, for a
 * version that came with a deployment, which nobody drafted here; `signatures`,
 * for one that writes down who has signed what was already adopted.
 */
export type DraftKind = 'updates' | 'checklist' | 'repository' | 'signatures'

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
    /** The committees it was referred to by another, which work on it too: see `referrals.ts`. */
    referrals: jsonb('referrals').$type<Referral[]>().notNull().default([]),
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
    /** The officer who said that everybody was told of it in another way, where the email to them could not go. */
    toldBy: text('told_by'),
    /** How many members that email could not be sent to, once it was to the others: they are to be told in another way. */
    unreached: integer('unreached'),
    /** The version that the officers were last told is ready for one of them to adopt. */
    readyTold: text('ready_told'),
    /** The day it takes effect, if it says one: it is put into force no sooner. */
    effectiveOn: date('effective_on', { mode: 'string' }),
    /** The officer who put it into force, where the repository has yet to have it. */
    approvedBy: text('approved_by'),
    /** What it was started for, where the app started it for something: `updates`, to take in what has been improved in the questions and examples. */
    kind: text('kind').$type<DraftKind>(),
    /** The app that wrote it for its author, who let it, and the standard whose policy it changes: see `apps.ts`. */
    via: jsonb('via').$type<{ app: string; standard: string }>(),
    /** The votes on it that a service told, and then that there were none after all: one that was held up on the way is not written down again. */
    takenBack: jsonb('taken_back').$type<TakenBack[]>().notNull().default([]),
    createdAt: created(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('procedure_drafts_state').on(table.tenant, table.state, table.updatedAt.desc()),
  ]
)

export type Draft = typeof drafts.$inferSelect

/** A vote at a meeting that was none after all, by the last that was told of it. */
export interface TakenBack {
  /** Which meeting it was. Not there of one that an officer took out, which somebody had written down by hand. */
  meeting?: Meeting
  heldOn: string
  minutes: string | null
  /** 0 where a decision was taken back, and the vote with it: those have revisions of their own. */
  revision: number
  /** The service that told so, or the officer who did. */
  by?: string
  /** Where it stood: the version it was on, and when it was taken back. Not there of one that never came. */
  commit?: string
  at?: string
  /** When another organization agreed to a version, which an officer had written down beside that vote: it is so still. */
  agreed?: { commit: string; on: string }
}

/**
 * A draft that every member has yet to be sent an email about, since they vote
 * on it: of the version there is now, and none before that. It is gone once it
 * was sent, which is when their notice begins, and once nobody is to be told of
 * that version any more: see `notices.ts`.
 */
export const notices = pgTable(
  'procedure_notices',
  {
    tenant: tenant(),
    draft: text('draft').notNull(),
    commit: text('commit').notNull(),
    /** This one, and none that is written for the same draft after it. */
    id: uuid('id').notNull().defaultRandom(),
    /** Put in review on a preview, which can share this database with the site: only a preview has it sent. */
    preview: boolean('preview').notNull().default(false),
    attempts: integer('attempts').notNull().default(0),
    nextAt: timestamp('next_at', { withTimezone: true }).notNull(),
    /** Some of them may have it by now. */
    begun: boolean('begun').notNull().default(false),
    /** They may have been sent one of a version before this. */
    again: boolean('again').notNull().default(false),
    /** It can't be sent to anybody, and is not tried again: an officer sees to it. */
    failed: boolean('failed').notNull().default(false),
    /** When it was tried first. */
    triedAt: timestamp('tried_at', { withTimezone: true }),
    /** It was asked for once more, a good while after that, and has still not gone to all of them. */
    overdue: boolean('overdue').notNull().default(false),
    /** How many of them have theirs on paper, as a letter that nobody has mailed yet: everybody's notice waits for it. */
    letters: integer('letters').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.draft] }), index('procedure_notices_next').on(table.nextAt)]
)

/**
 * What somebody has yet to be sent an email about: what it is about, and none
 * of what it says, which is written as it goes. It is gone once the service
 * that delivers email has it, and after three days: see `emails.ts`.
 */
export const emails = pgTable(
  'procedure_emails',
  {
    tenant: tenant(),
    /** What the service that delivers it knows it by, so that none goes twice. */
    id: uuid('id').notNull().defaultRandom(),
    sub: text('sub').notNull(),
    about: jsonb('about').$type<About>().notNull(),
    /** Brought about on a preview, as with a notice. */
    preview: boolean('preview').notNull().default(false),
    attempts: integer('attempts').notNull().default(0),
    nextAt: timestamp('next_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('procedure_emails_next').on(table.tenant, table.nextAt)]
)

/** One committee leaves a draft to another. */
export interface Referral {
  from: string
  to: string
  /** Who wrote it down. */
  by: string
  /** When, as ISO 8601. */
  at: string
}

/**
 * Whom somebody lets write drafts for them: an app of the group's that they
 * look after, and only of the policies it goes by that they were shown, by
 * their standards. It is theirs to stop at any time: see `apps.ts`.
 */
export const appGrants = pgTable(
  'procedure_app_grants',
  {
    tenant: tenant(),
    sub: text('sub').notNull(),
    app: text('app').notNull(),
    standards: jsonb('standards').$type<string[]>().notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.sub, table.app] })]
)

/**
 * Where a draft that changes what the repository has is proposed there: a
 * branch, and a pull request from it. See `pulls.ts`. A change of which of a
 * parent's documents are gone by has one too, under `parent/<name>`, with no
 * draft of its own.
 */
export const pulls = pgTable(
  'procedure_pulls',
  {
    tenant: tenant(),
    /** The draft's id; or `parent/mlt`. */
    draft: text('draft').notNull(),
    /** `owner/name`: where another is configured, this one is no longer it. */
    repository: text('repository').notNull(),
    branch: text('branch').notNull(),
    /** The commit a site was built from that the branch starts from, or last took in; and a digest of the documents in it. */
    base: text('base').notNull(),
    digest: text('digest').notNull(),
    /** The branch's last commit of a saved version; and the last there is, which may be of what has been typed since. */
    saved: text('saved'),
    head: text('head'),
    /** The draft's documents as the branch has them, and what they were made of: nothing is sent again for the same. */
    documents: jsonb('documents').$type<Tree>(),
    madeOf: text('made_of'),
    /** What was adopted on the site, and what it changes does not hold without: none of it is sent until an officer says that this may be there as well, which is what is in `also`. */
    needs: jsonb('needs').$type<Needed[]>(),
    also: jsonb('also').$type<string[]>(),
    /** The pull request, once there is one: its number, its address, and what GitHub's other API calls it. */
    number: integer('number'),
    url: text('url'),
    node: text('node'),
    title: text('title'),
    /** Whether it is a draft there too, and nobody is asked to look at it yet. */
    draftThere: boolean('draft_there').notNull().default(false),
    /** For a parent's: the moment its documents are to be gone by as of. */
    asOf: timestamp('as_of', { withTimezone: true }),
    mergedAt: timestamp('merged_at', { withTimezone: true }),
    /** The commit it was merged as: a site is built with it, or is not. */
    mergeCommit: text('merge_commit'),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    /** What keeps it from going on, in GitHub's words or this one's; null while nothing does. */
    problem: text('problem'),
    /** Taken by one process at a time, until it is done or this has passed. */
    busyUntil: timestamp('busy_until', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.draft] })]
)

export type Pull = typeof pulls.$inferSelect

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
    /** The last deployment that brought what this one has of the repository's: a later one with the same documents makes no version of its own. */
    builtAt: timestamp('built_at', { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.number] }),
    uniqueIndex('procedure_adoptions_commit').on(table.tenant, table.commit),
  ]
)

/**
 * What each service that runs the policy was last told of it, and what it
 * said: see `deliveries.ts`. One row for each, on each site.
 */
export const policyDeliveries = pgTable(
  'procedure_policy_deliveries',
  {
    tenant: tenant(),
    /** What the deployment calls it: `members`. */
    service: text('service').notNull(),
    /** Where it was told. */
    url: text('url').notNull(),
    /** The version it said it has, and when that was adopted; null until it has one. */
    version: integer('version'),
    adoptedAt: timestamp('adopted_at', { withTimezone: true }),
    revision: text('revision'),
    /** The revision it was deployed with, as it said then. */
    deployed: text('deployed'),
    /** When it said so, and to which deployment of this service. */
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    deliveredBy: text('delivered_by'),
    /** Why it has not got what is in force: it could not be reached, or it said it never takes one. */
    problem: text('problem'),
    /** An organization's that follows this one: the version it goes by, and since when it has had another to look over. */
    goesBy: integer('goes_by'),
    waitingSince: timestamp('waiting_since', { withTimezone: true }),
    declined: boolean('declined').notNull().default(false),
    /** How many times in a row it has not worked, and when it is tried again: no sooner, by anybody. */
    attempts: integer('attempts').notNull().default(0),
    triedAt: timestamp('tried_at', { withTimezone: true }),
    nextAt: timestamp('next_at', { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.service] })]
)

/**
 * The documents of each organization this one follows, from its own service:
 * see `parents.ts`. The ones gone by here, as they were in force there at one
 * moment; and the newest there are, which somebody looks over first. One row
 * for each organization, on each site.
 */
export const parentDocuments = pgTable(
  'procedure_parent_documents',
  {
    tenant: tenant(),
    /** What the site calls it: `mlt`. */
    parent: text('parent').notNull(),
    url: text('url').notNull(),

    /** What is gone by here. None yet, or the site was built with them. */
    version: integer('version'),
    adoptedAt: timestamp('adopted_at', { withTimezone: true }),
    documents: jsonb('documents').$type<Handbook>(),
    bundle: jsonb('bundle').$type<BuiltBundle>(),
    digest: text('digest'),
    /** The moment the repository says to go by them as of, where it does. */
    asOf: timestamp('as_of', { withTimezone: true }),
    /** When that was settled here, and by whom. */
    takenAt: timestamp('taken_at', { withTimezone: true }),
    takenBy: text('taken_by'),

    /** The newest its service has told of. */
    latestVersion: integer('latest_version'),
    latestAdoptedAt: timestamp('latest_adopted_at', { withTimezone: true }),
    latestDocuments: jsonb('latest_documents').$type<Handbook>(),
    latestBundle: jsonb('latest_bundle').$type<BuiltBundle>(),
    latestDigest: text('latest_digest'),
    /** When it first adopted something that is not gone by here. */
    waitingSince: timestamp('waiting_since', { withTimezone: true }),

    /** Since when it has not been gone by, where it was once: that changed what is in effect here as much as going by it did. */
    leftAt: timestamp('left_at', { withTimezone: true }),
    /** When the documents of a moment were last asked for. */
    triedAt: timestamp('tried_at', { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.parent] })]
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

/**
 * What somebody said about particular lines of what a draft changes: a
 * paragraph of one part of it, or a run of them; or an answer to that. Each is
 * there as soon as it is posted, and stays whatever becomes of the draft, so
 * it keeps the lines it is on as they were then. See `lines.ts` and
 * `comments.ts`.
 */
export const comments = pgTable(
  'procedure_comments',
  {
    tenant: tenant(),
    id: text('id').notNull(),
    draft: text('draft').notNull(),
    /** The draft's `head` then, as a review has. Null where no version of it had been saved, off a blank slate. */
    commit: text('commit'),
    person: text('person').notNull(),
    body: text('body').notNull(),
    /** The comment it answers, which is on some lines: an answer has none of its own, and nothing under it to settle. */
    replyTo: text('reply_to'),
    /** The part it is on, by its file: `policies/dues.json`. */
    path: text('path'),
    /** The first and the last paragraph it is on, counted from nought among those of that part as they were. */
    first: integer('first'),
    last: integer('last'),
    /** Those paragraphs, with a few on each side of them, as they were. */
    lines: jsonb('lines').$type<Lines>(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
    settledBy: text('settled_by'),
    createdAt: created(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('procedure_comments_draft').on(table.tenant, table.draft, table.createdAt),
  ]
)

/** A vote that a service told, by its meeting, and which telling of it. */
export interface CameAfter {
  meeting: string
  revision: number
}

/** A vote that lies under one of a later meeting, as it was told or written down: it is the one that counts again where the later one turns out to have been none. */
export interface VoteBefore {
  meeting?: Meeting | null
  after?: CameAfter[]
  heldOn: string
  inFavor: number
  against: number
  abstained: number
  entitled: number
  present: number | null
  consent: boolean
  noticedOn: string | null
  minutes: string | null
  agreedOn: string | null
  recordedBy: string
  revision: number | null
  version?: string | null
  createdAt: string
  was: VoteBefore | null
}

/** A vote of the members on one saved version of a draft, as it was counted or announced, and by whom it was written down. */
export const votes = pgTable(
  'procedure_votes',
  {
    tenant: tenant(),
    draft: text('draft').notNull(),
    commit: text('commit').notNull(),
    /** Which meeting it was, where a service told it. None, where somebody wrote it down by hand: no service knows of that one. */
    meeting: jsonb('meeting').$type<Meeting>(),
    /** Those of the same day that a service told and that an officer said this one came after, which was written down by hand. */
    after: jsonb('came_after').$type<CameAfter[]>().notNull().default([]),
    heldOn: date('held_on', { mode: 'string' }).notNull(),
    inFavor: integer('in_favor').notNull(),
    against: integer('against').notNull(),
    abstained: integer('abstained').notNull(),
    /** How many could have voted. */
    entitled: integer('entitled').notNull(),
    /** How many were there, where nobody counted: by voice, say, where the chair announced that it carried. The three counts are 0 then, and mean nothing. */
    present: integer('present'),
    /** Nobody objected, where the chair asked whether anybody does: everybody who was there counts as for it. */
    consent: boolean('consent').notNull().default(false),
    /** The day everybody who votes was sent the words they voted on, where that was before there was a draft of them. */
    noticedOn: date('noticed_on', { mode: 'string' }),
    /** Where the minutes are. */
    minutes: text('minutes'),
    /** The day another organization agreed to it, where the bylaws say that a change takes that too. */
    agreedOn: date('agreed_on', { mode: 'string' }),
    recordedBy: text('recorded_by').notNull(),
    /** Which telling of it this is, by the service it was held in: a correction has a higher one. None, where it was written down by hand. */
    revision: integer('revision'),
    /** Which words the service says they voted on: the `version` of them that it had read. A later telling that names others is of no vote on these. */
    version: text('version'),
    /** Those of the meetings before it, each in the next: see `votes.ts`. */
    was: jsonb('was').$type<VoteBefore>(),
    createdAt: created(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.draft, table.commit] })]
)

/** One telling of a decision, and what carried it out. */
export interface Telling {
  revision: number
  spec: DecisionSpec
  draft: string | null
  version: string | null
  /** See `commit` of `decisions`. */
  commit: string | null
}

/**
 * What a meeting decided, as the service it was held in told it, and the draft
 * that carries it out: who moved it, how it was voted on, and whether the
 * minutes that have it are approved, or have put it right. What it changed is
 * in the documents, once the draft is in force. See `meeting-decisions.ts`.
 */
export const decisions = pgTable(
  'procedure_decisions',
  {
    tenant: tenant(),
    /** What that service knows it by. */
    uid: text('uid').notNull(),
    /** Which telling of it this is: one that puts it right has a higher one. */
    revision: integer('revision').notNull(),
    spec: jsonb('spec').$type<DecisionSpec>().notNull(),
    /** The draft that carries it out: none, where the motion was not adopted after all. */
    draft: text('draft'),
    /** Which change was decided, as `amendments.ts` knows one: the vote is of that, and of nothing else that the draft comes to say. */
    version: text('version'),
    /** The last telling of it that was put in front of whoever has to agree; or, without a draft, that had its turn, since the documents said it and nothing was still to come before it. */
    carried: integer('carried').notNull().default(0),
    /**
     * The documents with what was decided in them, and nothing else, as a
     * version that nobody saved: the one before it is what they were changed
     * from. What the draft comes to say is held to that. Or the version in
     * force, where it said so already. None, where the words are still to be
     * written, or where nobody can tell any more which those were.
     */
    commit: text('commit'),
    /** As it was in force before it was put right with the minutes, each time it was: the first is what the meeting was first said to have decided. */
    was: jsonb('was').$type<Telling[]>().notNull().default([]),
    /** The minutes that have it, once a meeting has approved them, by the last telling of that. */
    approved: jsonb('approved').$type<Approved>(),
    createdAt: created(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.uid] }), index('procedure_decisions_draft').on(table.tenant, table.draft)]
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
 * How each of those keys came after the one before it: the next one, signed by
 * the last while that was still here. The keys themselves are gone in three
 * months, and these stay, so that whoever has something signed with one of them
 * can tell that a later one is the same organization's. A key that nothing
 * signed, as the first one, or the first after a leak, has none. See
 * `client-keys.ts`.
 */
export const keyLinks = pgTable(
  'procedure_key_links',
  {
    tenant: tenant(),
    kid: text('kid').notNull(),
    /** The key before it, which signed this one. */
    after: text('after').notNull(),
    /** A compact JWS of the later key's public half. */
    link: text('link').notNull(),
    createdAt: created(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.kid] })]
)

/**
 * Another organization's key, by an officer here who met one of theirs and saw
 * it on their screen. What shows that a key is theirs where no chain does: the
 * first time, or after they had a leak. See `meeting.ts`.
 */
export const confirmedKeys = pgTable(
  'procedure_confirmed_keys',
  {
    tenant: tenant(),
    /** Where the other's service is. */
    url: text('url').notNull(),
    /** The digest of the key: its JWK thumbprint. */
    thumbprint: text('thumbprint').notNull(),
    /** That it was seen, and whose it is, as a compact JWS of this site's: kept with what they sign. */
    statement: text('statement').notNull(),
    confirmedBy: text('confirmed_by').notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.url, table.thumbprint] })]
)

/**
 * A signature that was put on paper: the file somebody sent back, for each side
 * of each time an agreement was signed. Not in the documents, which say who
 * signed and when: a file of somebody's handwriting is for the officers here.
 * See `papers.ts`.
 */
export const signedPapers = pgTable(
  'procedure_signed_papers',
  {
    tenant: tenant(),
    policy: text('policy').notNull(),
    /** What was signed: see `agreed.ts`. */
    digest: text('digest').notNull(),
    side: text('side').$type<'us' | 'them'>().notNull(),
    /** The file's own, which it is stored by, and checked against. */
    file: text('file').notNull(),
    keptBy: text('kept_by').notNull(),
    keptAt: timestamp('kept_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.policy, table.digest, table.side] })]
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

