import { inTheirWords } from './bodies.ts'
import { addChapter, placePolicy } from '../forms/outline.ts'
import { articleFor } from './articles.ts'
import { holderOf } from './inherit.ts'
import { noteWritten } from './written.ts'
import { releaseOfStarter } from './releases.ts'
import { STARTERS } from './library/index.ts'
import { remember, usualAnswers, type Answers, type Question } from './questions.ts'
import type { Handbook, Id, Policy, Procedure, Section, Source, Topic } from './model.ts'

/**
 * When a group usually comes to need something, in the order they do: they
 * meet, agree a few bylaws, choose officers and then committees, whose heads
 * write their own policies; and later have to slow down, or divide.
 */
export const STAGES = ['meeting', 'bylaws', 'officers', 'committees', 'running', 'growing', 'dividing'] as const
export type Stage = (typeof STAGES)[number]

/** What one puts in the documents. */
export interface Written {
  procedures: Procedure[]
  /** Every policy it has, or its procedures use. Those no section of `bylaws` holds go in the chapter. */
  policies: Policy[]
  bylaws?: { article: string; sections: Section[] }
}

/** What a group has said already, for what is written to agree with. */
export type Known = Pick<Handbook, 'policies' | 'answers'> & Partial<Pick<Handbook, 'bylaws'>>

/**
 * What other groups have written, to start from: a procedure and the policies
 * it turns on, or an article of the bylaws. Taken one at a time, so a set of
 * documents grows by what its group does rather than arriving whole.
 *
 * Each is ordinary content, examples included, and is the group's own from
 * the moment it is added: nothing is linked back to here.
 */
export interface Starter extends Written {
  id: Id
  stage: Stage
  title: string
  /** What it is for, and who would want it, in a sentence or two. */
  description: string
  topic: Topic
  /** The chapter of the P&P it goes in, by its title. */
  chapter?: string
  /** That chapter is the members' to adopt, at a meeting, rather than the board's or a committee's: as a budget. */
  adoptedBy?: 'membership'
  /**
   * A few questions that write it the way a group does it, so that hardly
   * anybody has to change it by hand. As usually answered, they write what it
   * has: see `asked` in `library/asked.ts`.
   */
  questions?: readonly Question[]
  fill?(answers: Answers, handbook: Known): Written
  /** Policies another one writes too. What a group has already stays as it is. */
  shares?: readonly Id[]
  /** Policies it writes another way than some other starter does, under the same name: a draft has one or the other. */
  replaces?: readonly Id[]
}

export { STARTERS }

/** What its answers are kept under. A basic may go by the same name: there are officers in the bylaws, and an election of them. */
export const saidAs = ({ id }: Pick<Starter, 'id'>): Id => `example-${id}`

/** Whether a draft has all of it already. */
export const isAdded = (handbook: Handbook, starter: Starter): boolean => !isInstead(handbook, starter) && hasAll(handbook, starter)

const hasAll = (handbook: Handbook, { procedures, policies, bylaws }: Starter): boolean =>
  procedures.every(({ id }) => Object.hasOwn(handbook.procedures, id)) &&
  policies.every(({ id }) => Object.hasOwn(handbook.policies, id)) &&
  (bylaws?.sections.every((section) =>
    handbook.bylaws.articles.some(({ sections }) => sections.some((given) => given.id === section.id || (section.policy && given.policy === section.policy)))
  ) ??
    true)

/** What it would replace is there, and is not its own: by the requirements, so a group's changes to either do not hide which it is. */
export const isInstead = (handbook: Handbook, { policies, replaces = [] }: Starter): boolean =>
  replaces.some((id) => {
    const [there, own] = [Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : undefined, policies.find((policy) => policy.id === id)]
    return there !== undefined && own !== undefined && rulesOf(there) !== rulesOf(own)
  })

const rulesOf = (policy: Policy): string =>
  (policy.kind === 'permission' ? policy.requirements : policy.kind === 'choice' ? policy.cases : []).map(({ id }) => id).join()

/** The first few, in that order, that a draft does not have. */
export const nextStarters = (handbook: Handbook, most = 3): Starter[] =>
  STAGES.flatMap((stage) => STARTERS.filter((starter) => starter.stage === stage && !starter.replaces && !isAdded(handbook, starter))).slice(0, most)

/**
 * Put one into the documents. What is there already under the same name stays
 * as the group has it: "a member in good standing" means what they said it
 * does, for every procedure that asks.
 */
export const addStarter = (handbook: Handbook, id: Id): void => {
  const starter = STARTERS.find((candidate) => candidate.id === id)
  if (!starter) return
  const written = starter.fill ? starter.fill(usualAnswers(starter.questions ?? []), handbook) : starter
  put(handbook, starter, written, starter.replaces ?? [], { by: `starter:${starter.id}`, of: releaseOfStarter(starter) })
}

/**
 * Write one from the answers to its questions. Answered again, it writes over
 * what it wrote before; but never over a policy another one writes too, or
 * one in the bylaws, which are settled there.
 */
