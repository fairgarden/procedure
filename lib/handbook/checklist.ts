import { inTheirWords } from './bodies.ts'
import { addArticle, addChapter, addProcedure } from '../forms/outline.ts'
import { BASICS, buildBasic, standingIn, without, type Basic, type Standing } from './basics.ts'
import { BLANKS } from './blanks.ts'
import { holderOf } from './inherit.ts'
import { idFrom, policiesIn, type Handbook, type Id, type Origin, type Policy, type Procedure, type Section } from './model.ts'
import type { Place } from './placement.ts'
import { answeredAs, saidFor, type Answers, type Question } from './questions.ts'
import { readBack } from './readback.ts'
import { buildStarter, isAdded, saidAs, STARTERS, writtenByStarter, type Starter } from './starters.ts'
import type { Candidate } from './suggest.ts'

/**
 * What an organization ought to have written down, and what it has: the basics
 * its bylaws settle, and the procedures it will need before long. There is one
 * list for everybody, and a parent organization can ask more of the groups that
 * follow it.
 *
 * An item is checked off by whatever settles it: the answers to its questions,
 * an example, something written by hand, or something that was there already.
 * Or it is put aside. Nothing has to be: it is a list, and not a gate.
 */
export interface Item {
  id: Id
  title: string
  asks: string
  why?: string
  place: Place
  /** The parent that asks for it. */
  from?: { id: Id; name: string }
  /** The part of the bylaws it is. */
  basic?: Basic
  /** Questions that write it. */
  form?: Form
  /** Examples that settle it. */
  starters: readonly Starter[]
  /** The parent's own, to start from. */
  theirs?: { procedure?: Id; policy?: Id }
  /** For somebody writing it themselves. */
  prompts: readonly string[]
}

/** A few questions, and what is done with the answers to them. */
export interface Form {
  questions: readonly Question[]
  /** What its answers are kept under. */
  saidAs: Id
  build(handbook: Handbook, answers: Answers): void
}

const formOf = (basic: Basic): Form => ({ questions: basic.questions, saidAs: basic.id, build: (handbook, answers) => buildBasic(handbook, basic, answers) })

/** An example's questions, where it has some. */
export const formFor = (example: Starter): Form | undefined =>
  example.questions && { questions: example.questions, saidAs: saidAs(example), build: (handbook, answers) => buildStarter(handbook, example, answers) }

/**
 * Its questions, answered already as the group did the last time; or, where it
 * never has, with each number its own rule for the same thing says (see
 * `readback.ts`), and else the way most do.
 */
export const questionsIn = (handbook: Handbook, { questions, saidAs, build }: Form): Question[] => {
  const said = saidFor(handbook, saidAs)
  if (said) return answeredAs(questions, said)
  const { numbers, units, choices, several } = readBack(handbook, questions, build)
  return questions.map((question): Question => {
    if (question.kind === 'choice' && Object.hasOwn(choices, question.id)) return { ...question, value: choices[question.id] }
    if (question.kind === 'several' && Object.hasOwn(several, question.id)) return { ...question, value: several[question.id] }
    if (question.kind !== 'number' || !Object.hasOwn(numbers, question.id)) return question
    return { ...question, value: numbers[question.id], ...(question.units && Object.hasOwn(units, question.id) ? { units: { ...question.units, value: units[question.id] } } : {}) }
  })
}

const starter = (id: Id): Starter[] => STARTERS.filter((candidate) => candidate.id === id)

