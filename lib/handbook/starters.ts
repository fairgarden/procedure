import { carryOver } from './additions.ts'
import { asInLibrary, inTheirWords } from './bodies.ts'
import { adoptedAs, addChapter, placePolicy } from '../forms/outline.ts'
import { articleFor, titleOfLeads } from './articles.ts'
import { pathOf } from './files.ts'
import { holderOf } from './inherit.ts'
import { inRepository, isFixed } from './repository.ts'
import { digestOfThing, noteWritten } from './written.ts'
import { releaseOfStarter } from './releases.ts'
import { STARTERS } from './library/index.ts'
import { readAnswers, remember, saidFor, usualAnswers, type Answers, type Question, type Lacking } from './questions.ts'
import { keepSteps, stepsBefore } from './steps.ts'
import { decides, idFrom, type Chapter, type Handbook, type Id, type Policy, type Procedure, type Readers, type Said, type Section, type Source, type Topic } from './model.ts'
import { committeeNamed } from './committee-names.ts'
import { homesOf, wordsAt } from './placement.ts'
import { readersOfStandard } from './readers.ts'
import { scheduleOf } from './routines.ts'
import { STANDARDS, standardsIn } from './standards.ts'
import { knowUsual, knowWriter } from './usual.ts'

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
  /** The chapter is the members' to adopt, at a meeting, rather than the board's or a committee's: as a budget. */
  adoptedBy?: Chapter['adoptedBy']
  /** The chapter is one that whoever leads changes by itself: see `titleOfLeads`. */
  ofLead?: true
  /** The chapter is a program: see `programs.ts`. */
  program?: {
    /** What it is called, which is the chapter's title. */
    title: string
    /** Who runs it: a committee, where the group has one of that name. */
    keeper: string
    /** What it is, which is what its chapter opens with. */
    about: string
  }
}

/** What a group has said already, for what is written to agree with. */
export type Known = Pick<Handbook, 'policies' | 'answers'> & Partial<Pick<Handbook, 'bylaws' | 'pnp' | 'procedures' | 'written' | 'organization' | 'committees' | 'positions' | 'origins'>>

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
  /**
   * A few questions that write it the way a group does it, so that hardly
   * anybody has to change it by hand. As usually answered, they write what it
   * has: see `asked` in `library/asked.ts`.
   */
  questions?: readonly Question[]
  fill?(answers: Answers, handbook: Known): Written
  /** What its questions would be answered by what the group has already, of those that can be told, whatever it answered them before: nothing, of what is there as they wrote it. Empty, for one that the documents answer in words that cannot be read here. */
  reads?(handbook: Handbook): Said
  /** By a question with things to tick: what the group has of its own besides, which the question cannot say, and which stays however it is answered. */
  has?(handbook: Handbook): Readonly<Record<Id, readonly string[]>>
  /** Whether its answers say too little to write anything from, as that nobody can pay in any way; or where in a list something is missing. Then they are asked for again. */
  lacks?(answers: Answers, handbook: Handbook): boolean | Lacking[]
  /** Changes `handbook`, once it is written there: what the group has that says the same thing, and says it no more. */
  settles?(handbook: Handbook): void
  /** Policies another one writes too. What a group has already stays as it is. */
  shares?: readonly Id[]
  /** Policies it writes for some answers and not for others, or only since lately: a group that has all the rest has it, without them. */
  besides?: readonly Id[]
  /** Policies it writes another way than some other starter does, under the same name: a draft has one or the other. */
  replaces?: readonly Id[]
}

knowUsual(STARTERS)
for (const starter of STARTERS) {
  knowWriter(`starter:${starter.id}`, (handbook) => {
    const { questions, fill } = starter
    if (!questions || !fill) return starter
    const said = saidFor(handbook, saidAs(starter))
    return said && { ...fill(readAnswers(questions, (id) => said[id]), handbook), chapter: starter.chapter, title: starter.title }
  })
}
export { STARTERS }

/** What its answers are kept under. A basic may go by the same name: there are officers in the bylaws, and an election of them. */
export const saidAs = ({ id }: Pick<Starter, 'id'>): Id => `example-${id}`

