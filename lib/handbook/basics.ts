import { addChapter, placePolicy } from '../forms/outline.ts'
import { carryOver } from './additions.ts'
import { seatCommittees } from './committee-list.ts'
import { articleFor, titleOfLeads } from './articles.ts'
import { drop, noteWords, sameNamed, standardOf, takenOver, type Written } from './starters.ts'
import { BASICS } from './basics/index.ts'
import { BALLOT_BEFOREHAND } from './basics/meetings.ts'
import { FROM_SENDERS, saidOfSenders } from './library/delegates.ts'
import { withArticle } from './calling.ts'
import { pathOf } from './files.ts'
import { everywhere } from './naming.ts'
import { settleInconsistency } from './inconsistencies.ts'
import { isFixed } from './repository.ts'
import { digestOfThing, noteWritten } from './written.ts'
import { releaseOfBasic } from './releases.ts'
import { VOTING_BEFOREHAND } from './standards.ts'
import { asInLibrary, hasBoard, inTheirWords, officerSeats, seatOfficers, setLeads, setVoters, type Leads } from './bodies.ts'
import { readAnswers, remember, saidFor, saidNow, usualAnswers, type Answers, type Question } from './questions.ts'
import { keepSteps, stepsBefore } from './steps.ts'
import { knowUsual, knowWriter } from './usual.ts'
import { idFrom, titleKey, type BylawsChanges, type Handbook, type Id, type Inconsistency, type Organization, type Policy, type Position, type Procedure, type Said, type Section } from './model.ts'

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
  /** The chapter is one that whoever leads changes by itself: see `titleOfLeads`. */
  ofLead?: true
  /** For the one that is about changing the bylaws: the rule this service itself goes by. */
  changes?: BylawsChanges
  organization?: Partial<Pick<Organization, 'name'>>
  /** Whether its board alone votes, or what it calls its members. */
  voters?: { boardRun?: boolean; member?: { one: string; many: string }; sends?: { one: string; many: string } }
  /** Who acts between the members' meetings, and what they are called. */
  leads?: { leads: Leads; board?: string; executive?: string; officersApart?: boolean }
  /** The parts in running things it names, whoever has them. */
  positions?: Position[]
  /** The committees it gives a seat between meetings, by name, which makes them the bylaws' own. */
  seats?: readonly string[]
}

/** What a group is, as far as who decides in it goes. */
export type Kind = Partial<Pick<Organization, 'boardRun' | 'leads' | 'officersApart'>>