/** The procedures nearly every group comes to need, in the order it does. */
const PROCEDURES: readonly { id: Id; title: string; asks: string; starter: Id; prompts: readonly string[] }[] = [
  { id: 'holding-a-meeting', title: 'Holding a meeting', asks: 'What happens, from the notice to the minutes?', starter: 'monthly-meeting', prompts: ['Who sends the notice, and when?', 'How is something put on the agenda?', 'How are votes counted, and who writes them down?', 'Who gets the minutes?'] },
  { id: 'welcoming-a-member', title: 'Welcoming a new member', asks: 'What happens between somebody asking to join and being a member?', starter: 'who-belongs', prompts: ['Who answers somebody who asks?', 'What do they do first?', 'Who decides, and when?', 'What happens on their first day?'] },
  { id: 'holding-an-election', title: 'Holding an election', asks: 'How do people stand, and how are the votes counted?', starter: 'officers', prompts: ['How is somebody nominated?', 'Who counts?', 'What happens in a tie?', 'When do they start?'] },
  { id: 'spending', title: 'Spending money', asks: 'Who says yes to a purchase, and how is it paid?', starter: 'spending-money', prompts: ['Who is asked first?', 'Up to how much can one person say yes?', 'Where does the receipt go?'] },
  { id: 'adopting-a-budget', title: 'Adopting a budget', asks: 'What does the group expect to take in and spend this year, and who may spend each part?', starter: 'budget', prompts: ['What comes in, and from where?', 'What is spent, on what kinds of thing?', 'Which lines are given to a committee, an officer or a task force to spend?', 'Why each line is there, and why so much'] },
  { id: 'paying-somebody-back', title: 'Paying somebody back', asks: 'How does somebody who paid for something get their money?', starter: 'paying-members-back', prompts: ['What do they hand in, and by when?', 'Who pays them, and how soon?'] },
  { id: 'handling-a-complaint', title: 'Handling a complaint', asks: 'What happens when one member is upset with another?', starter: 'complaints', prompts: ['Who do they tell?', 'How soon is it heard?', 'How is each side heard?', 'Who tells them what was decided?'] },
  { id: 'when-someone-is-hurt', title: 'Children, and when someone is hurt', asks: 'Who does what when something goes wrong?', starter: 'children-and-safety', prompts: ['What is done first?', 'Who is told, and when?', 'What is written down?'] },
  { id: 'looking-after-the-space', title: 'Looking after the space', asks: 'What has to be done again and again, how often, and who sees that it is?', starter: 'the-space', prompts: ['What has to be done every day, or every week?', 'In which months?', 'Who asks people to do it, and finds someone when they cannot?', 'How does the next person know when it was last done?'] },
  { id: 'keeping-records', title: 'Keeping records', asks: 'What is kept, for how long, and where?', starter: 'records', prompts: ['Who keeps the minutes and the accounts?', 'How long is each kept?', 'Who can see what is about a person?'] },
  { id: 'starting-a-committee', title: 'Starting a committee', asks: 'How does a piece of the work get people of its own?', starter: 'committees', prompts: ['Who can propose one?', 'How is its head chosen?', 'How does it report?'] },
  { id: 'sharing-things-out', title: 'Sharing things out', asks: 'Who gets what the group has only so many of, and what keeping one asks?', starter: 'sharing-a-resource', prompts: ['What is shared out: plots, beds, lockers?', 'Who can have one, and in what order?', 'What does keeping one ask, and when does it go back?'] },
  { id: 'each-members-share', title: 'Each member’s share', asks: 'What does each member give the group in a year?', starter: 'doing-ones-share', prompts: ['How many hours, and of what?', 'How many meetings?', 'Who keeps count, and reminds people?'] },
  { id: 'when-rules-are-broken', title: 'When rules are broken', asks: 'What happens when a member breaks a rule, the first time and after?', starter: 'steps-of-discipline', prompts: ['Who gives a warning?', 'When is there a fine, or a suspension?', 'How can a member appeal?'] },
  { id: 'opening-and-closing', title: 'Opening and closing', asks: 'When is the space open, when does it go quiet, and when is it locked?', starter: 'closing-time', prompts: ['When does music stop?', 'When does everyone leave?', 'Who locks up?'] },
  { id: 'taking-on-projects', title: 'Taking on projects', asks: 'How does something new for the space get proposed, paid for and built?', starter: 'projects', prompts: ['What goes in a proposal?', 'Who approves it?', 'Who sees it through?'] },
]

