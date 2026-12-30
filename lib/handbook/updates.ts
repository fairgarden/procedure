import { addChapter, placePolicy } from '../forms/outline.ts'
import { articleFor } from './articles.ts'
import { carryOver } from './additions.ts'
import { boardOf, builtHere, BASICS, notAsked, type Basic } from './basics.ts'
import { inTheirWords } from './bodies.ts'
import { pathOf } from './files.ts'
import { isFixed } from './repository.ts'
import { idFrom, type Handbook, type Id, type Policy, type Procedure, type Section, type Source } from './model.ts'
import { forThem, freshIn, readAnswers, saidFor, saidNow, usualAnswers, type Question } from './questions.ts'
import { releaseOfBasic, releaseOfStarter } from './releases.ts'
import { saidAs, sameNamed, settledFor, STARTERS, takenOver, type Starter } from './starters.ts'
import { digestOfThing, thingAt, type Kind } from './written.ts'

/**
 * What has been improved in the basics of the bylaws, and in the examples,
 * since a group wrote something from them: for the group to look over, and
 * take or leave. Nothing changes until they say.
 *
 * A basic or an example has been improved where it is another release than
 * the one that wrote what is there (`releases.ts`), and, for the same answers,
 * would write something else than it did. What it wrote is noted as it writes
 * (`written.ts`), so what the group changed by hand afterwards is theirs, and
 * never taken for an update; nor is what it would write otherwise only
 * because the group's answers or documents changed. Where nothing was noted,
 * as in documents written before there was this, what it would write is set
 * beside what is there, and which of the two moved cannot be told.
 *
 * Something an improved one writes that it never wrote here before is offered
 * too, to be put where it would put it.
 *
 * A question it asks now, that the group was never asked, is an update too.
 *
 * What a group chose not to have is kept apart from the documents, by `keyOf`
 * (see `kept.ts`), and is not offered again until there is something newer.
 */

/** One thing that would be written otherwise now. */
export interface Changed {
  /** What it is kept by, if the group chooses not to have it. */
  key: string
  path: string
  kind: Kind
  id: Id
  title: string
  /** As it is: none where it is `new`. */
  now?: Policy | Procedure
  next: Policy | Procedure
  /** Whether the group has changed it since it was written: `unknown` where that was never noted, `new` where it never was written. */
  edited: 'no' | 'yes' | 'unknown' | 'new'
}

/** What one basic or example would have the group look at again. */
export interface Update {
  by: Source
  title: string
  /** Where its questions are, under a draft: `checklist/meetings`, `starters/tools`. None for an example that asks nothing. */
  asked?: string
  /** Questions it asks now that the group never answered. */
  questions: Question[]
  things: Changed[]
}

type Template = { basic: Basic; said: string } | { starter: Starter; said: string | undefined }

const templateOf = (by: Source): Template | undefined => {
  const [kind, id] = by.split(':')
  if (kind === 'basic') {
    const basic = BASICS.find((candidate) => candidate.id === id)
    return basic && { basic, said: basic.id }
  }
  const starter = STARTERS.find((candidate) => candidate.id === id)
  return starter && { starter, said: starter.questions && starter.fill ? saidAs(starter) : undefined }
}

const questionsOf = (template: Template): readonly Question[] => ('basic' in template ? template.basic.questions : (template.starter.questions ?? []))

const releaseOf = (template: Template): string => ('basic' in template ? releaseOfBasic(template.basic) : releaseOfStarter(template.starter))

/** Where it puts what it writes, by title: in a section of an article of the bylaws, or else in a chapter of the P&P. */
interface Placing {
  article?: string
  sections: readonly Section[]
  chapter: string
  /** The item of the checklist its sections settle. */
  covers?: Id
}

