import { addChapter, placePolicy } from '../forms/outline.ts'
import { carryOver } from './additions.ts'
import { articleFor } from './articles.ts'
import { drop, noteWords, sameNamed, takenOver, type Written } from './starters.ts'
import { BASICS } from './basics/index.ts'
import { holderOf } from './inherit.ts'
import { noteWritten } from './written.ts'
import { releaseOfBasic } from './releases.ts'
import { asInLibrary, hasBoard, inTheirWords, officerSeats, seatOfficers, setLeads, setVoters, type Leads } from './bodies.ts'
import { readAnswers, remember, saidFor, type Answers, type Question } from './questions.ts'
import { keepSteps, stepsBefore } from './steps.ts'
import { knowUsual, knowWriter } from './usual.ts'
import { idFrom, type BylawsChanges, type Handbook, type Id, type Organization, type Policy, type Position, type Procedure, type Section } from './model.ts'

/**
 * What every organization has to settle, sooner or later: who belongs, how
 * often it meets, who its officers are and how they are chosen, what happens
 * when two members fall out. A group that has not, finds out in the middle of
 * an argument.
 *
 * Each basic is a few questions in plain words with a sensible answer already
 * picked, and writes its part of the bylaws from what is answered: ordinary
 * sections and policies, with examples, to change like any other. It can be
 * written from nothing instead, with what to think of beside it, or put aside
 * by a group that does not need it. Nothing here is ever required: what a
 * draft has not settled is shown, and stops nobody.
 */

/** What a basic writes. Its ids are its own and do not change with the answers. */
export interface Built {
  /** The article of the bylaws, by its title. */
  article: string
  /** Each section says which policy it is, or is words. */
  sections: Section[]
  /** Those no section holds go in `chapter`. */
  policies: Policy[]
  procedures?: Procedure[]
  chapter?: string
  /** For the one that is about changing the bylaws: the rule this service itself goes by. */
  changes?: BylawsChanges
  organization?: Partial<Pick<Organization, 'name'>>
  /** Whether its board alone votes, or what it calls its members. */
  voters?: { boardRun?: boolean; member?: { one: string; many: string } }
  /** Who acts between the members' meetings, and what they are called. */
  leads?: { leads: Leads; board?: string; executive?: string; officersApart?: boolean }
  /** The parts in running things it names, whoever has them. */
  positions?: Position[]
}

export interface Basic {
  id: Id
  title: string
  /** What it settles, as whoever has not would ask it: "Who runs things, and how are they chosen?" */
  asks: string
  /** What goes wrong in a group that has not settled it. */
  why: string
  questions: readonly Question[]
  build(answers: Answers): Built
  /** Any of these in the bylaws settles it too: an example from the library, say. */
  policies: readonly Id[]
  /** Others it may write, which settle nothing by themselves: how an officer is removed does not say who they are. */
  more?: readonly Id[]
  /** For someone writing it themselves: what it ought to say something about. */
  prompts: readonly string[]
}

knowUsual(BASICS)
for (const basic of BASICS) {
  knowWriter(`basic:${basic.id}`, (handbook) => {
    const said = saidFor(handbook, basic.id)
    return said && builtHere(handbook, basic, readAnswers(basic.questions, (id) => said[id]))
  })
}
export { BASICS }
export { readAnswers, usualAnswers } from './questions.ts'
export type { Answers, Option, Question } from './questions.ts'

export type Standing = 'settled' | 'started' | 'unneeded' | 'open'

/** Whether the bylaws say it yet. */
export const standingIn = ({ bylaws, checklist }: Handbook, basic: Basic): Standing => {
  const sections = bylaws.articles.flatMap((article) => article.sections)
  const covering = sections.filter((section) => section.covers === basic.id)
  if (covering.some(({ text, policy }) => text || policy)) return 'settled'
  if (sections.some(({ policy }) => policy !== undefined && basic.policies.includes(policy))) return 'settled'
  if (covering.length > 0) return 'started'
  return checklist?.unneeded?.includes(basic.id) ? 'unneeded' : 'open'
}