const DEFAULT: readonly Item[] = [
  ...BASICS.map(
    (basic): Item => ({
      id: basic.id,
      title: basic.title,
      asks: basic.asks,
      why: basic.why,
      place: 'bylaws',
      basic,
      form: formOf(basic),
      starters: STARTERS.filter(({ bylaws }) => bylaws?.sections.some(({ policy }) => policy !== undefined && basic.policies.includes(policy))),
      prompts: basic.prompts,
    })
  ),
  ...PROCEDURES.map(({ starter: example, ...item }): Item => {
    const starters = starter(example)
    // Grievances are one set of questions, which write what the bylaws say and the steps.
    const form = item.id === 'handling-a-complaint' ? formOf(BASICS.find(({ id }) => id === 'grievances')!) : formFor(starters[0])
    return { ...item, place: 'pnp', starters, ...(form ? { form } : {}) }
  }),
]

/** Everything on an organization's list: what its parent asks, and then what everybody settles. */
export const checklistOf = ({ organization, origins }: Handbook): Item[] => {
  const asked = Object.values(origins).flatMap((origin) =>
    (origin.asks ?? []).map(
      ({ id, title, asks = '', place, starter: example, procedure, policy }): Item => ({
        id,
        title,
        asks,
        place,
        from: { id: origin.id, name: origin.name },
        starters: example ? starter(example) : [],
        ...(example && place === 'pnp' && starter(example)[0]?.questions ? { form: formFor(starter(example)[0]) } : {}),
        ...(procedure || policy ? { theirs: { procedure, policy } } : {}),
        prompts: asks ? [asks] : [],
      })
    )
  )
  return inTheirWords({ organization }, [...asked, ...DEFAULT])
}

/** Where the questions are that a policy or a procedure was written from, under `drafts/…`: changing an answer is easier than changing it. */
export const askedFor = (handbook: Handbook, kind: 'policies' | 'procedures', id: Id): string | undefined => {
  const answered = (form?: Form) => form !== undefined && saidFor(handbook, form.saidAs) !== undefined
  // Its own, or a group's it wrote over in its place (see `takenOver`).
  const has = (example: Starter) => (example[kind].some((thing) => thing.id === id) || (kind === 'policies' && writtenByStarter(handbook, example).includes(id))) && !example.bylaws?.sections.some(({ policy }) => policy === id)
  const item = checklistOf(handbook).find(
    ({ form, basic, starters }) => answered(form) && (kind === 'policies' && basic ? [...basic.policies, ...(basic.more ?? [])].includes(id) : !basic && starters.some(has))
  )
  if (item) return `checklist/${item.id}`
  const example = STARTERS.find((candidate) => answered(formFor(candidate)) && has(candidate))
  return example && `starters/${example.id}`
}

export const itemIn = (handbook: Handbook, id: Id): Item | undefined => checklistOf(handbook).find((item) => item.id === id)

/** Whether it has been settled, by whichever way. */
export const standingOfItem = (handbook: Handbook, item: Item): Standing => {
  const written = item.basic ? standingIn(handbook, item.basic) : 'open'
  if (written === 'settled') return 'settled'
  const sections = handbook.bylaws.articles.flatMap((article) => article.sections).filter(({ covers }) => covers === item.id)
  const procedures = Object.values(handbook.procedures).filter(({ covers }) => covers === item.id)
  if (sections.some(({ text, policy }) => text || policy) || procedures.some(({ steps }) => steps.length > 0)) return 'settled'
  if (Object.values(handbook.policies).some(({ covers }) => covers === item.id)) return 'settled'
  // An example settles a procedure by being there; a rule in the bylaws is the basic's to judge.
  const there = (example: Starter) =>
    item.place === 'pnp' && example.procedures.length > 0
      ? example.procedures.some(({ id }) => Object.hasOwn(handbook.procedures, id))
      : isAdded(handbook, example)
  if (!item.basic && item.starters.some(there)) return 'settled'
  if (written === 'started' || sections.length + procedures.length > 0) return 'started'
  return handbook.checklist?.unneeded?.includes(item.id) ? 'unneeded' : 'open'
}

interface Written {
  sections: { section: Section; holder?: Origin }[]
  procedures: { procedure: Procedure; holder?: Origin }[]
  /** Those in no section, which are in the P&P. */
  policies: { policy: Policy; holder?: Origin }[]
}