/** Whether a draft has all of it already. */
export const isAdded = (handbook: Handbook, starter: Starter): boolean => !isInstead(handbook, starter) && hasAll(handbook, starter)

/** The policies a starter wrote, under whatever id: its own, or a group's it wrote over (see `takenOver`). */
export const writtenByStarter = (handbook: Pick<Handbook, 'written'>, starter: Pick<Starter, 'id'>): Id[] =>
  Object.entries(handbook.written ?? {}).flatMap(([path, { by }]) => (by === `starter:${starter.id}` && path.startsWith('policies/') ? [path.slice('policies/'.length, -'.json'.length)] : []))

const hasAll = (handbook: Handbook, { id, procedures, policies, bylaws, besides = [] }: Starter): boolean =>
  procedures.every(({ id: procedure }) => Object.hasOwn(handbook.procedures, procedure)) &&
  policies.every((policy) => {
    if (Object.hasOwn(handbook.policies, policy.id) || besides.includes(policy.id)) return true
    // Or written over a rule of the group's own for the same standard: see `takenOver`.
    const standard = standardOf(policy)
    if (standard === undefined) return false
    if (writtenByStarter(handbook, { id }).some((other) => Object.hasOwn(handbook.policies, other) && standardOf(handbook.policies[other]) === standard)) return true
    // Or left to the one that fills it already, which its own steps go by.
    const filling = standardsIn(handbook).get(standard)?.id
    return procedures.some((procedure) => handbook.procedures[procedure.id].steps.some((step) => step.policies.some((used) => used.policy === filling)))
  }) &&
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
  // Taken up as it is, it writes over nothing of the group's: where they have a rule for the same thing, it goes by theirs.
  const { written } = takenOver(handbook, starter.fill ? starter.fill(usualAnswers(starter.questions ?? []), handbook) : starter, () => false)
  put(handbook, starter, written, starter.replaces ?? [], { by: `starter:${starter.id}`, of: releaseOfStarter(starter) })
  starter.settles?.(handbook)
}

/** The standard a policy it writes fills: the one it says, or the one that names it as its usual. */
export const standardOf = (policy: Policy): string | undefined => policy.standard ?? STANDARDS.find((standard) => standard.usual === policy.id)?.name

/** Who can read what a template writes, once it is adopted: see `readers.ts`. */
export const readersWritten = (policies: readonly Policy[]): Set<Readers> => new Set(policies.map((policy) => policy.readers ?? readersOfStandard(standardOf(policy))))

/**
 * What it writes, beside the group's own: where a policy it writes fills a
 * standard one of the group's own fills already under another id, that one is
 * what it goes by. Where its answers write that rule (`overwrites` says), it
 * is written over the group's, under their id and their title, in their place;
 * where it does not, as a rule it holds as it is, or one shared with another,
 * the group's stays as it is, and its own is not written at all. Either way,
 * every step and fact that turns on its rule turns on the group's. So a
 * group's rule is written again from the answers only where the answers are
 * about it, and stays where it was, called what it was. Answers what it wrote
 * over, and what it went by as it is, each from its own id to the group's.
 */