export interface Basic {
  id: Id
  title: string
  /** What it settles, as whoever has not would ask it: "Who runs things, and how are they chosen?" */
  asks: string
  /** What goes wrong in a group that has not settled it. */
  why: string
  questions: readonly Question[]
  /** For the few that say something else in another kind of group, `organization` is which it is, and `kinds` one of each. */
  build(answers: Answers, organization?: Kind): Built
  kinds?: readonly Kind[]
  /** What its questions would be answered by what the documents say by now, of those that can be told, whatever they were answered before. */
  reads?(handbook: Handbook): Said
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
    const said = saidNow(handbook, basic.id, basic.questions)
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

const LEADING = 'leading'
const DECIDING = 'deciding'
const ELSEWHERE = 'from-elsewhere'

/** Changes `handbook`, whose board alone votes now: that is the only board it has, whoever the members had elect one before. */
const withoutSecondBoard = (handbook: Handbook, theirs: Theirs): void => {
  if (!hasBoard(handbook.organization)) return
  const { executive } = handbook.organization
  // Nothing of theirs is renamed: that is another body, and not the same one called something else.
  const was = structuredClone([...theirs.changed].map((id) => handbook.policies[id]))
  setLeads(handbook, { leads: 'executive', ...(executive ? { executive } : {}) })
  seatOfficers(handbook)
  const letBe = again(handbook, basicOf(LEADING), theirs)
  for (const policy of was) if (letBe.includes(policy.id)) handbook.policies[policy.id] = policy
  lookOver(handbook, letBe, {
    id: OF_ANOTHER_BOARD.acting,
    title: 'Who acts between meetings',
    question: 'The directors decide everything now, and nobody elects another board. Is what the group wrote about who acts between meetings still so?',
  })
}

/**
 * Changes `handbook`, once its board alone votes, or its members do again. A
 * director votes by being there, so a ballot sent in beforehand counts for
 * nobody then. What the members had answered is kept, and is so again with
 * them. Where the group changed that by hand it is let be, and pointed out.
 */
const ballotsAsVoted = (handbook: Handbook, theirs: Theirs): void => {
  const basic = basicOf(ELSEWHERE)
  const said = saidFor(handbook, ELSEWHERE)
  if (said?.absent === BALLOT_BEFOREHAND) {
    const isThere = () => basic.more!.some((id) => Object.hasOwn(handbook.policies, id))
    // Let be while the board voted, it is there for the members still.
    const isTheirs = theirs.changed.size > 0 || (!handbook.organization.boardRun && isThere())
    if (!isTheirs) again(handbook, basic, theirs)
    // Not where what they made of it has no such ballot any more.
    handbook.answers = { ...handbook.answers, [ELSEWHERE]: !isTheirs || isThere() ? said : { ...said, absent: 'no' } }
  }
  const has = (policy: Policy) => standardOf(policy) === VOTING_BEFOREHAND || (basic.policies.includes(policy.id) && policy.terms?.some(({ id, value }) => id === 'absent' && value === BALLOT_BEFOREHAND))
  const left = handbook.organization.boardRun ? Object.values(handbook.policies).filter((policy) => has(policy) && !isFixed(handbook, { kind: 'policies', id: policy.id })) : []
  lookOver(handbook, left.map(({ id }) => id), {
    id: BALLOTS_OF_A_BOARD,
    title: 'Voting before a meeting',
    question: 'Only the directors vote now, and a director votes by being at the meeting. Should a ballot that was sent in beforehand still count for somebody?',
  })
}

/** Written over a rule of theirs under its own name too, as under another: called what it was, its words looked over. See `sameNamed`. */
const overTheirs = (handbook: Handbook, { written, renamed }: { written: Written; renamed: Map<Id, Id> }): { written: Written; renamed: Map<Id, Id> } => {
  const same = sameNamed(handbook, written)
  return { written: same.written, renamed: new Map([...renamed, ...same.ids]) }
}

/** The basic that says how the bylaws change: kept with them as well, so never written over another rule. */
const CHANGING = 'changing-the-bylaws'

/** The one about the people on a board, which is about another board once that is chosen another way. */
const DIRECTORS = 'directors'

/** The one about committees, which asks of the board's own only where there is a board, and it is not everybody who votes. */
const COMMITTEES = 'committees'
const boardBeside = (organization: Pick<Organization, 'boardRun' | 'leads'>): boolean => hasBoard(organization) && !organization.boardRun

/** Which questions of one an organization like this is not asked: how many directors its members elect is asked with who acts between their meetings, and on a board alone nobody else could fill a seat. Nor what a board has, where there is none beside whoever votes. */
export const notAsked = (organization: Pick<Organization, 'boardRun' | 'leads'>, id: Id): readonly Id[] => {
  if (id === COMMITTEES) return boardBeside(organization) ? [] : ['board-committees']
  return id !== DIRECTORS ? [] : organization.boardRun ? ['fills'] : ['fewest', 'most']
}

/**
 * The answers as they are for this group. Where its board alone votes, the
 * board is who meets, there is no second one between its meetings, and nobody
 * else chose a director who leaves. Where the members elect one, how many are
 * on it was asked with that, and is not asked again of the people on it.
 */
export const answersHere = ({ organization }: Pick<Handbook, 'organization'>, basic: Pick<Basic, 'id'>, answers: Answers): Answers => {
  // Nor does a director vote without being there: said of the members there were before, it is said of nobody now.
  if (organization.boardRun && basic.id === ELSEWHERE)
    return { ...answers, choice: (id) => (id === 'absent' && answers.choice(id) === BALLOT_BEFOREHAND ? 'no' : answers.choice(id)), several: (id) => (id === 'matters' ? [] : answers.several(id)) }
  if (organization.boardRun && basic.id === 'leading') return { ...answers, choice: (id) => (id === 'leads' ? 'executive' : answers.choice(id)) }
  if (basic.id === COMMITTEES && !boardBeside(organization)) return { ...answers, choice: (id) => (id === 'board-committees' ? 'no' : answers.choice(id)) }
  if (basic.id !== DIRECTORS) return answers
  if (organization.boardRun) return { ...answers, choice: (id) => (id === 'fills' ? 'chose' : answers.choice(id)) }
  const usual = usualAnswers(BASICS.find(({ id }) => id === DIRECTORS)!.questions)
  return { ...answers, number: (id) => (id === 'fewest' || id === 'most' ? usual : answers).number(id) }
}

const answered = (basic: Basic, said: Said): Answers => readAnswers(basic.questions, (id) => said[id])

const basicOf = (id: Id): Basic => BASICS.find((basic) => basic.id === id)!

/**
 * What the group has made of the rules a basic wrote: which it changed by hand
 * since, beyond adding to them, and which it took out. Those are theirs, and
 * written again only for an answer to that very basic, never because of
 * something said elsewhere.
 */
interface Theirs {
  changed: ReadonlySet<Id>
  gone: ReadonlySet<Id>
}
const NOTHING: Theirs = { changed: new Set(), gone: new Set() }

const theirsIn = (handbook: Handbook, basic: Basic): Theirs => {
  const said = saidNow(handbook, basic.id, basic.questions)
  if (!said) return NOTHING
  const { article, sections, policies, procedures = [] } = inTheirWords(handbook, builtHere(handbook, basic, answered(basic, said)))
  const { written } = overTheirs(handbook, takenOver(handbook, { policies, procedures, bylaws: { article, sections } }))
  const notes = Object.values(handbook.written ?? {}).filter(({ by }) => by === `basic:${basic.id}`)
  const [changed, gone] = [new Set<Id>(), new Set<Id>()]
  for (const fresh of written.policies) {
    const known = handbook.written?.[pathOf('policies', fresh.id)]
    if (!Object.hasOwn(handbook.policies, fresh.id)) {
      // Or something it never wrote here, where what it wrote here is known.
      if (known || notes.length === 0) gone.add(fresh.id)
      continue
    }
    const there = handbook.policies[fresh.id]
    const is = digestOfThing(there)
    // As it was written, by this release or another.
    if (is !== known?.digest && is !== digestOfThing(carryOver(there, fresh))) changed.add(fresh.id)
  }
  return { changed, gone }
}

/** Changes `handbook`: a basic that was answered writes again, as the group is now, all but what is `theirs`. Those that were let be. */
const again = (handbook: Handbook, basic: Basic, { changed, gone }: Theirs): Id[] => {
  const said = saidNow(handbook, basic.id, basic.questions)
  if (!said) return []
  const theirs = [...changed].flatMap((id) => (Object.hasOwn(handbook.policies, id) ? [structuredClone(handbook.policies[id])] : []))
  buildBasic(handbook, basic, answered(basic, said))
  drop(handbook, [...gone])
  const still = theirs.filter(({ id }) => Object.hasOwn(handbook.policies, id))
  for (const policy of still) handbook.policies[policy.id] = policy
  return still.map(({ id }) => id)
}

/** What is noted where a rule the group changed by hand was let be, or went, because of something said elsewhere. */
const OF_ANOTHER_BOARD = { acting: 'who-acts-beside-the-board', directors: 'the-directors-of-another-board', none: 'the-directors-of-no-board' } as const
const OF_AN_ORGANIZATION = 'what-an-organization-does-itself'
const BALLOTS_OF_A_BOARD = 'ballots-beforehand-of-a-board'
const LET_BE: readonly Id[] = [OF_ANOTHER_BOARD.acting, OF_ANOTHER_BOARD.directors, OF_AN_ORGANIZATION, BALLOTS_OF_A_BOARD]

type Note = Omit<Inconsistency, 'policies'>

/** Changes `handbook`: this is for the group to look over. */
const noteOf = (handbook: Handbook, note: Note, policies: readonly Id[]): void => {
  const noted = handbook.inconsistencies ?? []
  const now = { ...note, policies: [...policies] }
  // In its place, where it is there already.
  handbook.inconsistencies = noted.some(({ id }) => id === note.id) ? noted.map((each) => (each.id === note.id ? now : each)) : [...noted, now]
}

/** Changes `handbook`: those that were let be are for the group to look over, or none are any more. */
const lookOver = (handbook: Handbook, letBe: readonly Id[], note: Omit<Note, 'says'>): void => {
  if (letBe.length === 0) return settleInconsistency(handbook, note.id)
  const says = `The group changed ${letBe.length > 1 ? 'these itself, so they were' : 'it itself, so it was'} not written again: ${letBe.map((id) => `“${handbook.policies[id].title}”`).join(', ')}.`
  noteOf(handbook, { ...note, says }, letBe)
}

/** Changes `handbook`: rules that are written again, or gone, are not to be looked over any more. */
const lookedOver = (handbook: Handbook, ids: readonly Id[]): void => {
  for (const { policies, says: _said, ...note } of (handbook.inconsistencies ?? []).filter(({ id }) => LET_BE.includes(id))) {
    const left = policies.filter((id) => !ids.includes(id) && Object.hasOwn(handbook.policies, id))
    if (left.length < policies.length) lookOver(handbook, left, note)
  }
}

/** How whoever is on its board comes to be: nobody else votes, or the members elect them, or it has none. */
export const boardOf = ({ boardRun, leads }: Organization): 'alone' | 'elected' | undefined => (boardRun ? 'alone' : hasBoard({ leads }) ? 'elected' : undefined)

/** The board there is, to tell by once something is answered whether there is another in its place. */
export interface BoardAs {
  kind: ReturnType<typeof boardOf>
  /** Whether the officers are on it. */
  officers: boolean
  /** How many are, where the members elect them. */
  seats?: number
  /** What the group has made of what is said of the people on it. */
  theirs: Theirs
}

export const boardAs = (handbook: Handbook): BoardAs => {
  const { organization, policies } = handbook
  const kind = boardOf(organization)
  const seats = kind === 'elected' && Object.hasOwn(policies, 'acting-between-meetings') ? policies['acting-between-meetings'].terms?.find(({ id }) => id === 'directors') : undefined
  return { kind, officers: !organization.officersApart, ...(seats?.type === 'number' ? { seats: seats.value } : {}), theirs: theirsIn(handbook, basicOf(DIRECTORS)) }
}

/** Changes `handbook`, whose board was another `before`: what it answered about the people on it is said of this one, or of none. */
export const directorsAsLed = (handbook: Handbook, before: BoardAs): void => {
  const { organization } = handbook
  const kind = boardOf(organization)
  const said = saidFor(handbook, DIRECTORS)
  if (!said || (kind === before.kind && (kind !== 'elected' || before.officers === !organization.officersApart))) return
  if (!kind) return withoutDirectors(handbook, before)
  const directors = basicOf(DIRECTORS)
  // As many as there were, where nobody was asked how few or how many there can be, or there are more or fewer by now.
  if (kind === 'alone' && before.seats && !seatsSaid(said, before.seats)) rememberSeats(handbook, { fewest: String(before.seats), most: String(before.seats) })
  // Taken out by hand, and not with the board there was: they say nothing of it, whichever board it is.
  if (before.kind && before.theirs.gone.size > 0) return
  const changed = [...before.theirs.changed].filter((id) => Object.hasOwn(handbook.policies, id))
  if (changed.length > 0) {
    lookOver(handbook, changed, { id: OF_ANOTHER_BOARD.directors, title: 'The people on the board', question: 'The board is chosen another way now, or by others. Is what the group wrote about its directors still so?' })
    return
  }
  // In another article, beside whatever else is said of that board.
  if (kind !== before.kind) drop(handbook, directors.policies)
  // Not where nobody ever said how many there are: that is theirs to answer.
  if (kind === 'elected' || seatsSaid(saidFor(handbook, DIRECTORS)!)) again(handbook, directors, NOTHING)
}

/** Whether the group has said how few and how many directors there can be, and `seats` is as many as that, where it is given. */
const seatsSaid = ({ fewest, most }: Said, seats?: number): boolean => fewest !== undefined && most !== undefined && (seats === undefined || (Number(fewest) <= seats && seats <= Number(most)))

/** Changes `handbook`: how few and how many directors there can be is what `said` has, or was never said. */
const rememberSeats = (handbook: Handbook, said: Said | undefined): void => {
  const { fewest: _fewest, most: _most, ...rest } = saidFor(handbook, DIRECTORS) ?? {}
  handbook.answers = { ...handbook.answers, [DIRECTORS]: { ...rest, ...(said && seatsSaid(said) ? { fewest: said.fewest, most: said.most } : {}) } }
}

/**
 * Changes `handbook`, which has no board any more: nothing is said of the
 * people on one, until there is one again. Where the group had changed what
 * was, or taken it out, it is not written again by itself; and it is told what
 * went.
 */
const withoutDirectors = (handbook: Handbook, before: BoardAs): void => {
  const said = saidFor(handbook, DIRECTORS)
  if (!before.kind || !said) return
  if (before.seats && !seatsSaid(said, before.seats)) rememberSeats(handbook, { fewest: String(before.seats), most: String(before.seats) })
  const { policies } = basicOf(DIRECTORS)
  const was = policies.flatMap((id) => (before.theirs.changed.has(id) && Object.hasOwn(handbook.policies, id) ? [handbook.policies[id]] : []))
  drop(handbook, policies)
  if (before.theirs.changed.size + before.theirs.gone.size > 0) handbook.answers = Object.fromEntries(Object.entries(handbook.answers ?? {}).filter(([id]) => id !== DIRECTORS))
  lookedOver(handbook, policies)
  // One that a step goes by is there still.
  const titles = was.flatMap(({ id, title }) => (Object.hasOwn(handbook.policies, id) ? [] : [title]))
  if (titles.length === 0) return
  noteOf(
    handbook,
    {
      id: OF_ANOTHER_BOARD.none,
      title: 'The people on the board there was',
      question: 'There is no board any more. Does anything the group wrote about its directors belong somewhere else?',
      says: `“${titles.join('”, “')}” was taken out with the board, and the group had changed it itself. What it said is in the version before this one.`,
    },
    []
  )
}

/**
 * The id that each position a basic writes has here, by the one it was written
 * with. Its own from before, which is found by its title: whoever heads a
 * committee does still, whatever the order, and whoever is added or taken out.
 * An id says as much only in the letters it has: "主席" and "会计" are the first
 * and the second of the officers. One that was not there has an id of its own,
 * and never one that somebody else had.
 */
const idsHere = (positions: Handbook['positions'], { id: basic }: Pick<Basic, 'id'>, written: readonly Position[]): Map<Id, Id> => {
  const before = Object.values(positions).filter(({ covers }) => covers === basic)
  const ids = new Map<Id, Id>()
  const keep = (same: (was: Position, now: Position) => boolean) => {
    for (const now of written) {
      const was = ids.has(now.id) ? undefined : before.find((each) => ![...ids.values()].includes(each.id) && same(each, now))
      if (was) ids.set(now.id, was.id)
    }
  }
  keep((was, now) => titleKey(now.title) !== '' && titleKey(was.title) === titleKey(now.title))
  // Called something else by hand since, it is what it was again.
  keep((was, now) => was.id === now.id && titleKey(now.title) === now.id)
  for (const { id, title } of written) {
    if (ids.has(id)) continue
    // Nor one that another item wrote, whatever it is called.
    const taken = [...Object.keys(positions), ...ids.values()]
    ids.set(id, taken.includes(id) ? idFrom(title, taken, id.replace(/-\d+$/, '')) : id)
  }
  return ids
}

/** Changes what was `built`: its positions are those there are, and the list that names them has them as they are. */
const asTheyWere = ({ positions: there }: Pick<Handbook, 'positions'>, basic: Pick<Basic, 'id'>, { positions = [], policies }: Built): void => {
  const ids = idsHere(there, basic, positions)
  const others = new Set(Object.values(there).flatMap(({ id, covers }) => (covers === basic.id ? [] : [id])))
  for (const { terms = [] } of policies) {
    for (const term of terms) {
      if (term.type !== 'list' || !term.value.every(({ id }) => ids.has(id))) continue
      term.value = term.value.map((item) => ({ ...item, id: others.has(item.id) ? item.id : ids.get(item.id)! }))
    }
  }
  for (const position of positions) position.id = ids.get(position.id)!
}

/** What a basic writes for this group. A board that pays no dues has nothing to say about them. */
export const builtHere = (handbook: Pick<Handbook, 'organization' | 'positions'>, basic: Basic, given: Answers): Built => {
  const sent = saidOfSenders(basic.id, handbook.organization.sends)
  const made = structuredClone(basic.build(answersHere(handbook, basic, given), handbook.organization))
  asTheyWere(handbook, basic, made)
  const built = sent ? everywhere(made, sent) : made
  if (!handbook.organization.boardRun || basic.id !== 'good-standing' || given.choice('dues') !== 'no') return built
  const DUES = 'who-sets-the-dues'
  return { ...built, sections: built.sections.filter(({ policy }) => policy !== DUES), policies: built.policies.filter(({ id }) => id !== DUES) }
}

/**
 * Write it from the answers. Answered again, it writes over what it wrote
 * before, where that is now, and over any rule of the group's own that goes by
 * the same name: the answers are what they have just said. A parent's rule is
 * never written over.
 */
export const buildBasic = (handbook: Handbook, basic: Basic, given: Answers): void => {
  const answers = answersHere(handbook, basic, asInLibrary(handbook, basic.questions, given))
  const built = builtHere(handbook, basic, answers)
  const steps = stepsBefore(handbook, `basic:${basic.id}`)
  const [board, senders] = [boardAs(handbook), handbook.organization.sends?.one]
  const ofSenders = built.voters && built.voters.sends?.one !== senders ? BASICS.filter(({ id }) => FROM_SENDERS.includes(id)).map((other) => [other, theirsIn(handbook, other)] as const) : []
  const acting = built.voters?.boardRun && hasBoard(handbook.organization) ? theirsIn(handbook, basicOf(LEADING)) : NOTHING
  const others = built.voters && Boolean(built.voters.boardRun) !== Boolean(handbook.organization.boardRun)
  const [deciding, elsewhere] = others ? [DECIDING, ELSEWHERE].map((id) => theirsIn(handbook, basicOf(id))) : []
  const [before, asked] = [saidFor(handbook, basic.id), saidNow(handbook, basic.id, basic.questions)]
  without(handbook, basic.id)
  remember(handbook, basic.id, basic.questions, answers)
  if (basic.id === DIRECTORS && !handbook.organization.boardRun) rememberSeats(handbook, before)
  // What another answer wrote goes first: it is not the group's own, to be looked over once whoever votes is called something else.
  const other = [...basic.policies, ...(basic.more ?? [])].filter((id) => !built.policies.some((policy) => policy.id === id))
  const held = new Set(handbook.pnp.chapters.filter(({ policies }) => policies.some((id) => other.includes(id))).map(({ id }) => id))
  drop(handbook, other)
  // Nor a chapter that was there for that alone, and that nobody has said anything of.
  handbook.pnp.chapters = handbook.pnp.chapters.filter(({ id, title: _title, policies, procedures, ...said }) => !held.has(id) || policies.length + procedures.length > 0 || Object.keys(said).length > 0)
  // Said again as it was asked, it is no other name than the one the organization goes by.
  const named = basic.questions.find((question) => question.kind === 'text' && question.named)?.id
  if (built.organization?.name && built.organization.name !== (named && asked?.[named])) handbook.organization.name = built.organization.name
  // Before anything is said of what the group's own words call anybody: that rule goes, and is not one of them.
  if (built.voters && !built.voters.boardRun && !hasBoard(handbook.organization)) withoutDirectors(handbook, board)
  if (built.voters) {
    setVoters(handbook, built.voters)
    if (built.voters.boardRun) withoutSecondBoard(handbook, acting)
    // By as many as there are on a board, or in a group.
    if (deciding) again(handbook, basicOf(DECIDING), deciding)
    if (elsewhere) ballotsAsVoted(handbook, elsewhere)
    // What is so of an organization in a federation is so of a member anywhere else, and the other way around.
    const letBe = ofSenders.flatMap(([other, theirs]) => again(handbook, other, theirs))
    const { sends } = handbook.organization
    if (ofSenders.length > 0) {
      lookOver(handbook, letBe, {
        id: OF_AN_ORGANIZATION,
        title: sends ? `What ${withArticle(sends.one)} does itself` : 'What a member does',
        question: sends ? `It is ${withArticle(sends.one)} that joins, pays and leaves here now, and it sends delegates. Is what the group wrote still so?` : `Whoever belongs here is a person now, and nobody ${withArticle(senders ?? 'organization')} sent. Is what the group wrote still so?`,
      })
    }
  }
  if (built.leads) {
    setLeads(handbook, built.leads)
    seatOfficers(handbook)
  }
  directorsAsLed(handbook, board)
  const { article: title, sections: own, chapter: name, ofLead, changes, positions = [], seats, ...made } = inTheirWords(handbook, built)
  // A rule of the group's own for the same thing is written over in its place, words and all left as they are: see `takenOver`.
  // Not how the bylaws change, which is kept with them too, and in step with them.
  const { written: taken, renamed } = basic.id === CHANGING
    ? { written: { policies: made.policies, procedures: made.procedures ?? [], bylaws: { article: title, sections: own } }, renamed: new Map<Id, Id>() }
    : overTheirs(handbook, takenOver(handbook, { policies: made.policies, procedures: made.procedures ?? [], bylaws: { article: title, sections: own } }))
  const sections = taken.bylaws?.sections ?? []
  // With whatever the group had added to each.
  const policies = taken.policies.filter(({ id }) => !isFixed(handbook, { kind: 'policies', id })).map((policy) => carryOver(Object.hasOwn(handbook.policies, policy.id) ? handbook.policies[policy.id] : undefined, policy))
  const procedures = taken.procedures.filter(({ id }) => !isFixed(handbook, { kind: 'procedures', id }))
  if (changes) handbook.bylaws.changes = changes

  // Whoever is on a committee is on it still, once their position is written again, and signs for the organization as they did.
  const wereThere = new Map(Object.entries(handbook.positions).filter(([, { covers }]) => covers === basic.id))
  for (const id of wereThere.keys()) delete handbook.positions[id]
  for (const position of positions) {
    const was = wereThere.get(position.id)
    handbook.positions[position.id] = {
      ...position,
      covers: basic.id,
      on: [...(position.on.includes('officers') ? officerSeats(handbook.organization) : position.on), ...(was?.on.filter((body) => body.startsWith('committee:')) ?? [])],
      ...(was?.signs ? { signs: was.signs } : {}),
    }
  }
  for (const policy of policies) handbook.policies[policy.id] = policy
  const { articles } = handbook.bylaws
  // Where the group has put it, in the P&P as well: it is printed once.
  const placed = new Set([...articles.flatMap((article) => article.sections.flatMap(({ policy }) => policy ?? [])), ...handbook.pnp.chapters.flatMap((chapter) => chapter.policies)])
  // A parent's own articles are never written in.
  const ours = articles.filter((article) => !isFixed(handbook, { kind: 'articles', id: article.id }))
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

  if (seats) seatCommittees(handbook, basic.policies[0], seats)

  const inBylaws = new Set([...placed, ...sections.flatMap(({ policy }) => policy ?? [])])
  const loose = policies.filter(({ id }) => !inBylaws.has(id) && !handbook.pnp.chapters.some((chapter) => chapter.policies.includes(id)))
  const fresh = procedures.filter(({ id }) => !handbook.pnp.chapters.some((chapter) => chapter.procedures.includes(id)))
  for (const procedure of procedures) handbook.procedures[procedure.id] = procedure
  noteWritten(handbook, `basic:${basic.id}`, releaseOfBasic(basic), { policies, procedures })
  keepSteps(handbook, steps, procedures)
  noteWords(handbook, basic, renamed)
  lookedOver(handbook, [...basic.policies, ...(basic.more ?? []), ...policies.map(({ id }) => id)])
  if (basic.id === DIRECTORS) settleInconsistency(handbook, OF_ANOTHER_BOARD.none)
  if (loose.length + fresh.length === 0) return
  const called = ofLead ? titleOfLeads(handbook, name ?? title) : (name ?? title)
  const into = handbook.pnp.chapters.find((chapter) => chapter.title === called && !isFixed(handbook, { kind: 'chapters', id: chapter.id })) ?? addChapter(handbook, called)
  for (const { id } of fresh) into.procedures.push(id)
  for (const { id } of loose) placePolicy(handbook, id, { place: 'pnp', chapter: into.id })
}