/** What it would write now, for what the group answered it, in the group's own words: the policies and procedures that are its to write, and where they go. None where its documents say something of it that only the group can tell. */
const writes = (handbook: Handbook, template: Template, /** What its questions were answered, whatever the documents say of that by now. */ asAnswered = false): { policies: Policy[]; procedures: Procedure[]; placing: Placing } | undefined => {
  const answered = template.said === undefined ? undefined : saidNow(handbook, template.said, questionsOf(template))
  // What the documents say otherwise by now, of what its questions can read, as its form would have it.
  const read = asAnswered ? undefined : 'starter' in template ? template.starter.reads?.(handbook) : template.basic.reads?.(handbook)
  // In words that cannot be read: what it would write by what was answered before may not be so any more, and is not offered.
  if (Object.values(read ?? {}).includes('')) return undefined
  const said = answered && { ...answered, ...read }
  // As answering it again would leave it: with what the group added.
  const kept = (policy: Policy) => carryOver(Object.hasOwn(handbook.policies, policy.id) ? handbook.policies[policy.id] : undefined, policy)
  const questions = questionsOf(template)
  const answers = said ? readAnswers(questions, (id) => said[id]) : usualAnswers(questions)
  if ('basic' in template) {
    const built = inTheirWords(handbook, builtHere(handbook, template.basic, answers))
    // Over a rule of the group's own for the same thing, as it was written: see `buildBasic`.
    const { written } =
      template.basic.id === 'changing-the-bylaws'
        ? { written: { policies: built.policies, procedures: built.procedures ?? [], bylaws: { article: built.article, sections: built.sections } } }
        : takenOver(handbook, { policies: built.policies, procedures: built.procedures ?? [], bylaws: { article: built.article, sections: built.sections } })
    const placing = { article: built.article, sections: written.bylaws?.sections ?? [], chapter: built.chapter ?? built.article, covers: template.basic.id }
    return { policies: written.policies.map(kept), procedures: written.procedures, placing }
  }
  const { starter } = template
  const fresh = starter.fill ? starter.fill(answers, handbook) : starter
  // What another writes too is not this one's to write over: see `buildStarter`.
  const isSettled = settledFor(handbook, starter)
  const settled = new Set(fresh.policies.flatMap(({ id }) => (isSettled(id) ? [id] : [])))
  // Over a rule of the group's own for the same thing, as answering it writes: see `takenOver`.
  const { written } = sameNamed(handbook, takenOver(handbook, fresh, (id, theirs) => !isSettled(id, theirs)).written)
  const { policies, procedures } = inTheirWords(handbook, structuredClone({ policies: written.policies, procedures: written.procedures }))
  const placing = { article: written.bylaws?.article, sections: written.bylaws?.sections ?? [], chapter: starter.chapter ?? starter.title }
  return { policies: policies.filter(({ id }) => !settled.has(id)).map(kept), procedures, placing }
}

/** Every basic and example that wrote something here: as noted, or, where nothing was, those that were answered. */
const sourcesIn = (handbook: Handbook): Source[] => {
  const noted = Object.values(handbook.written ?? {}).map(({ by }) => by)
  const answered = [
    ...BASICS.filter(({ id }) => saidFor(handbook, id)).map(({ id }): Source => `basic:${id}`),
    ...STARTERS.filter((starter) => starter.questions && saidFor(handbook, saidAs(starter))).map(({ id }): Source => `starter:${id}`),
  ]
  // What was said of the people on a board is kept for when there is one again.
  return [...new Set([...noted, ...answered])].filter((by) => by !== 'basic:directors' || boardOf(handbook.organization) !== undefined)
}

/** What something offered is known by, if the group chooses not to have it: what it would be, or which question it is. */
export const keyOf = {
  thing: (path: string, next: Policy | Procedure) => `${path}@${digestOfThing(next)}`,
  question: (by: Source, id: Id) => `${by}?${id}`,
}

/** Without what each line of an agenda says it is about: of what was written before one could, that is known anyway (see `businessIn`), and is nothing for a group to look over. */
const withoutAbout = (thing: Policy | Procedure): Policy | Procedure =>
  'terms' in thing && thing.terms ? { ...thing, terms: thing.terms.map((term) => (term.type === 'schedule' && term.agenda ? { ...term, agenda: term.agenda.map(({ about: _about, ...line }) => line) } : term)) } : thing

/** Whether something is what has this digest. */
const isThat = (thing: Policy | Procedure, digest: string | undefined): boolean => digest !== undefined && (digestOfThing(thing) === digest || digestOfThing(withoutAbout(thing)) === digest)

/** Each update, with what it takes to use one of its things. */
interface Offer {
  update: Update
  release: string
  placing: Placing
}