export const takenOver = (handbook: Handbook, written: Written, overwrites: (id: Id, theirs: Id) => boolean = () => true): { written: Written; renamed: Map<Id, Id>; kept: Map<Id, Id> } => {
  const filled = standardsIn(handbook)
  const renamed = new Map<Id, Id>()
  const kept = new Map<Id, Id>()
  for (const policy of written.policies) {
    if (Object.hasOwn(handbook.policies, policy.id)) continue
    const standard = standardOf(policy)
    const theirs = standard ? filled.get(standard) : undefined
    if (!theirs || theirs.kind !== policy.kind || holderOf(handbook, { kind: 'policies', id: theirs.id })) continue
    if (written.policies.some(({ id }) => id === theirs.id) || [...renamed.values(), ...kept.values()].includes(theirs.id)) continue
    // One in the repository is gone by as it is, whatever would be written over here.
    ;(!isFixed(handbook, { kind: 'policies', id: theirs.id }) && overwrites(policy.id, theirs.id) ? renamed : kept).set(policy.id, theirs.id)
  }
  if (renamed.size + kept.size === 0) return { written, renamed, kept }
  const to = (id: Id) => renamed.get(id) ?? kept.get(id) ?? id
  const policies = written.policies.filter(({ id }) => !kept.has(id)).map((policy): Policy => {
    if (!renamed.has(policy.id)) return decides(policy) ? ({ ...policy, facts: policy.facts.map((fact) => (fact.type === 'yes-no' && fact.policy ? { ...fact, policy: to(fact.policy) } : fact)) } as Policy) : policy
    const theirs = handbook.policies[to(policy.id)]
    const standard = theirs.standard ?? standardOf(policy)
    const named = { ...policy, id: theirs.id, title: theirs.title, ...(theirs.purpose ? { purpose: theirs.purpose } : {}), ...(standard ? { standard } : {}) } as Policy
    return decides(named) ? ({ ...named, facts: named.facts.map((fact) => (fact.type === 'yes-no' && fact.policy ? { ...fact, policy: to(fact.policy) } : fact)) } as Policy) : named
  })
  // One that says how something in a policy is done says it of the group's own, where that has such a thing in it.
  const carrying = ({ carriesOut }: Procedure): Pick<Procedure, 'carriesOut'> => {
    if (!carriesOut || to(carriesOut.policy) === carriesOut.policy) return carriesOut ? { carriesOut } : {}
    const there = { policy: to(carriesOut.policy), term: carriesOut.term }
    return renamed.has(carriesOut.policy) || scheduleOf(handbook, { carriesOut: there }) ? { carriesOut: { ...carriesOut, ...there } } : {}
  }
  const procedures = written.procedures.map(({ carriesOut, ...procedure }) => ({
    ...procedure,
    ...carrying({ ...procedure, carriesOut }),
    steps: procedure.steps.map((step) => ({ ...step, policies: step.policies.map((used) => ({ ...used, policy: to(used.policy) })) })),
  }))
  // The group's own is in its place already, so a section of the template's for it is not written.
  const bylaws = written.bylaws && {
    ...written.bylaws,
    sections: written.bylaws.sections.filter(({ policy }) => !policy || (!renamed.has(policy) && !kept.has(policy))).map((section) => (section.also ? { ...section, also: section.also.map(to) } : section)),
  }
  return { written: { ...written, procedures, policies, ...(bylaws ? { bylaws } : {}) }, renamed, kept }
}

/**
 * Where it writes a policy under an id the group has already, for a rule read
 * from words the members adopted, that rule is written again in its place as
 * `takenOver` writes one under another id: called what it was, for what it
 * was, filling what it filled. Answers those ids, to look over the words.
 */
export const sameNamed = (handbook: Handbook, written: Written): { written: Written; ids: Map<Id, Id> } => {
  const homes = homesOf(handbook)
  const ids = new Map<Id, Id>()
  const policies = written.policies.map((policy): Policy => {
    const theirs = Object.hasOwn(handbook.policies, policy.id) ? handbook.policies[policy.id] : undefined
    if (!theirs || theirs.kind !== policy.kind || isFixed(handbook, { kind: 'policies', id: policy.id }) || !wordsAt(handbook, homes.get(policy.id))) return policy
    ids.set(policy.id, policy.id)
    return { ...policy, title: theirs.title, ...(theirs.purpose ? { purpose: theirs.purpose } : {}), ...(theirs.standard ? { standard: theirs.standard } : {}) } as Policy
  })
  return ids.size > 0 ? { written: { ...written, policies }, ids } : { written, ids }
}

/**
 * Where a policy written again from the answers is read from words the
 * members adopted, those words are theirs, and stay as they are: the group is
 * told, as something to settle, to see whether they still say what it does.
 */
