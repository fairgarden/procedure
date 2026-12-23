import type { Id } from './model.ts'

/**
 * How far along an organization is. The checklist is everything a group comes
 * to need written down, and nobody writes all of it at once: a small group
 * settles who it is and how it decides, and the rest comes as there are more
 * people, more work and more at stake. A milestone is a few things that go
 * together, in the order most groups come to need them.
 *
 * Nothing here is a gate. Anything can be written whenever a group likes: a
 * milestone only says what is shown first, and how much one draft takes on.
 * What each is called, and when a group reaches it, is in the app's words
 * (`milestone-…` in its messages).
 */
export const MILESTONES = ['starting', 'sharing', 'doing', 'growing', 'caring', 'outside', 'lasting'] as const

export type MilestoneId = (typeof MILESTONES)[number]

/** What a group with nothing yet starts on, and one page of questions writes: see `first.ts`. */
export const FIRST_MILESTONE: MilestoneId = 'starting'

/**
 * What each is called in the documents' own English, as `text.ts` writes
 * everything it compares: the app's words for the same are its messages'
 * (`milestone-…`), which a test holds these to.
 */
export const MILESTONE_NAMES: Readonly<Record<MilestoneId, string>> = {
  starting: 'A small group',
  sharing: 'Sharing out the work',
  doing: 'What you are there to do',
  growing: 'As more people join',
  caring: 'Looking after each other',
  outside: 'Money and people from outside',
  lasting: 'Built to last',
}

/** What a parent asks that is on nobody else's list, and that it gave no milestone: a milestone of its own, by the parent's id. */
export type AskedMilestone = `asked:${Id}`

/** Where an item is on the way: one of everybody's milestones, or what one parent asks. */
export type Stage = MilestoneId | AskedMilestone

export const isMilestone = (value: unknown): value is MilestoneId => typeof value === 'string' && (MILESTONES as readonly string[]).includes(value)

export const askedBy = (parent: Id): AskedMilestone => `asked:${parent}`

/** The parent whose asks a stage is, where it is one's. */
export const parentOf = (stage: Stage): Id | undefined => (stage.startsWith('asked:') ? stage.slice('asked:'.length) : undefined)

/** What a parent asks comes once a group is one at all: it is what belonging to the parent takes. */
const ASKED_AFTER: MilestoneId = 'starting'

/**
 * The stages some items are in, in order: everybody's milestones that have
 * anything in them, with what each parent asks after the first.
 */
export const stagesOf = (items: readonly { milestone: Stage }[]): Stage[] => {
  const there = new Set(items.map(({ milestone }) => milestone))
  const asked = [...there].filter((stage): stage is AskedMilestone => parentOf(stage) !== undefined)
  return MILESTONES.flatMap((id): Stage[] => [...(there.has(id) ? [id] : []), ...(id === ASKED_AFTER ? asked : [])])
}

/**
 * The part of the bylaws each milestone settles. The first is what one page of
 * questions writes (`FIRST_ITEMS` in `first.ts`): a first draft is the first
 * milestone, and no more.
 */
export const BYLAWS_MILESTONES: Readonly<Record<Id, MilestoneId>> = {
  'name-and-purpose': 'starting',
  'who-belongs': 'starting',
  'good-standing': 'starting',
  officers: 'starting',
  electing: 'starting',
  meetings: 'starting',
  deciding: 'starting',
  leading: 'starting',
  directors: 'starting',
  'rules-of-order': 'starting',
  'changing-the-bylaws': 'starting',
  committees: 'sharing',
  'membership-ends': 'growing',
  'from-elsewhere': 'growing',
  'conflicts-of-interest': 'caring',
  grievances: 'caring',
  'kind-of-organization': 'outside',
  'ending-or-dividing': 'lasting',
}

/** Anything of the bylaws that says nothing else. */
export const BYLAWS_MILESTONE: MilestoneId = 'lasting'