/** What settles it, and whose that is where it is a parent's. */
export const writtenFor = (handbook: Handbook, item: Item): Written => {
  const rules = new Set([...(item.basic?.policies ?? []), ...(item.basic?.more ?? []), ...item.starters.flatMap(({ bylaws }) => bylaws?.sections.flatMap(({ policy }) => policy ?? []) ?? [])])
  const examples = new Set(item.place === 'pnp' ? item.starters.flatMap(({ procedures }) => procedures.map(({ id }) => id)) : [])
  const sections = handbook.bylaws.articles.flatMap(({ id, sections }) =>
    sections
      // What another item's answers wrote is shown there.
      .filter(({ covers, policy }) => covers === item.id || (!covers && item.place === 'bylaws' && policy !== undefined && rules.has(policy)))
      .map((section) => ({ section, holder: holderOf(handbook, { kind: 'articles', id }) }))
  )
  return {
    sections,
    procedures: Object.values(handbook.procedures)
      .filter(({ id, covers }) => covers === item.id || examples.has(id))
      .map((procedure) => ({ procedure, holder: holderOf(handbook, { kind: 'procedures', id: procedure.id }) })),
    policies: Object.values(handbook.policies)
      .filter(({ id, covers }) => covers === item.id && !sections.some(({ section }) => policiesIn(section).includes(id)))
      .map((policy) => ({ policy, holder: holderOf(handbook, { kind: 'policies', id: policy.id }) })),
  }
}

export const isOpen = (standing: Standing): boolean => standing === 'open' || standing === 'started'

/*
 * A draft's title, while it is the one the checklist gave it.
 */

/** What a draft settles of the checklist that `base`, what it started from, does not: in the list's order. What it puts aside it writes nothing for. */
export const draftedItems = (handbook: Handbook, base: Handbook): Item[] =>
  checklistOf(handbook).filter((item) => {
    if (standingOfItem(handbook, item) !== 'settled') return false
    const before = itemIn(base, item.id)
    return !before || standingOfItem(base, before) !== 'settled'
  })

/** As many as are named in a title; the rest are counted. */
const NAMED = 3

/** A title after the first, as it reads inside a sentence: "meetings", but "MLT reports" as it is. */
const inSentence = (title: string) => (/^\p{Lu}\p{Ll}/u.test(title) ? title[0].toLowerCase() + title.slice(1) : title)

/**
 * A draft's title, from what it settles of the checklist: "Electing
 * officers", "Electing officers and meetings", "Electing officers, meetings
 * and committees", "Electing officers, meetings and 2 more". Nothing, for
 * nothing.
 */
export const titleFor = (items: readonly Pick<Item, 'title'>[]): string => {
  const titles = items.map(({ title }, index) => (index === 0 ? title : inSentence(title)))
  if (titles.length <= 1) return titles.join('')
  if (titles.length <= NAMED) return `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}`
  return `${titles.slice(0, NAMED - 1).join(', ')} and ${titles.length - (NAMED - 1)} more`
}

/**
 * The title of a draft the checklist started, after a change: what it settles
 * now, or the title it had where that is nothing. Only for one the app
 * named (its `kind` is `checklist`): one somebody named, even the same, is
 * theirs.
 */
export const retitled = (title: string, after: Handbook, base: Handbook): string => titleFor(draftedItems(after, base)) || title

/*
 * Checking one off by hand.
 */

const chapterOfOurs = (handbook: Handbook, title: string) =>
  handbook.pnp.chapters.find((chapter) => chapter.title === title && !holderOf(handbook, { kind: 'chapters', id: chapter.id })) ?? addChapter(handbook, title)

/** Somewhere empty to write it: a section of the bylaws, or a procedure, whose id this answers. */
export const writeItem = (handbook: Handbook, item: Item): Id | undefined => {
  without(handbook, item.id)
  if (item.place === 'pnp') {
    const there = Object.values(handbook.procedures).find(({ covers }) => covers === item.id)
    if (there) return there.id
    const procedure = addProcedure(handbook, { title: item.title, chapter: chapterOfOurs(handbook, item.title).id })
    procedure.covers = item.id
    return procedure.id
  }
  if (standingOfItem(handbook, item) !== 'open') return undefined
  addArticle(handbook, item.title).sections.push({ id: idFrom(item.title, [], 'section'), title: item.title, covers: item.id })
  return undefined
}