export const without = (handbook: Handbook, id: Id): void => {
  const { unneeded = [], because = {}, ...checklist } = handbook.checklist ?? {}
  const rest = unneeded.filter((other) => other !== id)
  const reasons = Object.fromEntries(Object.entries(because).filter(([other]) => other !== id))
  const kept = { ...checklist, ...(rest.length > 0 ? { unneeded: rest } : {}), ...(Object.keys(reasons).length > 0 ? { because: reasons } : {}) }
  if (Object.keys(kept).length > 0) handbook.checklist = kept
  else delete handbook.checklist
}

/** Put it aside, with why where the group says, or take it up again. */
export const setUnneeded = (handbook: Handbook, id: Id, unneeded: boolean, because = ''): void => {
  without(handbook, id)
  if (!unneeded) return
  const reason = because.trim().slice(0, 400)
  handbook.checklist = {
    ...handbook.checklist,
    unneeded: [...(handbook.checklist?.unneeded ?? []), id],
    ...(reason ? { because: { ...handbook.checklist?.because, [id]: reason } } : {}),
  }
}

/** Changes `handbook`, whose board alone votes now: that is the only board it has, whoever the members had elect one before. */
const withoutSecondBoard = (handbook: Handbook): void => {
  if (!hasBoard(handbook.organization)) return
  const leading = BASICS.find(({ id }) => id === 'leading')!
  const said = saidFor(handbook, leading.id)
  const { executive } = handbook.organization
  setLeads(handbook, { leads: 'executive', ...(executive ? { executive } : {}) })
  seatOfficers(handbook)
  if (said) buildBasic(handbook, leading, readAnswers(leading.questions, (id) => said[id]))
}

/**
 * Write it from the answers. Answered again, it writes over what it wrote
 * before, where that is now, and over any rule of the group's own that goes by
 * the same name: the answers are what they have just said. A parent's rule is
 * never written over.
 */
/** Written over a rule of theirs under its own name too, as under another: called what it was, its words looked over. See `sameNamed`. */
const overTheirs = (handbook: Handbook, { written, renamed }: { written: Written; renamed: Map<Id, Id> }): { written: Written; renamed: Map<Id, Id> } => {
  const same = sameNamed(handbook, written)
  return { written: same.written, renamed: new Map([...renamed, ...same.ids]) }
}

/** The basic that says how the bylaws change: kept with them as well, so never written over another rule. */
const CHANGING = 'changing-the-bylaws'

/** The answers as they are for this group: where its board alone votes, the board is who meets, and there is no second one between its meetings. */
export const answersHere = ({ organization }: Pick<Handbook, 'organization'>, basic: Pick<Basic, 'id'>, answers: Answers): Answers =>
  organization.boardRun && basic.id === 'leading' ? { ...answers, choice: (id) => (id === 'leads' ? 'executive' : answers.choice(id)) } : answers

/** What a basic writes for this group. A board that pays no dues has nothing to say about them. */
export const builtHere = (handbook: Pick<Handbook, 'organization'>, basic: Basic, given: Answers): Built => {
  const built = structuredClone(basic.build(answersHere(handbook, basic, given)))
  if (!handbook.organization.boardRun || basic.id !== 'good-standing' || given.choice('dues') !== 'no') return built
  const DUES = 'who-sets-the-dues'
  return { ...built, sections: built.sections.filter(({ policy }) => policy !== DUES), policies: built.policies.filter(({ id }) => id !== DUES) }
}

