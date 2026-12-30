import type { About, Handbook, Id, Topic } from './model.ts'

/**
 * What a group does, or has. No two groups need the same things written
 * down: a food pantry has nobody's plot to give out, and a garden may never
 * pay anybody. What is said here decides what is on its checklist, and which
 * of the examples come first. Nothing is ever out of reach: the rest is
 * folded away, and what a group has written already stays where it is.
 *
 * A group that was never asked has the list everybody had.
 */

export const ABOUT_LABELS: Readonly<Record<About, string>> = {
  space: 'A place of its own, or one it looks after',
  volunteers: 'Volunteers',
  staff: 'People who are paid',
  help: 'Helps people directly, as with food, advice or care',
  programs: 'Holds classes, camps, games or events',
  children: 'Children or teenagers take part',
  gifts: 'Is given money: donations, or grants',
  awards: 'Gives out grants or scholarships',
  shares: 'Shares or lends things out',
  grows: 'Grows things',
  homes: 'Is a building, a co-op or a neighborhood that people live in',
  animals: 'Looks after animals',
}

export const aboutOf = ({ checklist }: Pick<Handbook, 'checklist'>): readonly About[] | undefined => checklist?.about

/** Changes `handbook`: what the group does, or has. Nothing said is nothing known, rather than a group that does nothing. */
export const sayAbout = (handbook: Pick<Handbook, 'checklist'>, about: readonly About[]): void => {
  const { about: _before, ...checklist } = handbook.checklist ?? {}
  const said = { ...checklist, ...(about.length > 0 ? { about: [...about] } : {}) }
  if (Object.keys(said).length > 0) handbook.checklist = said
  else delete handbook.checklist
}

/** Whether something is for a group like this one: anything that is for every group, or for one that does any of these. */
export const isFor = (handbook: Pick<Handbook, 'checklist'>, thing: { for?: readonly About[] }): boolean => {
  const about = aboutOf(handbook)
  return !thing.for || !about || thing.for.some((each) => about.includes(each))
}

/** The examples that are for some groups and not others, by what those do: every other one is for anybody. */
export const STARTERS_FOR: Readonly<Record<Id, readonly About[]>> = {
  // A place.
  'a-room-or-a-space': ['space', 'homes'],
  'the-space': ['grows'],
  'the-grounds': ['space', 'homes'],
  'closing-time': ['space', 'homes'],
  'open-to-the-public': ['space'],
  'animals-in-the-space': ['space', 'homes'],
  projects: ['space'],
  keys: ['space'],
  'keeping-keys': ['space'],
  'water-and-trash': ['grows'],
  // Growing things.
  'growing-on-a-plot': ['grows'],
  'a-plot-each-season': ['grows'],
  'what-the-garden-shares': ['grows'],
  'seasons-and-opening': ['grows'],
  // Sharing them.
  tools: ['shares', 'grows'],
  'sharing-a-resource': ['shares', 'grows'],
  'waiting-list': ['shares', 'grows', 'programs', 'help'],
  // People.
  'new-volunteers': ['volunteers'],
  hiring: ['staff'],
  'paying-whoever-runs-it': ['staff'],
  'time-off': ['staff'],
  'traveling-for-the-group': ['staff', 'volunteers'],
  'driving-for-the-group': ['staff', 'volunteers', 'help'],
  'children-and-safety': ['children'],
  'working-with-children': ['children', 'help'],
  'when-somebody-may-be-harmed': ['children', 'help'],
  // What it does for people.
  'who-gets-help': ['help'],
  'asking-somebody-to-stay-away': ['help', 'programs', 'space'],
  'a-complaint-from-outside': ['help', 'programs'],
  'so-everyone-can-take-part': ['help', 'programs', 'children', 'space'],
  'signing-up': ['programs', 'children'],
  refunds: ['programs', 'children'],
  'lowering-a-fee': ['programs', 'children'],
  'calling-something-off': ['programs', 'help', 'space', 'children'],
  events: ['programs', 'space'],
  'live-music': ['programs', 'space'],
  'live-music-program': ['programs', 'space'],
  'arts-and-crafts-program': ['programs', 'space', 'children'],
  'community-gardening-program': ['grows'],
  'workshops-program': ['programs', 'space', 'children', 'grows'],
  'food-in-the-space': ['programs', 'space', 'help'],
  'activity-proposals': ['programs', 'space'],
  'charging-for-activities': ['programs'],
  'permits-in-time': ['programs', 'space'],
  // Money it is given, and gives.
  gifts: ['gifts'],
  'money-given-for-something': ['gifts'],
  'people-who-give': ['gifts'],
  'donations-and-petty-cash': ['gifts'],
  'giving-out-money': ['awards'],
  'a-fundraiser': ['gifts', 'programs', 'children'],
  // Homes.
  'paying-late': ['homes'],
  'changing-a-home': ['homes'],
  'renting-out-a-home': ['homes'],
  parking: ['homes', 'space'],
  // Animals.
  'adopting-out-an-animal': ['animals'],
  'fostering-an-animal': ['animals'],
  'ending-an-animals-suffering': ['animals'],
}

/** What the examples are about, as somebody looking for one would think of it: a few subjects, each a few topics. */
export const SUBJECTS = {
  running: ['membership', 'voting', 'officers', 'meetings', 'amendments', 'grievances'],
  money: ['money'],
  people: ['volunteers', 'staff', 'conduct'],
  programs: ['programs', 'events'],
  places: ['safety', 'spaces'],
  records: ['records', 'communications', 'other'],
} as const satisfies Readonly<Record<string, readonly Topic[]>>
export type Subject = keyof typeof SUBJECTS
export const subjectOf = (topic: Topic): Subject => (Object.keys(SUBJECTS) as Subject[]).find((subject) => (SUBJECTS[subject] as readonly Topic[]).includes(topic)) ?? 'records'

/** The examples about members of its own, which a group its board runs, or a federation, has none of. */
export const MEMBERS_ONLY: ReadonlySet<Id> = new Set(['mentorship-program', 'doing-ones-share', 'dues-each-year', 'steps-of-discipline', 'kinds-of-member', 'members-and-volunteers', 'organizations-as-members', 'joining-on-trial', 'who-comes-first', 'when-membership-is-at-risk'])

/** Whether an example could be this group's, whatever it says it does. */
export const starterFits = ({ organization }: Pick<Handbook, 'organization'>, id: Id): boolean => !((organization.boardRun || organization.sends) && MEMBERS_ONLY.has(id))

/** Those for an organization that others are a part of, as a sponsor's are. */
export const SPONSORS_ONLY: ReadonlySet<Id> = new Set(['reports-from-those-we-sponsor'])

/** Whether an example is for a group like this one. */
export const starterIsFor = (handbook: Pick<Handbook, 'checklist' | 'organization' | 'affiliations' | 'affiliates'>, id: Id): boolean =>
  starterFits(handbook, id) && isFor(handbook, { for: STARTERS_FOR[id] }) && !(SPONSORS_ONLY.has(id) && Object.keys({ ...handbook.affiliations, ...handbook.affiliates }).length === 0)