export const noteWords = (handbook: Handbook, starter: Pick<Starter, 'title'>, renamed: ReadonlyMap<Id, Id>): void => {
  if (renamed.size === 0) return
  const homes = homesOf(handbook)
  for (const id of renamed.values()) {
    const home = homes.get(id)
    if (!home || !wordsAt(handbook, home)) continue
    const title = handbook.policies[id].title
    const where = home.place === 'bylaws' ? `Section ${home.number.join('.')} of the bylaws` : `“${home.heading ?? title}” in the P&P`
    const existing = handbook.inconsistencies ?? []
    if (existing.some(({ policies }) => policies.length === 1 && policies[0] === id)) continue
    handbook.inconsistencies = [
      ...existing,
      {
        id: idFrom(`words for ${title}`, existing.map((each) => each.id), 'words-to-look-over'),
        title: `The words for “${title}”`,
        question: `Do the words in ${where} still say what “${title}” does, now that it is written from the answers to “${starter.title}”?`,
        says: `“${title}” was written again from the answers to “${starter.title}”. The words it is read from, in ${where}, are the members’, and were not changed.`,
        reading: 'The policy does as the answers say.',
        policies: [id],
      },
    ]
  }
}

/**
 * What another template writes too is not one's own to write over, nor what
 * a bylaws question set wrote, which says what the bylaws do: nor, so, a rule
 * of the group's in its place. By its id, and the id of the group's rule it
 * would be written over.
 */
export const settledFor = (handbook: Pick<Handbook, 'written'>, starter: Pick<Starter, 'shares'>): ((id: Id, theirs?: Id) => boolean) => {
  const shared = new Set(starter.shares ?? [])
  const byBasic = (id: Id) => handbook.written?.[`policies/${id}.json`]?.by.startsWith('basic:') === true
  return (id, theirs = id) => shared.has(id) || byBasic(id) || byBasic(theirs)
}

/**
 * Write one from the answers to its questions. Answered again, it writes over
 * what it wrote before, in the bylaws as well as the policies and procedures,
 * as a bylaws question set does; but never over a policy another one writes
 * too.
 */
export const buildStarter = (handbook: Handbook, starter: Starter, given: Answers): void => {
  if (!starter.questions || !starter.fill) return
  const answers = asInLibrary(handbook, starter.questions, given)
  const fresh = starter.fill(answers, handbook)
  const isSettled = settledFor(handbook, starter)
  const taken = takenOver(handbook, fresh, (id, theirs) => !isSettled(id, theirs))
  const settled = new Set(fresh.policies.flatMap(({ id }) => (isSettled(id) ? [id] : [])))
  const by: Source = `starter:${starter.id}`
  const worked = stepsBefore(handbook, by)
  const { written, ids } = sameNamed(handbook, taken.written)
  // Whose the chapter is to adopt is said again only by another answer: they may have settled it on the chapter itself since.
  const said = saidFor(handbook, saidAs(starter))
  const answered = said && starter.fill(readAnswers(starter.questions, (id) => said[id]), handbook)
  const again = Boolean(answered && answered.adoptedBy === written.adoptedBy)
  const renamed = new Map([...taken.renamed, ...[...ids].filter(([id]) => !settled.has(id))])
  remember(handbook, saidAs(starter), starter.questions, answers)
  const own = ({ id }: { id: Id }) => !settled.has(id)
  const before = writtenByStarter(handbook, starter)
  // The steps it wrote for another answer, and does not for this one: gone, unless somebody has worked on them since. Those stay, and carry out nothing that is not there.
  const steps = new Set(written.procedures.map(({ id }) => id))
  for (const [id, asItWas] of proceduresBy(handbook, by)) {
    if (steps.has(id)) continue
    if (asItWas) withoutProcedure(handbook, id)
    else delete handbook.procedures[id].carriesOut
  }
  for (const { id } of written.procedures) if (!isFixed(handbook, { kind: 'procedures', id })) delete handbook.procedures[id]
  put(handbook, starter, written, written.policies.filter(own).map(({ id }) => id), { by, of: releaseOfStarter(starter), again, before: answered?.program })
  keepSteps(handbook, worked, written.procedures.flatMap(({ id }) => handbook.procedures[id] ?? []))
  starter.settles?.(handbook)
  noteWords(handbook, starter, renamed)
  // What it wrote for another answer, and does not for this one: as usually answered, or as it was answered before. Only its own: never a rule of the group's it wrote over, nor one of theirs in the bylaws that it never wrote.
  const writes = new Set(written.policies.map(({ id }) => id))
  const its = idsOf(starter)
  const inBylaws = new Set(handbook.bylaws.articles.flatMap(({ sections }) => sections.flatMap(({ policy, also }) => [...(policy ? [policy] : []), ...(also ?? [])])))
  drop(
    handbook,
    [...new Set([...starter.policies.filter(own).map(({ id }) => id), ...before.filter((id) => its.has(id) && !settled.has(id))])].filter((id) => !writes.has(id) && (before.includes(id) || !inBylaws.has(id)))
  )
}