export const buildStarter = (handbook: Handbook, starter: Starter, answers: Answers): void => {
  if (!starter.questions || !starter.fill) return
  const written = starter.fill(answers, handbook)
  remember(handbook, saidAs(starter), starter.questions, answers)
  const settled = new Set([...(starter.shares ?? []), ...(written.bylaws?.sections.flatMap(({ policy }) => policy ?? []) ?? [])])
  const own = ({ id }: { id: Id }) => !settled.has(id)
  for (const { id } of written.procedures) if (!holderOf(handbook, { kind: 'procedures', id })) delete handbook.procedures[id]
  put(handbook, starter, written, written.policies.filter(own).map(({ id }) => id), { by: `starter:${starter.id}`, of: releaseOfStarter(starter) })
  // What it wrote for another answer, and does not for this one.
  drop(handbook, starter.policies.filter((policy) => own(policy) && !written.policies.some(({ id }) => id === policy.id)).map(({ id }) => id))
}

/** `from` is the example that writes it, and which release of it, where one does: what it wrote is noted, for knowing when it has been improved. */
export const put = (
  handbook: Handbook,
  { chapter: title, title: named, adoptedBy }: Pick<Starter, 'chapter' | 'title' | 'adoptedBy'>,
  written: Written,
  over: readonly Id[],
  from?: { by: Source; of: string }
): void => {
  const { procedures, policies, bylaws } = inTheirWords(handbook, structuredClone({ procedures: written.procedures, policies: written.policies, bylaws: written.bylaws }))
  // In its place wherever that is, and in every step that turns on it.
  for (const policy of policies) {
    if (over.includes(policy.id) && Object.hasOwn(handbook.policies, policy.id) && !holderOf(handbook, { kind: 'policies', id: policy.id })) handbook.policies[policy.id] = policy
  }
  const fresh = new Set(policies.filter((policy) => !Object.hasOwn(handbook.policies, policy.id)).map((policy) => policy.id))
  for (const policy of policies) if (fresh.has(policy.id)) handbook.policies[policy.id] = policy

  if (bylaws && bylaws.sections.some((section) => !section.policy || fresh.has(section.policy))) {
    // A parent's own articles and chapters are never written in.
    const article = articleFor(handbook, bylaws.article)
    for (const section of bylaws.sections) {
      if (section.policy && !fresh.has(section.policy)) continue
      if (article.sections.some((given) => given.id === section.id)) continue
      article.sections.push(section)
    }
  }

  const inBylaws = new Set(bylaws?.sections.map((section) => section.policy))
  const loose = policies.filter((policy) => fresh.has(policy.id) && !inBylaws.has(policy.id))
  const wanted = procedures.filter((procedure) => !Object.hasOwn(handbook.procedures, procedure.id))
  for (const procedure of wanted) handbook.procedures[procedure.id] = procedure
  if (from) noteWritten(handbook, from.by, from.of, { policies, procedures })
  const unplaced = wanted.filter(({ id }) => !handbook.pnp.chapters.some((chapter) => chapter.procedures.includes(id)))
  if (loose.length + unplaced.length === 0) return
  const name = title ?? named
  const chapter = handbook.pnp.chapters.find((candidate) => candidate.title === name && !holderOf(handbook, { kind: 'chapters', id: candidate.id })) ?? newChapter(handbook, name, adoptedBy)
  for (const { id } of unplaced) chapter.procedures.push(id)
  for (const policy of loose) placePolicy(handbook, policy.id, { place: 'pnp', chapter: chapter.id })
}

/** A chapter, and where it is the members' to adopt, after the others that are: where the documents keep it. See `chaptersInOrder`. */
const newChapter = (handbook: Handbook, title: string, adoptedBy?: 'membership') => {
  const chapter = addChapter(handbook, title)
  if (!adoptedBy) return chapter
  chapter.adoptedBy = adoptedBy
  const { chapters } = handbook.pnp
  chapters.splice(chapters.indexOf(chapter), 1)
  chapters.splice(chapters.findLastIndex((other) => other.adoptedBy === 'membership') + 1, 0, chapter)
  return chapter
}

/** Take away what was written for another answer, and is not for this one, unless a procedure turns on it. */
export const drop = (handbook: Handbook, ids: readonly Id[]): void => {
  const used = new Set(Object.values(handbook.procedures).flatMap(({ steps }) => steps.flatMap(({ policies }) => policies.map(({ policy }) => policy))))
  for (const id of ids) {
    if (used.has(id) || !Object.hasOwn(handbook.policies, id) || holderOf(handbook, { kind: 'policies', id })) continue
    delete handbook.policies[id]
    for (const article of handbook.bylaws.articles) article.sections = article.sections.filter(({ policy }) => policy !== id)
    for (const chapter of handbook.pnp.chapters) chapter.policies = chapter.policies.filter((policy) => policy !== id)
  }
}