export const buildBasic = (handbook: Handbook, basic: Basic, given: Answers): void => {
  const answers = answersHere(handbook, basic, asInLibrary(handbook, basic.questions, given))
  const built = builtHere(handbook, basic, answers)
  const steps = stepsBefore(handbook, `basic:${basic.id}`)
  without(handbook, basic.id)
  remember(handbook, basic.id, basic.questions, answers)
  if (built.organization?.name) handbook.organization.name = built.organization.name
  if (built.voters) {
    setVoters(handbook, built.voters)
    if (built.voters.boardRun) withoutSecondBoard(handbook)
  }
  if (built.leads) {
    setLeads(handbook, built.leads)
    seatOfficers(handbook)
  }
  const { article: title, sections: own, chapter: name, changes, positions = [], ...made } = inTheirWords(handbook, built)
  // A rule of the group's own for the same thing is written over in its place, words and all left as they are: see `takenOver`.
  // Not how the bylaws change, which is kept with them too, and in step with them.
  const { written: taken, renamed } = basic.id === CHANGING
    ? { written: { policies: made.policies, procedures: made.procedures ?? [], bylaws: { article: title, sections: own } }, renamed: new Map<Id, Id>() }
    : overTheirs(handbook, takenOver(handbook, { policies: made.policies, procedures: made.procedures ?? [], bylaws: { article: title, sections: own } }))
  const sections = taken.bylaws?.sections ?? []
  // With whatever the group had added to each.
  const policies = taken.policies.filter(({ id }) => !holderOf(handbook, { kind: 'policies', id })).map((policy) => carryOver(Object.hasOwn(handbook.policies, policy.id) ? handbook.policies[policy.id] : undefined, policy))
  const procedures = taken.procedures.filter(({ id }) => !holderOf(handbook, { kind: 'procedures', id }))
  if (changes) handbook.bylaws.changes = changes

  for (const { id, covers } of Object.values(handbook.positions)) if (covers === basic.id) delete handbook.positions[id]
  for (const position of positions) {
    const there = Object.hasOwn(handbook.positions, position.id) ? handbook.positions[position.id].covers : undefined
    // What another item wrote is another position, whatever it is called.
    const id = there ? idFrom(position.title, Object.keys(handbook.positions)) : position.id
    handbook.positions[id] = { ...position, id, covers: basic.id, on: position.on.includes('officers') ? officerSeats(handbook.organization) : position.on }
  }
  for (const policy of policies) handbook.policies[policy.id] = policy
  drop(
    handbook,
    [...basic.policies, ...(basic.more ?? [])].filter((id) => !made.policies.some((policy) => policy.id === id))
  )
  const { articles } = handbook.bylaws
  const placed = new Set(articles.flatMap((article) => article.sections.flatMap(({ policy }) => policy ?? [])))
  // A parent's own articles are never written in.
  const ours = articles.filter((article) => !holderOf(handbook, { kind: 'articles', id: article.id }))
  const thereFor = (section: Section, among: readonly Section[]) =>
    among.find(({ id, covers, title: named }) => covers === basic.id && (id === section.id || (!section.policy && named === section.title)))
  for (const [index, section] of sections.entries()) {
    const written = { ...section, covers: basic.id }
    const there = thereFor(section, ours.flatMap((article) => article.sections))
    if (there) Object.assign(there, { ...written, id: there.id })
    else if (!section.policy || !placed.has(section.policy)) {
      // Found, or made, only once something goes in it.
      const home = articleFor(handbook, title)
      const id = idFrom(section.id, home.sections.map(({ id }) => id), 'section')
      // With the rest of what it wrote there, in the order it writes them, rather than after everything since.
      const next = sections.slice(index + 1).flatMap((later) => thereFor(later, home.sections) ?? [])[0]
      const after = home.sections.findLastIndex(({ covers }) => covers === basic.id)
      home.sections.splice(next ? home.sections.indexOf(next) : after < 0 ? home.sections.length : after + 1, 0, { ...written, id })
    }
  }

  const inBylaws = new Set([...placed, ...sections.flatMap(({ policy }) => policy ?? [])])
  const loose = policies.filter(({ id }) => !inBylaws.has(id) && !handbook.pnp.chapters.some((chapter) => chapter.policies.includes(id)))
  const fresh = procedures.filter(({ id }) => !handbook.pnp.chapters.some((chapter) => chapter.procedures.includes(id)))
  for (const procedure of procedures) handbook.procedures[procedure.id] = procedure
  noteWritten(handbook, `basic:${basic.id}`, releaseOfBasic(basic), { policies, procedures })
  keepSteps(handbook, steps, procedures)
  noteWords(handbook, basic, renamed)
  if (loose.length + fresh.length === 0) return
  const into = handbook.pnp.chapters.find((chapter) => chapter.title === (name ?? title)) ?? addChapter(handbook, name ?? title)
  for (const { id } of fresh) into.procedures.push(id)
  for (const { id } of loose) placePolicy(handbook, id, { place: 'pnp', chapter: into.id })
}