/** The procedures one source wrote that are still there, and whether each is still as it wrote it. */
const proceduresBy = (handbook: Handbook, by: Source): [id: Id, asItWas: boolean][] =>
  Object.values(handbook.procedures).flatMap((procedure): [Id, boolean][] => {
    const note = handbook.written?.[pathOf('procedures', procedure.id)]
    return note?.by === by && !isFixed(handbook, { kind: 'procedures', id: procedure.id }) ? [[procedure.id, note.digest === digestOfThing(procedure)]] : []
  })

const withoutProcedure = (handbook: Handbook, id: Id): void => {
  delete handbook.procedures[id]
  for (const chapter of handbook.pnp.chapters) chapter.procedures = chapter.procedures.filter((procedure) => procedure !== id)
}

/** Every policy a starter can write, for some answer to its questions: its own ids. Worked out once. */
const ids = new Map<Id, Set<Id>>()
const idsOf = (starter: Starter): Set<Id> => {
  const known = ids.get(starter.id)
  if (known) return known
  const found = new Set(starter.policies.map(({ id }) => id))
  const questions = starter.questions ?? []
  const usual = (question: Question) => (question.kind === 'number' ? String(question.value) : question.value)
  const ways: Record<Id, unknown>[] = questions.flatMap((question): Record<Id, unknown>[] => {
    switch (question.kind) {
      case 'choice':
        return question.options.map(({ value }) => ({ [question.id]: value }))
      case 'several':
        return [{ [question.id]: question.options.map(({ value }) => value) }, { [question.id]: [] }]
      case 'number':
        return [{ [question.id]: String(question.min) }, { [question.id]: String(question.max) }]
      case 'rows':
        return [{ [question.id]: [] }, { [question.id]: [Object.fromEntries(question.columns.map(({ id }, index) => [id, index === 0 ? 'Something' : '1']))] }]
      default:
        return [{ [question.id]: 'Something' }]
    }
  })
  for (const way of starter.fill ? ways : []) {
    try {
      const answers = readAnswers(questions, (id) => (Object.hasOwn(way, id) ? way[id] : questions.find((question) => question.id === id) && usual(questions.find((question) => question.id === id)!)))
      for (const { id } of starter.fill!(answers, { policies: {} }).policies) found.add(id)
    } catch {
      // An answer it cannot write from is one it is never given.
    }
  }
  ids.set(starter.id, found)
  return found
}