const policiesOfPnp = ({ pnp, policies }: Handbook) => pnp.chapters.flatMap((chapter) => chapter.policies.flatMap((id) => (Object.hasOwn(policies, id) ? [policies[id]] : [])))

/** What could be said to settle it already: a section, a procedure or a policy of one's own that settles nothing else. */
export const couldSettle = (handbook: Handbook, { place }: Item): { value: string; title: string }[] =>
  place === 'pnp'
    ? [
        ...Object.values(handbook.procedures)
          .filter(({ id, covers, steps }) => !covers && steps.length > 0 && !holderOf(handbook, { kind: 'procedures', id }))
          .map(({ id, title }) => ({ value: `procedures/${id}`, title })),
        ...policiesOfPnp(handbook)
          .filter(({ id, covers }) => !covers && !holderOf(handbook, { kind: 'policies', id }))
          .map(({ id, title }) => ({ value: `policies/${id}`, title })),
      ]
    : handbook.bylaws.articles
        .filter(({ id }) => !holderOf(handbook, { kind: 'articles', id }))
        .flatMap((article) =>
          article.sections
            .filter(({ covers, text, policy }) => !covers && (text || policy))
            .map((section) => ({ value: `${article.id}/${section.id}`, title: `${article.title}: ${section.title}` }))
        )

/** Say that something that is there settles it. */
export const settleWith = (handbook: Handbook, item: Item, value: string): void => {
  if (!couldSettle(handbook, item).some((thing) => thing.value === value)) return
  without(handbook, item.id)
  if (item.place === 'pnp') {
    const [kind, id] = value.split('/')
    ;(kind === 'procedures' ? handbook.procedures : handbook.policies)[id].covers = item.id
    return
  }
  const [article, section] = value.split('/')
  const found = handbook.bylaws.articles.find(({ id }) => id === article)?.sections.find(({ id }) => id === section)
  if (found) found.covers = item.id
}

/** Start from the parent's own: a copy, which is this organization's to change. */
export const copyTheirs = (handbook: Handbook, item: Item): void => {
  without(handbook, item.id)
  const { procedure, policy } = item.theirs ?? {}
  if (procedure && Object.hasOwn(handbook.procedures, procedure)) {
    const { from, ...theirs } = structuredClone(handbook.procedures[procedure])
    const copy: Procedure = { ...theirs, id: idFrom(theirs.title, Object.keys(handbook.procedures), 'procedure'), covers: item.id, ...(from ? { from } : {}) }
    handbook.procedures[copy.id] = copy
    chapterOfOurs(handbook, item.title).procedures.push(copy.id)
  } else if (policy && Object.hasOwn(handbook.policies, policy)) {
    const theirs = structuredClone(handbook.policies[policy])
    const id = idFrom(theirs.title, Object.keys(handbook.policies), 'policy')
    handbook.policies[id] = { ...theirs, id, covers: item.id }
    if (item.place === 'pnp') chapterOfOurs(handbook, item.title).policies.push(id)
    else addArticle(handbook, item.title).sections.push({ id: idFrom(theirs.title, [], 'section'), title: theirs.title, policy: id, covers: item.id })
  }
}

/*
 * Starting from one.
 */

/** Everything a draft could start from, what is not settled yet first. */
export const candidatesIn = (handbook: Handbook): Candidate[] => {
  const items = checklistOf(handbook)
  const open = items.filter((item) => isOpen(standingOfItem(handbook, item)))
  const offered = new Set(items.flatMap(({ starters }) => starters.map(({ id }) => id)))
  return [
    ...open.map(({ id, title, asks }) => ({ start: `item:${id}`, title, about: asks })),
    // Those on the list are offered there, beside their questions.
    ...STARTERS.filter((example) => !offered.has(example.id) && !example.replaces && !isAdded(handbook, example)).map(({ id, title, description }) => ({ start: `starter:${id}`, title, about: description })),
  ]
}

/** What anything can be written with, when there is nothing nearer: for a title that nothing is about. */
export const blankCandidates = (): Candidate[] => BLANKS.map(({ id, title, description }) => ({ start: `blank:${id}`, title, about: description }))