const offersIn = (handbook: Handbook, kept: ReadonlySet<string>): Offer[] => {
  const claimed = new Set<string>()
  const offers: Offer[] = []
  for (const by of sourcesIn(handbook)) {
    const template = templateOf(by)
    if (!template) continue
    const release = releaseOf(template)
    const notes = Object.values(handbook.written ?? {}).filter((note) => note.by === by)
    // Only an improvement is an update: the release that wrote everything here would write it the same for the same answers and documents.
    const improved = notes.length === 0 || notes.some(({ of }) => of !== release)
    // What the group changed by hand is no improvement of the example's: a month that its questions read back, and write into all they wrote.
    const reads = improved && 'starter' in template && template.starter.reads !== undefined
    const answered = reads ? writes(handbook, template, true) : undefined
    const asBefore = (kind: Kind, id: Id, was: string | undefined): boolean => {
      const thing = answered?.[kind].find((one) => one.id === id)
      return thing !== undefined && isThat(thing, was)
    }
    const written = (improved && writes(handbook, template)) || { policies: [], procedures: [], placing: { sections: [], chapter: '' } }
    const things: Changed[] = []
    for (const [kind, next] of [...written.policies.map((thing) => ['policies', thing] as const), ...written.procedures.map((thing) => ['procedures', thing] as const)]) {
      const path = pathOf(kind, next.id)
      const now = thingAt(handbook, kind, next.id)
      const known = handbook.written?.[path]
      // A parent's, another's, already somebody else's here, or written by this release.
      if (isFixed(handbook, { kind, id: next.id }) || (known && known.by !== by) || (!known && claimed.has(path)) || known?.of === release) continue
      // Gone: taken out by the group, or something it never wrote here, where what it wrote here is known.
      if (!now && (known || notes.length === 0)) continue
      claimed.add(path)
      const key = keyOf.thing(path, next)
      const was = known?.digest
      if (!now) {
        if (!kept.has(key)) things.push({ key, path, kind, id: next.id, title: next.title, next, edited: 'new' })
        continue
      }
      const is = digestOfThing(now)
      // Nothing new: as it is, as it was written, or what they chose not to have.
      if (isThat(next, is) || isThat(next, was) || kept.has(key) || (was !== is && asBefore(kind, next.id, was))) continue
      things.push({ key, path, kind, id: next.id, title: next.title, now, next, edited: was === undefined ? 'unknown' : was === is ? 'no' : 'yes' })
    }
    // Nor what an organization like this is not asked: answering again would never have it.
    const elsewhere = 'basic' in template ? notAsked(handbook.organization, template.basic.id) : []
    const questions = template.said === undefined ? [] : freshIn(forThem(handbook, questionsOf(template)), saidFor(handbook, template.said)).filter(({ id }) => !elsewhere.includes(id) && !kept.has(keyOf.question(by, id)))
    if (things.length === 0 && questions.length === 0) continue
    const asked = 'basic' in template ? `checklist/${template.basic.id}` : template.said ? `starters/${template.starter.id}` : undefined
    const title = 'basic' in template ? template.basic.title : template.starter.title
    offers.push({ update: { by, title, ...(asked ? { asked } : {}), questions, things }, release, placing: written.placing })
  }
  return offers
}

/** Everything there is to look at again, one basic or example at a time, but for what the group chose not to have. */
export const updatesIn = (handbook: Handbook, kept: ReadonlySet<string> = new Set()): Update[] => offersIn(handbook, kept).map(({ update }) => update)

/** How many there are to look at: each thing, and each set of new questions. */
export const countOf = (updates: readonly Update[]): number => updates.reduce((count, { things, questions }) => count + things.length + (questions.length > 0 ? 1 : 0), 0)

/** Changes `handbook`: something it never had, where the basic or example that writes it would put it. */
const place = (handbook: Handbook, { kind, id }: Changed, { article, sections, chapter: title, covers }: Placing): void => {
  const section = kind === 'policies' && article ? sections.find(({ policy }) => policy === id) : undefined
  if (section && article) {
    const home = articleFor(handbook, article)
    home.sections.push({ ...section, id: idFrom(section.id, home.sections.map((each) => each.id), 'section'), ...(covers ? { covers } : {}) })
    return
  }
  // A parent's own chapters are never written in.
  const chapter = handbook.pnp.chapters.find((candidate) => candidate.title === title && !isFixed(handbook, { kind: 'chapters', id: candidate.id })) ?? addChapter(handbook, title)
  if (kind === 'procedures') chapter.procedures.push(id)
  else placePolicy(handbook, id, { place: 'pnp', chapter: chapter.id })
}

/** Changes `handbook`: the thing at `path` as it would be written now. False where there is no such update. */
export const takeUpdate = (handbook: Handbook, path: string): boolean => {
  const offer = offersIn(handbook, new Set()).find(({ update }) => update.things.some((thing) => thing.path === path))
  if (!offer) return false
  const { update, release, placing } = offer
  const take = (changed: Changed) => {
    // Which item of the checklist it settles is the group's to say, and stays.
    const covers = changed.now?.covers
    const taken = { ...changed.next, ...(covers ? { covers } : {}) }
    if (changed.kind === 'policies') handbook.policies[changed.id] = taken as Policy
    else handbook.procedures[changed.id] = taken as Procedure
    if (!changed.now) place(handbook, changed, placing)
    handbook.written = { ...handbook.written, [changed.path]: { by: update.by, digest: digestOfThing(changed.next), of: release } }
  }
  const changed = update.things.find((thing) => thing.path === path)!
  take(changed)
  // With the new policies its steps turn on, which it cannot do without.
  if (changed.kind === 'procedures') {
    const turnsOn = new Set((changed.next as Procedure).steps.flatMap(({ policies }) => policies.map(({ policy }) => policy)))
    for (const thing of update.things) if (thing.kind === 'policies' && thing.edited === 'new' && turnsOn.has(thing.id)) take(thing)
  }
  return true
}

/**
 * What to keep, for the group to keep what it has: `keep <path>` for a thing,
 * `usual <source>` for the usual answers to a basic's or an example's new
 * questions, which are what it was written with. Only what is offered now: none
 * for anything else.
 */
export const keysToKeep = (updates: readonly Update[], [verb, what]: readonly string[]): string[] => {
  if (verb === 'keep') return updates.flatMap(({ things }) => things.filter(({ path }) => path === what).map(({ key }) => key))
  if (verb === 'usual') return updates.filter(({ by }) => by === what).flatMap(({ by, questions }) => questions.map(({ id }) => keyOf.question(by, id)))
  return []
}