/** `from` is the example that writes it, and which release of it, where one does: what it wrote is noted, for knowing when it has been improved. */
export const put = (
  handbook: Handbook,
  { chapter: title, title: named }: Pick<Starter, 'chapter' | 'title'>,
  written: Written,
  over: readonly Id[],
  /** `again` where it is answered as it was before as to who adopts it. */
  from?: { by: Source; of: string; again?: boolean; /** The program it wrote as it was answered before. */ before?: Written['program'] }
): void => {
  const { procedures, policies: made, bylaws } = inTheirWords(handbook, structuredClone({ procedures: written.procedures, policies: written.policies, bylaws: written.bylaws }))
  // With whatever the group had added to one that is written over.
  const policies = made.map((policy) => (over.includes(policy.id) && Object.hasOwn(handbook.policies, policy.id) ? carryOver(handbook.policies[policy.id], policy) : policy))
  // In its place wherever that is, and in every step that turns on it.
  for (const policy of policies) {
    if (over.includes(policy.id) && Object.hasOwn(handbook.policies, policy.id) && !isFixed(handbook, { kind: 'policies', id: policy.id })) handbook.policies[policy.id] = policy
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
  const name = written.program?.title ?? (written.ofLead ? titleOfLeads(handbook, title ?? named) : (title ?? named))
  const its = new Set([...policies, ...procedures].map(({ id }) => id))
  const { chapters } = handbook.pnp
  const called = chapters.find((candidate) => candidate.title === name && !isFixed(handbook, { kind: 'chapters', id: candidate.id }))
  // Whose it is to adopt is said of the chapter it is in, whatever that is called by now.
  const holds = 'adoptedBy' in written || written.program ? chapters.find((candidate) => candidate.policies.some((id) => its.has(id)) && !isFixed(handbook, { kind: 'chapters', id: candidate.id })) : undefined
  let there = holds ?? called
  // As it is answered now, where that is asked: and of nothing else the group keeps there, which stays as it is.
  if (there && 'adoptedBy' in written && !from?.again && there.adoptedBy !== written.adoptedBy) {
    const { id: _id, title: _title, owner: _owner, adoptedBy: _adoptedBy, policies: _policies, procedures: _procedures, ...words } = there
    if (there !== called && (Object.keys(words).length > 0 || [...there.policies, ...there.procedures].some((id) => !its.has(id)))) {
      const [from, to] = [there, called ?? addChapter(handbook, name)]
      for (const kind of ['policies', 'procedures'] as const) {
        to[kind].push(...from[kind].filter((id) => its.has(id)))
        from[kind] = from[kind].filter((id) => !its.has(id))
      }
      there = to
    }
    adoptedAs(handbook, there, written.adoptedBy)
  }
  if (there && written.program) asProgram(handbook, there, written.program, from?.before)
  if (loose.length + unplaced.length === 0) return
  const chapter = there ?? adoptedAs(handbook, addChapter(handbook, name), written.adoptedBy)
  if (!there && written.program) asProgram(handbook, chapter, written.program)
  for (const { id } of unplaced) chapter.procedures.push(id)
  for (const policy of loose) placePolicy(handbook, policy.id, { place: 'pnp', chapter: chapter.id })
}

/**
 * Changes `handbook`: a chapter is a program, opened with what it is and
 * looked after by whoever runs it. What somebody has said on the chapter
 * itself since it was last answered, as another committee, stays.
 */
const asProgram = (handbook: Handbook, chapter: Chapter, written: NonNullable<Written['program']>, before?: Written['program']): void => {
  // In the words the rest of it is written in.
  const { about } = inTheirWords(handbook, { about: written.about })
  const was = before && inTheirWords(handbook, { about: before.about }).about
  chapter.program = true
  if (chapter.intro === undefined || chapter.intro === was) chapter.intro = about
  const keeper = committeeNamed(handbook, written.keeper)
  if (!chapter.adoptedBy && (chapter.owner === undefined || (before && chapter.owner === committeeNamed(handbook, before.keeper)))) {
    if (keeper) chapter.owner = keeper
    else delete chapter.owner
  }
}

/** Take away what was written for another answer, and is not for this one, unless a procedure turns on it. */
export const drop = (handbook: Handbook, ids: readonly Id[]): void => {
  const used = new Set(Object.values(handbook.procedures).flatMap(({ steps }) => steps.flatMap(({ policies }) => policies.map(({ policy }) => policy))))
  for (const id of ids) {
    if (used.has(id) || !Object.hasOwn(handbook.policies, id) || isFixed(handbook, { kind: 'policies', id })) continue
    delete handbook.policies[id]
    for (const article of handbook.bylaws.articles) article.sections = article.sections.filter(({ policy }) => policy !== id)
    for (const chapter of handbook.pnp.chapters) chapter.policies = chapter.policies.filter((policy) => policy !== id)
  }
}
